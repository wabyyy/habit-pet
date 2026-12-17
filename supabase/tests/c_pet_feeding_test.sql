-- C 領養、達標獎勵、餵食升級、連續達標的驗收測試（交易回滾，不留下任何資料）
-- 前提：已套用 202612030001 與 202612090001（之後的 202612140001 也相容）；profiles 至少有兩個帳號。
-- 用法：整份貼到 Supabase SQL Editor 執行。成功時最後顯示「C 寵物與飼料測試全部通過」；
--       任何一項失敗會顯示 FAIL 與原因，整個交易回滾。

begin;

do $test$
declare
  u1 uuid;
  u2 uuid;
  tz1 text;
  v_today date;
  v_y date;
  r jsonb;
  ov jsonb;
  h_read bigint;
  h_check bigint;
  rev_read int;
  rev_check int;
  pet jsonb;
  v_pet_id bigint;
  req_adopt uuid := gen_random_uuid();
  req_feed uuid := gen_random_uuid();
  bal int;
  bal2 int;
  v_hint text;
  v_n int;
begin
  select id, timezone into u1, tz1 from public.profiles order by id limit 1;
  select id into u2 from public.profiles where id <> u1 order by id limit 1;
  if u2 is null then
    raise exception 'FAIL: 需要至少兩個帳號（profiles）才能測試。';
  end if;
  -- 第 8 節要驗證「非好友不能餵」：先移除兩人之間的好友關係（交易回滾後還原）
  delete from public.friendships where requester_id in (u1, u2) and recipient_id in (u1, u2);
  v_today := (now() at time zone tz1)::date;
  v_y := v_today - 1;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', u1::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', u1::text, true);
  execute 'set local role authenticated';

  -- ===== 1. 寵物頁資料：只有貓、狗兩種，規則與 B 的前端一致 =====
  ov := public.get_pet_overview();
  if jsonb_array_length(ov -> 'petTypes') <> 2
     or not (ov -> 'petTypes') @> '[{"code":"cat"},{"code":"dog"}]'::jsonb then
    raise exception 'FAIL: 寵物種類應只有 cat、dog，得到 %', ov -> 'petTypes';
  end if;
  if (ov #>> '{rules,experiencePerLevel}')::int <> 100 or (ov #>> '{rules,youngLevel}')::int <> 3
     or (ov #>> '{rules,adultLevel}')::int <> 5 then
    raise exception 'FAIL: 成長規則應為每 100 經驗一級、Lv3 成長期、Lv5 成年期，得到 %', ov -> 'rules';
  end if;

  -- ===== 2. 領養：檢查種類與名字；重送不重複 =====
  begin
    perform public.adopt_pet('rabbit', '小白', gen_random_uuid());
    raise exception 'FAIL: 不存在的種類應被拒絕';
  exception when sqlstate '22023' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'INVALID_PET_TYPE' then raise exception 'FAIL: 預期 INVALID_PET_TYPE，得到 %', v_hint; end if;
  end;
  begin
    perform public.adopt_pet('cat', '   ', gen_random_uuid());
    raise exception 'FAIL: 空白名字應被拒絕';
  exception when sqlstate '22023' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'INVALID_PET_NAME' then raise exception 'FAIL: 預期 INVALID_PET_NAME，得到 %', v_hint; end if;
  end;
  begin
    perform public.adopt_pet('cat', repeat('喵', 21), gen_random_uuid());
    raise exception 'FAIL: 21 個字的名字應被拒絕';
  exception when sqlstate '22023' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'INVALID_PET_NAME' then raise exception 'FAIL: 預期 INVALID_PET_NAME，得到 %', v_hint; end if;
  end;

  pet := public.adopt_pet('cat', '  C測試麻糬 ', req_adopt);
  v_pet_id := (pet ->> 'id')::bigint;
  if pet ->> 'name' <> 'C測試麻糬' or pet ->> 'typeCode' <> 'cat' or (pet ->> 'level')::int <> 1
     or pet ->> 'stage' <> 'baby' or (pet ->> 'experience')::int <> 0 then
    raise exception 'FAIL: 新領養的寵物應為 Lv1 幼年、名字去除前後空白，得到 %', pet;
  end if;
  r := public.adopt_pet('cat', 'C測試麻糬', req_adopt);
  if (r ->> 'id')::bigint <> v_pet_id then
    raise exception 'FAIL: 領養重送應回傳原寵物 %，得到 %', v_pet_id, r ->> 'id';
  end if;
  begin
    perform public.adopt_pet('dog', 'C測試麻糬', req_adopt);
    raise exception 'FAIL: 同一 requestId 內容不同應被拒絕';
  exception when sqlstate '22023' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'REQUEST_CONFLICT' then raise exception 'FAIL: 預期 REQUEST_CONFLICT，得到 %', v_hint; end if;
  end;

  -- ===== 3. 達標發飼料：首次達標發一次，之後不重複 =====
  r := public.save_habit_settings(null::bigint, 'C測試讀書', 'evening', 'book', 'quantity', 60::numeric, 'min',
                                  '{1,2,3,4,5,6,7}'::smallint[], null::integer, gen_random_uuid());
  h_read := (r ->> 'id')::bigint;
  rev_read := (r ->> 'revision')::int;
  r := public.save_habit_settings(null::bigint, 'C測試喝水', 'morning', 'cup', 'check', null::numeric, 'count',
                                  '{1,2,3,4,5,6,7}'::smallint[], null::integer, gen_random_uuid());
  h_check := (r ->> 'id')::bigint;
  rev_check := (r ->> 'revision')::int;
  execute 'reset role';
  update public.habits set created_at = created_at - interval '3 days' where id in (h_read, h_check);
  execute 'set local role authenticated';

  bal := (public.get_pet_overview() ->> 'foodBalance')::int;
  perform public.record_activity(h_read, 25, (v_y + time '08:00') at time zone tz1, null, gen_random_uuid(), rev_read);
  if (public.get_pet_overview() ->> 'foodBalance')::int <> bal then
    raise exception 'FAIL: 25/60 分鐘未達標，不應發飼料';
  end if;
  perform public.record_activity(h_read, 35, (v_y + time '20:00') at time zone tz1, null, gen_random_uuid(), rev_read);
  if (public.get_pet_overview() ->> 'foodBalance')::int <> bal + 10 then
    raise exception 'FAIL: 25+35 分鐘達標應發 10 飼料，餘額 % → %', bal, public.get_pet_overview() ->> 'foodBalance';
  end if;
  perform public.record_activity(h_read, 10, (v_y + time '21:00') at time zone tz1, null, gen_random_uuid(), rev_read);
  perform public.record_activity(h_check, 1, (v_y + time '07:00') at time zone tz1, null, gen_random_uuid(), rev_check);
  perform public.record_activity(h_check, 1, (v_y + time '09:00') at time zone tz1, null, gen_random_uuid(), rev_check);
  bal2 := (public.get_pet_overview() ->> 'foodBalance')::int;
  if bal2 <> bal + 20 then
    raise exception 'FAIL: 讀書與喝水各發一次，應為 % ，得到 %', bal + 20, bal2;
  end if;
  select count(*) into v_n from public.food_transactions
  where habit_id in (h_read, h_check) and habit_date = v_y and reason = 'habit_reward';
  if v_n <> 2 then raise exception 'FAIL: 每個習慣日恰一筆獎勵，得到 % 筆', v_n; end if;

  -- ===== 4. 餵食：飼料不足時拒絕，不留下任何紀錄 =====
  execute 'reset role';
  update public.pet_rules set feed_cost = bal2 + 1;
  execute 'set local role authenticated';
  begin
    perform public.feed_pet(v_pet_id, gen_random_uuid());
    raise exception 'FAIL: 飼料不足應被拒絕';
  exception when sqlstate '22023' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'INSUFFICIENT_FOOD' then raise exception 'FAIL: 預期 INSUFFICIENT_FOOD，得到 %', v_hint; end if;
  end;
  select count(*) into v_n from public.pet_interactions where pet_id = v_pet_id;
  if v_n <> 0 then raise exception 'FAIL: 飼料不足不應留下餵食紀錄'; end if;
  execute 'reset role';
  update public.pet_rules set feed_cost = 20;
  execute 'set local role authenticated';

  -- ===== 5. 餵食成功：扣 20、加 15 經驗；重送不重複扣款 =====
  r := public.feed_pet(v_pet_id, req_feed);
  if (r ->> 'foodBalance')::int <> bal2 - 20 or (r #>> '{pet,experience}')::int <> 15
     or (r ->> 'experienceGained')::int <> 15 or (r ->> 'levelBefore')::int <> 1 or (r ->> 'levelAfter')::int <> 1
     or (r ->> 'stageChanged')::boolean then
    raise exception 'FAIL: 第一次餵食應扣 20、經驗 15、仍為 Lv1，得到 %', r;
  end if;
  r := public.feed_pet(v_pet_id, req_feed);
  if (r ->> 'foodBalance')::int <> bal2 - 20 or (r #>> '{pet,experience}')::int <> 15 then
    raise exception 'FAIL: 餵食重送不應重複扣款或加經驗，得到 %', r;
  end if;
  begin
    perform public.feed_pet(v_pet_id + 1000000, req_feed);
    raise exception 'FAIL: 同一 requestId 換寵物應被拒絕';
  exception when sqlstate '22023' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'REQUEST_CONFLICT' then raise exception 'FAIL: 預期 REQUEST_CONFLICT，得到 %', v_hint; end if;
  end;

  -- ===== 6. 一次跨多級並進入成長期（暫時調高經驗） =====
  -- 先完成今天的喝水拿 10 飼料，確保測試帳號一定付得起（真實帳號原本可能是 0）
  perform public.record_activity(h_check, 1, now(), null, gen_random_uuid(), rev_check);
  execute 'reset role';
  update public.pet_rules set feed_experience = 250, feed_cost = 1;
  execute 'set local role authenticated';
  r := public.feed_pet(v_pet_id, gen_random_uuid());
  if (r ->> 'levelBefore')::int <> 1 or (r ->> 'levelAfter')::int <> 3 or (r ->> 'levelsGained')::int <> 2
     or r ->> 'stageBefore' <> 'baby' or r ->> 'stageAfter' <> 'young' or not (r ->> 'stageChanged')::boolean
     or (r #>> '{pet,experience}')::int <> 265 or (r #>> '{pet,experienceInLevel}')::int <> 65 then
    raise exception 'FAIL: 15+250 經驗應從 Lv1 幼年升到 Lv3 成長期，得到 %', r;
  end if;
  execute 'reset role';
  update public.pet_rules set feed_experience = 15, feed_cost = 20;
  execute 'set local role authenticated';

  -- 經驗值 = 互動總和；每次餵食恰一筆扣款
  select count(*) into v_n from public.pets p
  where p.id = v_pet_id
    and p.experience = (select sum(i.experience_delta) from public.pet_interactions i where i.pet_id = p.id);
  if v_n <> 1 then raise exception 'FAIL: 寵物經驗值應等於互動經驗總和'; end if;
  select count(*) into v_n from public.pet_interactions i
  where i.pet_id = v_pet_id
    and (select count(*) from public.food_transactions f where f.pet_interaction_id = i.id and f.amount_delta < 0) <> 1;
  if v_n <> 0 then raise exception 'FAIL: 每次餵食應恰有一筆扣款'; end if;

  -- ===== 7. 連續達標、累積天數、累積量 =====
  -- 讀書：建立於 3 天前，只有昨天達標 → 連續 1
  select h.value into r from jsonb_array_elements(public.list_habit_stats() -> 'habits') h
  where h.value ->> 'habitId' = h_read::text;
  if (r ->> 'currentStreak')::int <> 1 or (r ->> 'longestStreak')::int <> 1 or (r ->> 'completedDays')::int <> 1
     or (r ->> 'totalQuantity')::numeric <> 70 or r ->> 'unitId' <> 'min' then
    raise exception 'FAIL: 讀書應為連續 1、最長 1、累積 1 天、70 分鐘，得到 %', r;
  end if;
  -- 補上前天 → 連續 2；今天尚未達標不算中斷
  perform public.record_activity(h_read, 60, (v_y - 1 + time '20:00') at time zone tz1, null, gen_random_uuid(), rev_read);
  select h.value into r from jsonb_array_elements(public.list_habit_stats() -> 'habits') h
  where h.value ->> 'habitId' = h_read::text;
  if (r ->> 'currentStreak')::int <> 2 or (r ->> 'longestStreak')::int <> 2 or (r ->> 'completedDays')::int <> 2 then
    raise exception 'FAIL: 補登前天後應為連續 2、累積 2 天，得到 %', r;
  end if;
  -- 今天也達標 → 連續 3
  perform public.record_activity(h_read, 60, now(), null, gen_random_uuid(), rev_read);
  select h.value into r from jsonb_array_elements(public.list_habit_stats() -> 'habits') h
  where h.value ->> 'habitId' = h_read::text;
  if (r ->> 'currentStreak')::int <> 3 or (r ->> 'totalQuantity')::numeric <> 190 then
    raise exception 'FAIL: 今天達標後應為連續 3、累積 190 分鐘，得到 %', r;
  end if;
  -- 喝水：昨天與今天 → 連續 2；勾選型累積量為次數（昨天第二次是同日重送，不重複算）
  select h.value into r from jsonb_array_elements(public.list_habit_stats() -> 'habits') h
  where h.value ->> 'habitId' = h_check::text;
  if (r ->> 'currentStreak')::int <> 2 or (r ->> 'completedDays')::int <> 2 or (r ->> 'totalQuantity')::numeric <> 2 then
    raise exception 'FAIL: 喝水應為連續 2、累積 2 天、2 次，得到 %', r;
  end if;

  -- ===== 8. 跨帳號：非好友的 u2 看不到、也不能餵 u1 的寵物 =====
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u2::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', u2::text, true);
  if exists (select 1 from jsonb_array_elements(public.get_pet_overview() -> 'pets') p
             where (p.value ->> 'id')::bigint = v_pet_id) then
    raise exception 'FAIL: u2 不應看到 u1 的寵物';
  end if;
  select count(*) into v_n from public.pets where id = v_pet_id;
  if v_n <> 0 then raise exception 'FAIL: RLS 應擋住 u2 直接讀 u1 的寵物'; end if;
  select count(*) into v_n from public.food_transactions where user_id = u1;
  if v_n <> 0 then raise exception 'FAIL: RLS 應擋住 u2 讀 u1 的飼料交易'; end if;
  select count(*) into v_n from public.pet_interactions where pet_id = v_pet_id;
  if v_n <> 0 then raise exception 'FAIL: RLS 應擋住 u2 讀 u1 寵物的互動'; end if;
  begin
    perform public.feed_pet(v_pet_id, gen_random_uuid());
    raise exception 'FAIL: u2 不應能餵 u1 的寵物';
  exception when sqlstate '42501' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'NOT_FOUND' then raise exception 'FAIL: 預期 NOT_FOUND，得到 %', v_hint; end if;
  end;

  -- ===== 9. 前端不能直接寫表 =====
  begin
    insert into public.pets (owner_id, pet_type_id, name) values (u2, (select id from public.pet_types limit 1), '偷偷領養');
    raise exception 'FAIL: 不應能直接新增寵物';
  exception when insufficient_privilege then
    null;
  end;
  begin
    insert into public.food_transactions (user_id, amount_delta, reason) values (u2, 999, 'habit_reward');
    raise exception 'FAIL: 不應能直接新增飼料';
  exception when insufficient_privilege then
    null;
  end;

  -- ===== 10. 未登入（anon）不能呼叫 =====
  execute 'reset role';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('request.jwt.claim.sub', '', true);
  execute 'set local role anon';
  begin
    perform public.get_pet_overview();
    raise exception 'FAIL: anon 不應能呼叫 get_pet_overview';
  exception when insufficient_privilege then
    null;
  end;
  execute 'reset role';

  -- ===== 11. 資料庫層：飼料交易必須有來源，且獎勵屬於習慣主人 =====
  begin
    insert into public.food_transactions (user_id, amount_delta, reason) values (u1, 10, 'habit_reward');
    raise exception 'FAIL: 沒有來源習慣日的獎勵應被拒絕';
  exception when check_violation then
    null;
  end;
  begin
    insert into public.food_transactions (user_id, amount_delta, reason, habit_id, habit_date)
    values (u2, 10, 'habit_reward', h_read, v_today - 2);
    raise exception 'FAIL: 獎勵給非習慣主人應被拒絕';
  exception when sqlstate '23514' then
    null;
  end;
  begin
    insert into public.food_transactions (user_id, amount_delta, reason, habit_id, habit_date)
    values (u1, 10, 'habit_reward', h_read, v_y);
    raise exception 'FAIL: 同一習慣日第二筆獎勵應被拒絕';
  exception when unique_violation then
    null;
  end;
end
$test$;

select 'C 寵物與飼料測試全部通過' as result;

rollback;
