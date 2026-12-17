-- C 好友餵食的驗收測試（交易回滾，不留下任何資料）
-- 前提：已套用 202612090001 與 202612140001；profiles 至少有三個帳號。
-- 用法：整份貼到 Supabase SQL Editor 執行。成功時最後顯示「C 好友餵食測試全部通過」；
--       任何一項失敗會顯示 FAIL 與原因，整個交易回滾。
-- 角色：o＝寵物主人、v＝已接受的好友（訪客）、s＝邀請還在等待中的人。

begin;

do $test$
declare
  o uuid;
  v uuid;
  s uuid;
  p1 bigint;
  p2 bigint;
  h bigint;
  rev int;
  r jsonb;
  fl jsonb;
  req1 uuid := gen_random_uuid();
  d1 date;
  d2 date;
  bal int;
  v_hint text;
  v_n int;
begin
  select id into o from public.profiles order by id limit 1;
  select id into v from public.profiles where id <> o order by id limit 1;
  select id into s from public.profiles where id not in (o, v) order by id limit 1;
  if s is null then
    raise exception 'FAIL: 需要至少三個帳號（profiles）才能測試。';
  end if;

  -- ===== 準備：重設三人之間的好友關係；主人時區設在 UTC-11 =====
  delete from public.friendships where requester_id in (o, v, s) and recipient_id in (o, v, s);
  -- v 邀請 o、o 已接受（反方向也要算好友）；s 邀請 o、還沒回覆
  insert into public.friendships (requester_id, recipient_id, status, requested_at, responded_at)
  values (v, o, 'accepted', now() - interval '1 hour', now()),
         (s, o, 'pending', now() - interval '1 hour', null);
  update public.profiles set timezone = 'Pacific/Pago_Pago' where id = o;
  update public.profiles set timezone = 'Pacific/Kiritimati' where id = v;   -- 訪客時區不影響「每天」

  -- ===== 1. 主人領養兩隻寵物 =====
  perform set_config('request.jwt.claims', jsonb_build_object('sub', o::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', o::text, true);
  execute 'set local role authenticated';
  p1 := (public.adopt_pet('dog', 'C測試旺財', gen_random_uuid()) ->> 'id')::bigint;
  p2 := (public.adopt_pet('cat', 'C測試咪咪', gen_random_uuid()) ->> 'id')::bigint;

  -- ===== 2. 訪客完成今天的習慣拿飼料，並看到好友的寵物 =====
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v::text, true);
  r := public.save_habit_settings(null::bigint, 'C測試伸展', 'morning', 'cup', 'check', null::numeric, 'count',
                                  '{1,2,3,4,5,6,7}'::smallint[], null::integer, gen_random_uuid());
  h := (r ->> 'id')::bigint;
  rev := (r ->> 'revision')::int;
  perform public.record_activity(h, 1, now(), null, gen_random_uuid(), rev);

  fl := public.list_friend_pets();
  d1 := (now() at time zone 'Pacific/Pago_Pago')::date;
  select f.value into r from jsonb_array_elements(fl -> 'friends') f where f.value ->> 'userId' = o::text;
  if r is null then raise exception 'FAIL: 已接受的好友（反方向邀請）應出現在清單，得到 %', fl; end if;
  if (r ->> 'today')::date <> d1 then
    raise exception 'FAIL: 好友的「今天」應以主人時區計算為 %，得到 %', d1, r ->> 'today';
  end if;
  -- 主人可能原本就有寵物（真實帳號），只檢查剛領養的兩隻
  if (select count(*) from jsonb_array_elements(r -> 'pets') p
      where (p.value ->> 'id')::bigint in (p1, p2) and not (p.value ->> 'fedToday')::boolean) <> 2 then
    raise exception 'FAIL: 應看到主人新領養的兩隻寵物且今天都還沒餵，得到 %', r -> 'pets';
  end if;
  if exists (select 1 from jsonb_array_elements(fl -> 'friends') f where f.value ->> 'userId' = s::text) then
    raise exception 'FAIL: 沒有好友關係的人不應出現在清單';
  end if;
  bal := (fl ->> 'foodBalance')::int;

  -- ===== 3. 好友餵食：用訪客的飼料、主人的寵物加經驗；重送不重複扣款 =====
  execute 'reset role';
  update public.pet_rules set feed_cost = 5;
  execute 'set local role authenticated';
  r := public.feed_pet(p1, req1);
  if not (r ->> 'friendFeed')::boolean or (r ->> 'feedDate')::date <> d1
     or (r ->> 'foodBalance')::int <> bal - 5 or (r #>> '{pet,experience}')::int <> 15 then
    raise exception 'FAIL: 好友餵食應扣訪客 5、寵物 +15、日期為主人的 %，得到 %', d1, r;
  end if;
  r := public.feed_pet(p1, req1);
  if (r ->> 'foodBalance')::int <> bal - 5 or (r #>> '{pet,experience}')::int <> 15
     or not (r ->> 'friendFeed')::boolean then
    raise exception 'FAIL: 好友餵食重送不應重複扣款，得到 %', r;
  end if;

  -- ===== 4. 同一天（主人時區）再餵同一隻 → ALREADY_FED_TODAY；另一隻仍可餵 =====
  begin
    perform public.feed_pet(p1, gen_random_uuid());
    raise exception 'FAIL: 同一天第二次餵同一隻應被拒絕';
  exception when sqlstate '22023' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'ALREADY_FED_TODAY' then raise exception 'FAIL: 預期 ALREADY_FED_TODAY，得到 %', v_hint; end if;
  end;
  select count(*) into v_n from public.pet_interactions where actor_id = v and pet_id = p1;
  if v_n <> 1 then raise exception 'FAIL: 被拒絕的餵食不應留下紀錄，得到 % 筆', v_n; end if;
  select f.value into r from jsonb_array_elements(public.list_friend_pets() -> 'friends') f
  where f.value ->> 'userId' = o::text;
  if not exists (select 1 from jsonb_array_elements(r -> 'pets') p
                 where (p.value ->> 'id')::bigint = p1 and (p.value ->> 'fedToday')::boolean)
     or exists (select 1 from jsonb_array_elements(r -> 'pets') p
                where (p.value ->> 'id')::bigint = p2 and (p.value ->> 'fedToday')::boolean) then
    raise exception 'FAIL: 只有餵過的那隻應標示 fedToday，得到 %', r -> 'pets';
  end if;

  -- ===== 5. 飼料不足：訪客付不起時拒絕，不留下紀錄 =====
  execute 'reset role';
  update public.pet_rules set feed_cost = bal + 100;
  execute 'set local role authenticated';
  begin
    perform public.feed_pet(p2, gen_random_uuid());
    raise exception 'FAIL: 訪客飼料不足應被拒絕';
  exception when sqlstate '22023' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'INSUFFICIENT_FOOD' then raise exception 'FAIL: 預期 INSUFFICIENT_FOOD，得到 %', v_hint; end if;
  end;
  select count(*) into v_n from public.pet_interactions where pet_id = p2;
  if v_n <> 0 then raise exception 'FAIL: 飼料不足不應留下互動紀錄'; end if;

  -- ===== 6. 「每天」依主人時區：主人改到 UTC+14 後日期往後，可以再餵；沿用升級規則一次跨多級 =====
  execute 'reset role';
  update public.profiles set timezone = 'Pacific/Kiritimati' where id = o;
  update public.pet_rules set feed_cost = 1, feed_experience = 250;
  execute 'set local role authenticated';
  d2 := (now() at time zone 'Pacific/Kiritimati')::date;
  if d2 <= d1 then raise exception 'FAIL: 測試前提錯誤，UTC+14 的日期應晚於 UTC-11'; end if;
  r := public.feed_pet(p1, gen_random_uuid());
  if (r ->> 'feedDate')::date <> d2 or (r ->> 'levelBefore')::int <> 1 or (r ->> 'levelAfter')::int <> 3
     or r ->> 'stageAfter' <> 'young' or not (r ->> 'stageChanged')::boolean
     or (r #>> '{pet,experience}')::int <> 265 then
    raise exception 'FAIL: 主人時區換日後應可再餵，並從 Lv1 升到 Lv3 成長期，得到 %', r;
  end if;
  execute 'reset role';
  update public.pet_rules set feed_cost = 20, feed_experience = 15;
  execute 'set local role authenticated';

  -- 每次好友餵食恰一筆扣款，且扣在訪客身上
  select count(*) into v_n from public.pet_interactions i
  where i.actor_id = v and i.pet_id = p1
    and (select count(*) from public.food_transactions f
         where f.pet_interaction_id = i.id and f.user_id = v and f.amount_delta < 0) <> 1;
  if v_n <> 0 then raise exception 'FAIL: 每次好友餵食應恰有一筆訪客的扣款'; end if;

  -- ===== 7. 主人看得到好友來餵的紀錄，看不到訪客的飼料 =====
  perform set_config('request.jwt.claims', jsonb_build_object('sub', o::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', o::text, true);
  select count(*) into v_n from public.pet_interactions where pet_id = p1 and actor_id = v;
  if v_n <> 2 then raise exception 'FAIL: 主人應看到好友的 2 筆餵食，得到 %', v_n; end if;
  select count(*) into v_n from public.food_transactions where user_id = v;
  if v_n <> 0 then raise exception 'FAIL: 主人不應看到訪客的飼料交易'; end if;
  r := public.get_pet_overview();
  if not exists (select 1 from jsonb_array_elements(r -> 'pets') p
                 where (p.value ->> 'id')::bigint = p1 and (p.value ->> 'experience')::int = 265) then
    raise exception 'FAIL: 主人的寵物經驗應為 265，得到 %', r -> 'pets';
  end if;

  -- ===== 8. 邀請等待中：看不到、也不能餵 =====
  perform set_config('request.jwt.claims', jsonb_build_object('sub', s::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', s::text, true);
  if exists (select 1 from jsonb_array_elements(public.list_friend_pets() -> 'friends') f
             where f.value ->> 'userId' = o::text) then
    raise exception 'FAIL: 邀請等待中的人不應看到主人的寵物';
  end if;
  begin
    perform public.feed_pet(p2, gen_random_uuid());
    raise exception 'FAIL: 非好友不應能餵';
  exception when sqlstate '42501' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'NOT_FOUND' then raise exception 'FAIL: 預期 NOT_FOUND，得到 %', v_hint; end if;
  end;
  select count(*) into v_n from public.pets where id in (p1, p2);
  if v_n <> 0 then raise exception 'FAIL: RLS 應擋住非主人直接讀寵物'; end if;

  -- ===== 9. 解除好友後不能再餵；之前的重送仍拿回原結果 =====
  execute 'reset role';
  update public.friendships set status = 'declined'
  where requester_id = v and recipient_id = o;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v::text, true);
  execute 'set local role authenticated';
  begin
    perform public.feed_pet(p2, gen_random_uuid());
    raise exception 'FAIL: 解除好友後不應能餵';
  exception when sqlstate '42501' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'NOT_FOUND' then raise exception 'FAIL: 預期 NOT_FOUND，得到 %', v_hint; end if;
  end;
  if exists (select 1 from jsonb_array_elements(public.list_friend_pets() -> 'friends') f
             where f.value ->> 'userId' = o::text) then
    raise exception 'FAIL: 解除好友後清單不應再有主人';
  end if;
  r := public.feed_pet(p1, req1);
  if (r ->> 'feedDate')::date <> d1 or (r ->> 'experienceGained')::int <> 15 then
    raise exception 'FAIL: 重送原 requestId 應回傳第一次的結果，得到 %', r;
  end if;

  -- ===== 10. 前端不能直接寫表；未登入不能呼叫 =====
  begin
    insert into public.pet_interactions (actor_id, pet_id, experience_delta, friend_feed_date)
    values (v, p2, 15, d2);
    raise exception 'FAIL: 不應能直接新增互動';
  exception when insufficient_privilege then
    null;
  end;
  execute 'reset role';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('request.jwt.claim.sub', '', true);
  execute 'set local role anon';
  begin
    perform public.list_friend_pets();
    raise exception 'FAIL: anon 不應能呼叫 list_friend_pets';
  exception when insufficient_privilege then
    null;
  end;
  execute 'reset role';

  -- ===== 11. 資料庫層檢查（即使繞過函式也擋得住） =====
  begin
    insert into public.pet_interactions (actor_id, pet_id, experience_delta, friend_feed_date)
    values (s, p2, 15, d2);
    raise exception 'FAIL: 非好友的互動應被拒絕';
  exception when sqlstate '23514' then
    null;
  end;
  begin
    insert into public.pet_interactions (actor_id, pet_id, experience_delta, friend_feed_date)
    values (o, p2, 15, d2);
    raise exception 'FAIL: 主人自己的互動不應有 friend_feed_date';
  exception when sqlstate '23514' then
    null;
  end;
  update public.friendships set status = 'accepted' where requester_id = v and recipient_id = o;
  begin
    insert into public.pet_interactions (actor_id, pet_id, experience_delta, friend_feed_date)
    values (v, p2, 15, null);
    raise exception 'FAIL: 好友餵食缺少日期應被拒絕';
  exception when sqlstate '23514' then
    null;
  end;
  begin
    insert into public.pet_interactions (actor_id, pet_id, experience_delta, friend_feed_date)
    values (v, p2, 15, d2), (v, p2, 15, d2);
    raise exception 'FAIL: 同一天兩筆好友餵食應被唯一索引擋下';
  exception when unique_violation then
    null;
  end;
end
$test$;

select 'C 好友餵食測試全部通過' as result;

rollback;
