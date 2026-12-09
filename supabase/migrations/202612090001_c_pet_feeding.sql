-- C 12/07–12/13：領養、達標發飼料、餵自己的寵物（經驗、等級、三階段成長）、連續／累積達標。
-- 依賴：202612030001_c_activity_checkins.sql（已套用）。不修改 record_activity。
-- 套用前：先執行 supabase/seed/c_seed_cleanup.sql。舊測試資料的獎勵沒有來源習慣日，無法通過新的來源檢查。
-- 成長規則沿用 B 寵物頁（frontend/src/pages/pet-select-page.js）：每 100 經驗升一級，Lv3 成長期、Lv5 成年期。
-- 飼料與經驗數值存在 pet_rules，組內決定後用 update 修改即可，不需要新的 migration。

-- ---------------------------------------------------------------------------
-- 0. 事前檢查
-- ---------------------------------------------------------------------------
do $pre$
begin
  if exists (select 1 from public.food_transactions where reason <> 'feed') then
    raise exception '已有沒有來源習慣日的飼料獎勵（多半是舊測試資料）。請先執行 supabase/seed/c_seed_cleanup.sql。';
  end if;
  if exists (select 1 from public.pets p join public.pet_types t on t.id = p.pet_type_id
             where t.name not in ('小貓', '小狗', '小貓咪', '小狗狗')) then
    raise exception '有寵物使用貓、狗以外的種類，前端沒有對應素材，請先和 B 確認。';
  end if;
end
$pre$;

-- ---------------------------------------------------------------------------
-- 1. 遊戲數值：只有一列，前端可讀，只有管理者能改
-- ---------------------------------------------------------------------------
create table public.pet_rules (
  id boolean primary key default true check (id),
  reward_food integer not null check (reward_food > 0),
  feed_cost integer not null check (feed_cost > 0),
  feed_experience integer not null check (feed_experience > 0),
  experience_per_level integer not null check (experience_per_level > 0),
  young_level integer not null check (young_level >= 2),
  adult_level integer not null,
  updated_at timestamptz not null default now(),
  constraint pet_rules_stage_order check (adult_level > young_level)
);
insert into public.pet_rules (reward_food, feed_cost, feed_experience, experience_per_level, young_level, adult_level)
values (10, 20, 15, 100, 3, 5);
comment on table public.pet_rules is
  'C: single-row game numbers. reward_food per habit-day completion, feed_cost/feed_experience per feeding, level = experience / experience_per_level + 1, stage baby < young_level <= young < adult_level <= adult.';

-- ---------------------------------------------------------------------------
-- 2. 寵物種類：對齊 B 的素材（frontend/src/assets/pets/<code>/<stage>-<mood>.png）
-- ---------------------------------------------------------------------------
alter table public.pet_types add column code text;
update public.pet_types
set code = 'cat', name = '小貓咪', description = '喜歡安靜陪伴，和你一起慢慢生活。',
    image_path = 'assets/pets/cat/baby-normal.png'
where name in ('小貓', '小貓咪');
update public.pet_types
set code = 'dog', name = '小狗狗', description = '活潑又親人，每天陪你累積小小進步。',
    image_path = 'assets/pets/dog/baby-normal.png'
where name in ('小狗', '小狗狗');
delete from public.pet_types where code is null;   -- 兔子、倉鼠：前端沒有素材（事前檢查已確認沒有寵物使用）
insert into public.pet_types (code, name, description, image_path)
select v.code, v.name, v.description, v.image_path
from (values
  ('cat', '小貓咪', '喜歡安靜陪伴，和你一起慢慢生活。', 'assets/pets/cat/baby-normal.png'),
  ('dog', '小狗狗', '活潑又親人，每天陪你累積小小進步。', 'assets/pets/dog/baby-normal.png')
) v(code, name, description, image_path)
where not exists (select 1 from public.pet_types t where t.code = v.code);
alter table public.pet_types
  alter column code set not null,
  add constraint pet_types_code_key unique (code),
  add constraint pet_types_code_format check (code ~ '^[a-z][a-z0-9_]{0,29}$');

-- ---------------------------------------------------------------------------
-- 3. 寵物、互動、飼料交易的欄位與來源檢查
-- ---------------------------------------------------------------------------
alter table public.pets
  add column request_id uuid,
  add constraint pets_name_length check (name = btrim(name) and char_length(name) between 1 and 20);
create unique index pets_owner_request_key on public.pets (owner_id, request_id) where request_id is not null;
create index pets_owner_idx on public.pets (owner_id, adopted_at);

