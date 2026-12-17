-- C 12/14–12/20：好友餵食交易。
-- 依賴：202612090001_c_pet_feeding.sql（已套用）、D 的 friendships 表（status = pending／accepted／declined）。
-- 規則：
--   1. 只有「已接受」的好友可以餵（雙方誰先邀請都可以）；非好友一律回 NOT_FOUND，不透露寵物是否存在。
--   2. 用訪客自己的飼料，扣款、加經驗、升級規則與餵自己的寵物相同（pet_rules）。
--   3. 每位訪客每天對同一隻寵物只能餵一次；「每天」以寵物主人的時區（profiles.timezone）計。
--   4. 同一 requestId 重送回傳原結果，不重複扣款。
-- 好友關係只用雙方 user id ＋ status = 'accepted' 判斷，不記 friendships.id（D 的重新邀請會換發新 ID）。

-- ---------------------------------------------------------------------------
-- 0. 事前檢查：目前沒有非主人的互動紀錄，新的資料庫檢查才不會擋住既有資料
-- ---------------------------------------------------------------------------
do $pre$
begin
  if to_regclass('public.pet_rules') is null then
    raise exception '請先套用 202612090001_c_pet_feeding.sql。';
  end if;
  if to_regclass('public.friendships') is null then
    raise exception '找不到 D 的 friendships 表。';
  end if;
  if exists (select 1 from public.pet_interactions i join public.pets p on p.id = i.pet_id
             where (i.actor_id = p.owner_id) <> (i.friend_feed_date is null)) then
    raise exception '已有互動紀錄的 friend_feed_date 與餵食者身分不一致，請先檢查資料。';
  end if;
end
$pre$;

-- ---------------------------------------------------------------------------
-- 1. 內部判斷：兩人是否為已接受的好友、某帳號的「今天」
-- ---------------------------------------------------------------------------
create function public.c_are_friends(p_a uuid, p_b uuid) returns boolean
language sql stable set search_path = ''
as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and least(f.requester_id, f.recipient_id) = least(p_a, p_b)
      and greatest(f.requester_id, f.recipient_id) = greatest(p_a, p_b))
$$;

create function public.c_local_date(p_user_id uuid, p_at timestamptz) returns date
language sql stable set search_path = ''
as $$ select (p_at at time zone coalesce(p.timezone, 'Asia/Taipei'))::date from public.profiles p where p.id = p_user_id $$;