alter table public.pet_interactions
  add column interaction_type text not null default 'feed',
  add column request_id uuid,
  add constraint pet_interactions_type_check check (interaction_type in ('feed', 'pat'));
create unique index pet_interactions_actor_request_key
  on public.pet_interactions (actor_id, request_id) where request_id is not null;

-- 每筆飼料交易恰有一個來源：習慣日達標獎勵 (habit_id, habit_date) 或餵食扣款 pet_interaction_id
alter table public.food_transactions
  add column habit_id bigint references public.habits (id),
  add column habit_date date;
alter table public.food_transactions drop constraint food_transactions_feeding_link;
alter table public.food_transactions add constraint food_transactions_source check (
  (reason = 'feed' and pet_interaction_id is not null and habit_id is null and habit_date is null and amount_delta < 0)
  or (reason = 'habit_reward' and pet_interaction_id is null and habit_id is not null and habit_date is not null
      and amount_delta > 0));
create unique index food_transactions_one_reward_per_habit_day
  on public.food_transactions (habit_id, habit_date) where reason = 'habit_reward';

-- 獎勵歸習慣主人；扣款歸餵食者
create function public.food_transactions_validate() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.reason = 'habit_reward' and not exists (
       select 1 from public.habits h where h.id = new.habit_id and h.user_id = new.user_id) then
    raise exception using errcode = '23514', message = '飼料獎勵必須屬於習慣主人。';
  end if;
  if new.reason = 'feed' and not exists (
       select 1 from public.pet_interactions i where i.id = new.pet_interaction_id and i.actor_id = new.user_id) then
    raise exception using errcode = '23514', message = '餵食扣款必須屬於餵食者。';
  end if;
  return new;
end;
$$;
create trigger food_transactions_validate
  before insert or update on public.food_transactions
  for each row execute function public.food_transactions_validate();
revoke all on function public.food_transactions_validate() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. 權限：本人可讀；寫入只能透過下方函式
-- ---------------------------------------------------------------------------
alter table public.pet_rules enable row level security;
revoke all on public.pet_rules, public.pet_types, public.pets, public.pet_interactions, public.food_transactions
  from anon;
revoke insert, update, delete, truncate, references, trigger
  on public.pet_rules, public.pet_types, public.pets, public.pet_interactions, public.food_transactions
  from authenticated;
grant select on public.pet_rules, public.pet_types, public.pets, public.pet_interactions, public.food_transactions
  to authenticated;

create policy pet_rules_select_all on public.pet_rules for select to authenticated using (true);
create policy pet_types_select_all on public.pet_types for select to authenticated using (true);
create policy pets_select_owner on public.pets for select to authenticated
  using (owner_id = (select auth.uid()));
create policy pet_interactions_select_involved on public.pet_interactions for select to authenticated
  using (actor_id = (select auth.uid())
         or exists (select 1 from public.pets p where p.id = pet_id and p.owner_id = (select auth.uid())));
create policy food_transactions_select_owner on public.food_transactions for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 5. 內部計算（不開放直接呼叫）
-- ---------------------------------------------------------------------------
create function public.c_pet_level(p_experience integer) returns integer
language sql stable set search_path = ''
as $$ select greatest(p_experience, 0) / r.experience_per_level + 1 from public.pet_rules r $$;

create function public.c_pet_stage(p_level integer) returns text
language sql stable set search_path = ''
as $$
  select case when p_level >= r.adult_level then 'adult'
              when p_level >= r.young_level then 'young'
              else 'baby' end
  from public.pet_rules r
$$;

create function public.c_food_balance(p_user_id uuid) returns integer
language sql stable set search_path = ''
as $$ select coalesce(sum(amount_delta), 0)::integer from public.food_transactions where user_id = p_user_id $$;

create function public.c_pet_json(p_pet_id bigint) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id::text,
    'name', p.name,
    'typeCode', t.code,
    'typeName', t.name,
    'imagePath', t.image_path,
    'experience', p.experience,
    'level', public.c_pet_level(p.experience),
    'stage', public.c_pet_stage(public.c_pet_level(p.experience)),
    'experienceInLevel', p.experience % r.experience_per_level,
    'experiencePerLevel', r.experience_per_level,
    'adoptedAt', p.adopted_at)
  from public.pets p
  join public.pet_types t on t.id = p.pet_type_id
  cross join public.pet_rules r
  where p.id = p_pet_id
$$;