revoke all on function public.c_are_friends(uuid, uuid) from public, anon, authenticated;
revoke all on function public.c_local_date(uuid, timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. 資料庫層檢查：主人的互動沒有 friend_feed_date；好友的互動必須是餵食、
--    有已接受的好友關係，且 friend_feed_date 是主人時區的當天
-- ---------------------------------------------------------------------------
create function public.pet_interactions_validate() returns trigger
language plpgsql set search_path = ''
as $$
declare
  v_owner uuid;
begin
  select owner_id into v_owner from public.pets where id = new.pet_id;
  if v_owner is null then
    return new;   -- 寵物不存在：交給外鍵報錯
  end if;
  if new.actor_id = v_owner then
    if new.friend_feed_date is not null then
      raise exception using errcode = '23514', message = '主人自己的互動不應有 friend_feed_date。';
    end if;
    return new;
  end if;
  if new.interaction_type <> 'feed' then
    raise exception using errcode = '23514', message = '好友目前只能餵食。';
  end if;
  if not public.c_are_friends(new.actor_id, v_owner) then
    raise exception using errcode = '23514', message = '只有已接受的好友可以餵別人的寵物。';
  end if;
  if new.friend_feed_date is distinct from public.c_local_date(v_owner, new.occurred_at) then
    raise exception using errcode = '23514', message = '好友餵食日期必須是寵物主人時區的當天。';
  end if;
  return new;
end;
$$;
create trigger pet_interactions_validate
  before insert on public.pet_interactions
  for each row execute function public.pet_interactions_validate();
revoke all on function public.pet_interactions_validate() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. 餵食：自己的寵物沿用原規則；好友的寵物另外檢查好友關係與每日一次
--    回傳內容在原本的欄位外加上 friendFeed（是否為好友餵食）與 feedDate（主人時區的日期，自己餵為 null）
-- ---------------------------------------------------------------------------
create or replace function public.feed_pet(p_pet_id bigint, p_request_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_rules public.pet_rules%rowtype;
  v_pet public.pets%rowtype;
  v_old public.pet_interactions%rowtype;
  v_balance integer;
  v_iid bigint;
  v_now timestamptz := now();
  v_feed_date date;
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = '請先登入。', hint = 'UNAUTHENTICATED';
  end if;
  if p_request_id is null then
    raise exception using errcode = '22023', message = '缺少送出識別碼，請重新整理後再餵。', hint = 'REQUEST_CONFLICT';
  end if;
  -- 鎖住本人的個人資料列：同一帳號的扣款依序處理，餘額不會被同時扣兩次
  perform 1 from public.profiles where id = v_actor for update;
  if not found then
    raise exception using errcode = '42501', message = '找不到個人資料，請重新登入。', hint = 'UNAUTHENTICATED';
  end if;

  -- 同一 requestId 重送：回傳原結果，不重複扣款（之後即使解除好友也能拿回原結果）
  select * into v_old from public.pet_interactions where actor_id = v_actor and request_id = p_request_id;
  if found then
    if v_old.pet_id is distinct from p_pet_id then
      raise exception using errcode = '22023', message = '這次送出內容已變更，請重新整理後再餵。',
        hint = 'REQUEST_CONFLICT';
    end if;
    return public.c_feed_result(v_old.pet_id, v_old.experience_delta, v_actor)
      || jsonb_build_object('friendFeed', v_old.friend_feed_date is not null, 'feedDate', v_old.friend_feed_date);
  end if;

  -- 鎖住寵物：主人與好友同時餵時依序加經驗
  select * into v_pet from public.pets where id = p_pet_id for update;
  if not found or (v_pet.owner_id <> v_actor and not public.c_are_friends(v_actor, v_pet.owner_id)) then
    raise exception using errcode = '42501', message = '找不到這隻寵物，請重新整理。', hint = 'NOT_FOUND',
      detail = 'petId';
  end if;

  if v_pet.owner_id <> v_actor then
    v_feed_date := public.c_local_date(v_pet.owner_id, v_now);
    if exists (select 1 from public.pet_interactions i
               where i.actor_id = v_actor and i.pet_id = v_pet.id and i.friend_feed_date = v_feed_date) then
      raise exception using errcode = '22023', message = '今天已經餵過這隻寵物了，明天再來吧。',
        hint = 'ALREADY_FED_TODAY', detail = 'petId';
    end if;
  end if;

  select * into v_rules from public.pet_rules;
  v_balance := public.c_food_balance(v_actor);
  if v_balance < v_rules.feed_cost then
    raise exception using errcode = '22023',
      message = format('飼料不夠：餵一次需要 %s，目前有 %s。完成今天的習慣就能拿到飼料。', v_rules.feed_cost, v_balance),
      hint = 'INSUFFICIENT_FOOD';
  end if;

  insert into public.pet_interactions
    (actor_id, pet_id, occurred_at, experience_delta, interaction_type, request_id, friend_feed_date)
  values (v_actor, v_pet.id, v_now, v_rules.feed_experience, 'feed', p_request_id, v_feed_date)
  returning id into v_iid;
  insert into public.food_transactions (user_id, pet_interaction_id, amount_delta, reason, created_at)
  values (v_actor, v_iid, -v_rules.feed_cost, 'feed', v_now);
  update public.pets set experience = experience + v_rules.feed_experience where id = v_pet.id;

  return public.c_feed_result(v_pet.id, v_rules.feed_experience, v_actor)
    || jsonb_build_object('friendFeed', v_feed_date is not null, 'feedDate', v_feed_date);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. 好友的寵物：已接受的好友、他們的寵物，以及我今天（對方時區）是否已餵過
-- ---------------------------------------------------------------------------
create function public.list_friend_pets()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = '請先登入。', hint = 'UNAUTHENTICATED';
  end if;
  return jsonb_build_object(
    'foodBalance', public.c_food_balance(v_actor),
    'feedCost', (select r.feed_cost from public.pet_rules r),
    'feedExperience', (select r.feed_experience from public.pet_rules r),
    'friends', coalesce((
      select jsonb_agg(jsonb_build_object(
               'userId', fr.friend_id,
               'nickname', pr.nickname,
               'today', d.today,
               'pets', coalesce((
                 select jsonb_agg(public.c_pet_json(p.id) || jsonb_build_object(
                          'fedToday', exists (select 1 from public.pet_interactions i
                                              where i.actor_id = v_actor and i.pet_id = p.id
                                                and i.friend_feed_date = d.today))
                        order by p.adopted_at, p.id)
                 from public.pets p where p.owner_id = fr.friend_id), '[]'::jsonb))
             order by pr.nickname, fr.friend_id)
      from (select case when f.requester_id = v_actor then f.recipient_id else f.requester_id end as friend_id
            from public.friendships f
            where f.status = 'accepted' and v_actor in (f.requester_id, f.recipient_id)) fr
      join public.profiles pr on pr.id = fr.friend_id
      cross join lateral (select public.c_local_date(fr.friend_id, now()) as today) d), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. 權限與說明
-- ---------------------------------------------------------------------------
revoke all on function public.feed_pet(bigint, uuid) from public, anon;
grant execute on function public.feed_pet(bigint, uuid) to authenticated;
revoke all on function public.list_friend_pets() from public, anon;
grant execute on function public.list_friend_pets() to authenticated;

comment on function public.feed_pet(bigint, uuid) is
  'C: feed own pet or an accepted friend''s pet with the caller''s food (pet_rules.feed_cost / feed_experience). Friends: once per pet per day in the owner''s timezone (ALREADY_FED_TODAY). Same request_id replays the original result.';
comment on function public.list_friend_pets() is
  'C: accepted friends with nickname, owner-local today, and their pets (c_pet_json + fedToday by the caller).';