create function public.c_feed_result(p_pet_id bigint, p_gained integer, p_user_id uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'pet', public.c_pet_json(p.id),
    'foodBalance', public.c_food_balance(p_user_id),
    'experienceGained', p_gained,
    'levelBefore', b.lv,
    'levelAfter', a.lv,
    'levelsGained', a.lv - b.lv,
    'stageBefore', public.c_pet_stage(b.lv),
    'stageAfter', public.c_pet_stage(a.lv),
    'stageChanged', public.c_pet_stage(b.lv) <> public.c_pet_stage(a.lv))
  from public.pets p
  cross join lateral (select public.c_pet_level(p.experience - p_gained) as lv) b
  cross join lateral (select public.c_pet_level(p.experience) as lv) a
  where p.id = p_pet_id
$$;

revoke all on function public.c_pet_level(integer) from public, anon, authenticated;
revoke all on function public.c_pet_stage(integer) from public, anon, authenticated;
revoke all on function public.c_food_balance(uuid) from public, anon, authenticated;
revoke all on function public.c_pet_json(bigint) from public, anon, authenticated;
revoke all on function public.c_feed_result(bigint, integer, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. 達標發飼料：打卡寫入後，若該排程日首次達標就發一筆獎勵（每個習慣日最多一筆）
--    與 list_daily_progress 相同的判斷：只加總與目前目標型別、單位相符的打卡。
-- ---------------------------------------------------------------------------
create function public.habit_checkins_award_food() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  h public.habits%rowtype;
  v_total numeric;
  v_n bigint;
  v_posted timestamptz;
begin
  select * into h from public.habits where id = new.habit_id;
  if not found or not h.is_active then
    return null;
  end if;
  if not exists (select 1 from public.habit_schedules s
                 where s.habit_id = h.id and s.weekday = extract(isodow from new.habit_date)) then
    return null;
  end if;
  if exists (select 1 from public.food_transactions f
             where f.reason = 'habit_reward' and f.habit_id = h.id and f.habit_date = new.habit_date) then
    return null;
  end if;

  select sum(a.quantity), count(*) into v_total, v_n
  from public.habit_checkins ci
  join public.activity_logs a on a.id = ci.activity_id
  where ci.habit_id = h.id and ci.habit_date = new.habit_date
    and coalesce(ci.goal_type, h.goal_type) = h.goal_type
    and a.unit_id = h.unit_id;

  if (h.goal_type = 'check' and v_n >= 1)
     or (h.goal_type <> 'check' and coalesce(v_total, 0) >= h.target_amount) then
    select a.submitted_at into v_posted from public.activity_logs a where a.id = new.activity_id;
    insert into public.food_transactions (user_id, amount_delta, reason, created_at, habit_id, habit_date)
    select h.user_id, r.reward_food, 'habit_reward', coalesce(v_posted, now()), h.id, new.habit_date
    from public.pet_rules r
    on conflict (habit_id, habit_date) where reason = 'habit_reward' do nothing;
  end if;
  return null;
end;
$$;
create trigger habit_checkins_award_food
  after insert on public.habit_checkins
  for each row execute function public.habit_checkins_award_food();
revoke all on function public.habit_checkins_award_food() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 7. 領養
-- ---------------------------------------------------------------------------
create function public.adopt_pet(p_type_code text, p_name text, p_request_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_type_id bigint;
  v_pet public.pets%rowtype;
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = '請先登入。', hint = 'UNAUTHENTICATED';
  end if;
  if p_request_id is null then
    raise exception using errcode = '22023', message = '缺少送出識別碼，請重新開啟表單。', hint = 'REQUEST_CONFLICT';
  end if;
  -- 同一帳號的領養與餵食依序處理
  perform 1 from public.profiles where id = v_actor for update;
  if not found then
    raise exception using errcode = '42501', message = '找不到個人資料，請重新登入。', hint = 'UNAUTHENTICATED';
  end if;

  select id into v_type_id from public.pet_types where code = p_type_code;

  -- 同一 requestId 重送：內容相同回傳原寵物，不同則拒絕
  select * into v_pet from public.pets where owner_id = v_actor and request_id = p_request_id;
  if found then
    if v_pet.name is distinct from v_name or v_pet.pet_type_id is distinct from v_type_id then
      raise exception using errcode = '22023', message = '這次送出內容已變更，請關閉後重新開啟表單。',
        hint = 'REQUEST_CONFLICT';
    end if;
    return public.c_pet_json(v_pet.id);
  end if;

  if v_type_id is null then
    raise exception using errcode = '22023', message = '請選擇寵物種類。', hint = 'INVALID_PET_TYPE', detail = 'typeCode';
  end if;
  if char_length(v_name) not between 1 and 20 then
    raise exception using errcode = '22023', message = '寵物名字需為 1 到 20 個字。', hint = 'INVALID_PET_NAME',
      detail = 'name';
  end if;

  insert into public.pets (owner_id, pet_type_id, name, experience, adopted_at, request_id)
  values (v_actor, v_type_id, v_name, 0, now(), p_request_id)
  returning * into v_pet;
  return public.c_pet_json(v_pet.id);
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. 餵自己的寵物：互動、扣款、經驗在同一筆交易；可一次跨多級
-- ---------------------------------------------------------------------------
create function public.feed_pet(p_pet_id bigint, p_request_id uuid)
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

  -- 同一 requestId 重送：回傳原結果，不重複扣款
  select * into v_old from public.pet_interactions where actor_id = v_actor and request_id = p_request_id;
  if found then
    if v_old.pet_id is distinct from p_pet_id then
      raise exception using errcode = '22023', message = '這次送出內容已變更，請重新整理後再餵。',
        hint = 'REQUEST_CONFLICT';
    end if;
    return public.c_feed_result(v_old.pet_id, v_old.experience_delta, v_actor);
  end if;

  -- 第一階段只有主人可以餵（好友餵食在 12/14 週加入）
  select * into v_pet from public.pets where id = p_pet_id for update;
  if not found or v_pet.owner_id <> v_actor then
    raise exception using errcode = '42501', message = '找不到這隻寵物，請重新整理。', hint = 'NOT_FOUND',
      detail = 'petId';
  end if;

  select * into v_rules from public.pet_rules;
  v_balance := public.c_food_balance(v_actor);
  if v_balance < v_rules.feed_cost then
    raise exception using errcode = '22023',
      message = format('飼料不夠：餵一次需要 %s，目前有 %s。完成今天的習慣就能拿到飼料。', v_rules.feed_cost, v_balance),
      hint = 'INSUFFICIENT_FOOD';
  end if;

  insert into public.pet_interactions (actor_id, pet_id, occurred_at, experience_delta, interaction_type, request_id)
  values (v_actor, v_pet.id, now(), v_rules.feed_experience, 'feed', p_request_id)
  returning id into v_iid;
  insert into public.food_transactions (user_id, pet_interaction_id, amount_delta, reason, created_at)
  values (v_actor, v_iid, -v_rules.feed_cost, 'feed', now());
  update public.pets set experience = experience + v_rules.feed_experience where id = v_pet.id;

  return public.c_feed_result(v_pet.id, v_rules.feed_experience, v_actor);
end;
$$;

-- ---------------------------------------------------------------------------
-- 9. 寵物頁一次取得：飼料餘額、規則、我的寵物、可領養的種類
-- ---------------------------------------------------------------------------
create function public.get_pet_overview()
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
    'rules', (select jsonb_build_object(
                'rewardFood', r.reward_food, 'feedCost', r.feed_cost, 'feedExperience', r.feed_experience,
                'experiencePerLevel', r.experience_per_level, 'youngLevel', r.young_level,
                'adultLevel', r.adult_level)
              from public.pet_rules r),
    'pets', coalesce((select jsonb_agg(public.c_pet_json(p.id) order by p.adopted_at, p.id)
                      from public.pets p where p.owner_id = v_actor), '[]'::jsonb),
    'petTypes', coalesce((select jsonb_agg(jsonb_build_object(
                            'code', t.code, 'name', t.name, 'description', t.description,
                            'imagePath', t.image_path) order by t.id)
                          from public.pet_types t), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------
-- 10. 連續達標、累積達標天數、累積活動量（依目前的目標與排程計算）
--     連續天數：只看排程日，略過未排程日；今天還沒達標不算中斷。
-- ---------------------------------------------------------------------------
create function public.list_habit_stats()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_tz text;
  v_today date;
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = '請先登入。', hint = 'UNAUTHENTICATED';
  end if;
  select coalesce(timezone, 'Asia/Taipei') into v_tz from public.profiles where id = v_actor;
  v_tz := coalesce(v_tz, 'Asia/Taipei');
  v_today := (now() at time zone v_tz)::date;

  return (
    with hb as (
      select h.id, h.goal_type, h.target_amount, h.unit_id, h.created_at,
             (h.created_at at time zone v_tz)::date as start_d,
             u.code as unit_code, u.name as unit_name
      from public.habits h
      join public.units u on u.id = h.unit_id
      where h.user_id = v_actor and h.is_active
    ),
    prog as (
      -- 每個習慣日的有效打卡量（與 list_daily_progress 相同）
      select ci.habit_id, ci.habit_date as d, sum(a.quantity) as total, count(*) as n
      from hb
      join public.habit_checkins ci on ci.habit_id = hb.id
      join public.activity_logs a on a.id = ci.activity_id
      where coalesce(ci.goal_type, hb.goal_type) = hb.goal_type and a.unit_id = hb.unit_id
      group by ci.habit_id, ci.habit_date
    ),
    done_days as (
      select p.habit_id, p.d
      from prog p join hb on hb.id = p.habit_id
      where (hb.goal_type = 'check' and p.n >= 1)
         or (hb.goal_type <> 'check' and p.total >= hb.target_amount)
    ),
    sched as (
      -- 建立日到今天的排程日
      select hb.id as habit_id, g::date as d,
             exists (select 1 from done_days x where x.habit_id = hb.id and x.d = g::date) as done
      from hb
      cross join lateral generate_series(hb.start_d::timestamp, v_today::timestamp, interval '1 day') g
      where exists (select 1 from public.habit_schedules s
                    where s.habit_id = hb.id and s.weekday = extract(isodow from g::date))
    ),
    islands as (
      select habit_id, d, done,
             row_number() over (partition by habit_id order by d)
               - row_number() over (partition by habit_id, done order by d) as grp
      from sched
    ),
    streaks as (
      select s.habit_id,
             count(*) filter (where s.done and s.d > coalesce(f.last_miss, '-infinity'::date)) as current_streak
      from sched s
      left join lateral (
        select max(m.d) as last_miss from sched m
        where m.habit_id = s.habit_id and not m.done and m.d <> v_today
      ) f on true
      group by s.habit_id
    ),
    longest as (
      select habit_id, max(cnt) as longest_streak
      from (select habit_id, grp, count(*) as cnt from islands where done group by habit_id, grp) z
      group by habit_id
    ),
    per_habit as (
      select hb.id, hb.created_at, hb.unit_code, hb.unit_name,
             coalesce(st.current_streak, 0) as current_streak,
             coalesce(lg.longest_streak, 0) as longest_streak,
             (select count(*) from done_days x where x.habit_id = hb.id) as completed_days,
             coalesce((select sum(p.total) from prog p where p.habit_id = hb.id), 0) as total_quantity
      from hb
      left join streaks st on st.habit_id = hb.id
      left join longest lg on lg.habit_id = hb.id
    )
    select jsonb_build_object(
      'today', to_char(v_today, 'YYYY-MM-DD'),
      'completedDays', (select count(distinct x.d) from done_days x),
      'habits', coalesce((select jsonb_agg(jsonb_build_object(
                    'habitId', ph.id::text,
                    'currentStreak', ph.current_streak,
                    'longestStreak', ph.longest_streak,
                    'completedDays', ph.completed_days,
                    'totalQuantity', ph.total_quantity,
                    'unitId', ph.unit_code,
                    'unitLabel', ph.unit_name) order by ph.created_at, ph.id)
                  from per_habit ph), '[]'::jsonb))
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 11. 執行權限與說明
-- ---------------------------------------------------------------------------
revoke all on function public.adopt_pet(text, text, uuid) from public, anon;
revoke all on function public.feed_pet(bigint, uuid) from public, anon;
revoke all on function public.get_pet_overview() from public, anon;
revoke all on function public.list_habit_stats() from public, anon;
grant execute on function public.adopt_pet(text, text, uuid) to authenticated;
grant execute on function public.feed_pet(bigint, uuid) to authenticated;
grant execute on function public.get_pet_overview() to authenticated;
grant execute on function public.list_habit_stats() to authenticated;

comment on function public.adopt_pet(text, text, uuid)
is 'C: signed-in user adopts a pet of pet_types.code with a 1-20 character name; idempotent by request_id. SECURITY DEFINER is intentional; anon execution revoked.';
comment on function public.feed_pet(bigint, uuid)
is 'C: owner-only feeding. One transaction: pet_interactions row, one negative food_transactions row, pets.experience += pet_rules.feed_experience; rejects when the balance is below feed_cost; idempotent by request_id; returns level/stage before and after.';
comment on function public.get_pet_overview() is 'C: food balance, pet_rules, own pets with level/stage, and adoptable pet types.';
comment on function public.list_habit_stats() is 'C: per active habit current/longest streak over scheduled days, completed days and total quantity; plus distinct completed dates.';
comment on function public.habit_checkins_award_food() is 'C: awards pet_rules.reward_food once per scheduled habit day when the day first reaches its target.';
