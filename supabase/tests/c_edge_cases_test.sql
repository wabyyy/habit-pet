-- C 12/21–12/27 邊界與失敗情境測試（交易回滾，不留下任何資料）
-- 前提：已套用 202612030001、202612090001、202612140001、202612210001；profiles 至少有兩個帳號。
-- 用法：整份貼到 Supabase SQL Editor 執行。成功時最後顯示「C 邊界測試全部通過」；
--       任何一項失敗會顯示 FAIL 與原因，整個交易回滾。
-- 角色：u1＝主要測試帳號（寵物主人），u2＝好友。兩人的時區在測試中設為 Asia/Taipei。
-- 涵蓋（對應週計畫 12/21–12/27）：
--   A 達標門檻      B 休息日          C 跨日與改時區     D 補登
--   E 修改／取消後的獎勵              F 等級門檻與一次跨多級
--   G 交易失敗（模擬寫入失敗，整筆回滾後可用同一識別碼重送）
--   H 好友餵食邊界  I 飼料不足與重送  J 時區無效
-- 注意：G 會在交易中暫時建立一個觸發器模擬失敗，交易結束時一起回滾。

begin;

do $test$
declare
  tz constant text := 'Asia/Taipei';
  u1 uuid;
  u2 uuid;
  t date;          -- u1 的今天（台北）
  y date;          -- 昨天
  y2 date;         -- 前天
  m date;          -- 兩週前的星期一
  d_a date;
  d_b date;
  d_c date;
  d_d date;
  hq bigint;  rev_q int;   -- 計量（分鐘）→ 之後改成勾選
  hc bigint;  rev_c int;   -- 勾選，每天
  hr bigint;  rev_r int;   -- 勾選，一三五
  hm bigint;  rev_m int;   -- 計量 30 分鐘，每天
  hn bigint;  rev_n int;   -- 今天才建立的習慣
  hv bigint;  rev_v int;   -- u2 的習慣
  pa bigint;
  pb bigint;
  q2 bigint;
  r jsonb;
  a jsonb;
  req_hc_y uuid := gen_random_uuid();
  req_hm uuid := gen_random_uuid();
  req_fail uuid := gen_random_uuid();
  req_rw uuid := gen_random_uuid();
  req_shared uuid := gen_random_uuid();
  req_last uuid := gen_random_uuid();
  v_id text;
  v_hint text;
  v_msg text;
  v_n int;
  v_sum int;
  v_bal int;
  v_bal2 int;
  v_exp int;
  v_q numeric;
  v_days smallint[];
  i int;
  xp int[] := array[99, 1, 99, 1, 199, 1];
  ex_exp int[] := array[99, 100, 199, 200, 399, 400];
  ex_lv int[] := array[1, 2, 2, 3, 4, 5];
  ex_st text[] := array['baby', 'baby', 'baby', 'young', 'young', 'adult'];
  ex_gain int[] := array[0, 1, 0, 1, 1, 1];
  ex_chg boolean[] := array[false, false, false, true, false, true];
begin
  select id into u1 from public.profiles order by id limit 1;
  select id into u2 from public.profiles where id <> u1 order by id limit 1;
  if u2 is null then
    raise exception 'FAIL: 需要至少兩個帳號（profiles）才能測試。';
  end if;

  -- ===== 準備：固定時區、數值，清掉兩人之間的好友關係 =====
  update public.profiles set timezone = tz where id in (u1, u2);
  update public.pet_rules set reward_food = 10, feed_cost = 20, feed_experience = 15,
                              experience_per_level = 100, young_level = 3, adult_level = 5;
  delete from public.friendships where requester_id in (u1, u2) and recipient_id in (u1, u2);
  t := (now() at time zone tz)::date;
  y := t - 1;
  y2 := t - 2;
  m := date_trunc('week', t)::date - 14;
  d_a := t - 20;
  d_b := t - 19;
  d_c := t - 18;
  d_d := t - 17;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', u1::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', u1::text, true);
  execute 'set local role authenticated';

  r := public.save_habit_settings(null::bigint, 'C邊界讀書', 'evening', 'book', 'quantity', 60::numeric, 'min',
                                  '{1,2,3,4,5,6,7}'::smallint[], null::integer, gen_random_uuid());
  hq := (r ->> 'id')::bigint;  rev_q := (r ->> 'revision')::int;
  r := public.save_habit_settings(null::bigint, 'C邊界喝水', 'morning', 'cup', 'check', null::numeric, 'count',
                                  '{1,2,3,4,5,6,7}'::smallint[], null::integer, gen_random_uuid());
  hc := (r ->> 'id')::bigint;  rev_c := (r ->> 'revision')::int;
  r := public.save_habit_settings(null::bigint, 'C邊界運動', 'noon', 'dumbbell', 'check', null::numeric, 'count',
                                  '{1,3,5}'::smallint[], null::integer, gen_random_uuid());
  hr := (r ->> 'id')::bigint;  rev_r := (r ->> 'revision')::int;
  r := public.save_habit_settings(null::bigint, 'C邊界冥想', 'evening', 'moon', 'quantity', 30::numeric, 'min',
                                  '{1,2,3,4,5,6,7}'::smallint[], null::integer, gen_random_uuid());
  hm := (r ->> 'id')::bigint;  rev_m := (r ->> 'revision')::int;

  -- 習慣建立時間往前移 40 天，才能補登過去的日期
  execute 'reset role';
  update public.habits set created_at = created_at - interval '40 days' where id in (hq, hc, hr, hm);
  execute 'set local role authenticated';

  -- ===== A. 達標門檻：59.99／60 分鐘；達標後再記錄不重複發獎勵；活動量的上下限 =====
  perform public.record_activity(hq, 59.99, (d_a + time '08:00') at time zone tz, null, gen_random_uuid(), rev_q);
  select p.value into r from jsonb_array_elements(public.list_daily_progress(d_a)) p where p.value ->> 'habitId' = hq::text;
  select count(*) into v_n from public.food_transactions
  where reason = 'habit_reward' and habit_id = hq and habit_date = d_a;
  if (r ->> 'value')::numeric <> 59.99 or (r ->> 'isCompleted')::boolean or v_n <> 0 then
    raise exception 'FAIL A1: 59.99/60 應未達標、沒有獎勵，得到 %，獎勵 % 筆', r, v_n;
  end if;
  perform public.record_activity(hq, 0.01, (d_a + time '09:00') at time zone tz, null, gen_random_uuid(), rev_q);
  select p.value into r from jsonb_array_elements(public.list_daily_progress(d_a)) p where p.value ->> 'habitId' = hq::text;
  select count(*), coalesce(sum(amount_delta), 0) into v_n, v_sum from public.food_transactions
  where reason = 'habit_reward' and habit_id = hq and habit_date = d_a;
  if (r ->> 'value')::numeric <> 60 or not (r ->> 'isCompleted')::boolean or v_n <> 1 or v_sum <> 10 then
    raise exception 'FAIL A2: 剛好 60/60 應達標並發一次 10 飼料，得到 %，獎勵 % 筆共 %', r, v_n, v_sum;
  end if;
  perform public.record_activity(hq, 5, (d_a + time '10:00') at time zone tz, null, gen_random_uuid(), rev_q);
  select count(*) into v_n from public.food_transactions
  where reason = 'habit_reward' and habit_id = hq and habit_date = d_a;
  if v_n <> 1 then raise exception 'FAIL A3: 達標後再記錄不應再發獎勵，得到 % 筆', v_n; end if;
  foreach v_q in array array[0, 0.001, -1, 100000.01]::numeric[] loop
    begin
      perform public.record_activity(hq, v_q, (d_a + time '12:00') at time zone tz, null, gen_random_uuid(), rev_q);
      raise exception 'FAIL A4: 活動量 % 應被拒絕', v_q;
    exception when sqlstate '22023' then
      get stacked diagnostics v_hint = pg_exception_hint;
      if v_hint <> 'INVALID_QUANTITY' then raise exception 'FAIL A4: 活動量 % 預期 INVALID_QUANTITY，得到 %', v_q, v_hint; end if;
    end;
  end loop;

  -- ===== B. 休息日：一三五的習慣；非排程日不能記錄、不發獎勵；連續天數略過休息日 =====
  perform public.record_activity(hr, 1, (m + time '12:00') at time zone tz, null, gen_random_uuid(), rev_r);
  perform public.record_activity(hr, 1, (m + 4 + time '12:00') at time zone tz, null, gen_random_uuid(), rev_r);
  perform public.record_activity(hr, 1, (m + 7 + time '12:00') at time zone tz, null, gen_random_uuid(), rev_r);
  foreach i in array array[1, 5, 6] loop
    begin
      perform public.record_activity(hr, 1, (m + i + time '12:00') at time zone tz, null, gen_random_uuid(), rev_r);
      raise exception 'FAIL B1: % 不是排程日，應被拒絕', m + i;
    exception when sqlstate '22023' then
      get stacked diagnostics v_hint = pg_exception_hint;
      if v_hint <> 'NOT_SCHEDULED' then raise exception 'FAIL B1: 預期 NOT_SCHEDULED，得到 %', v_hint; end if;
    end;
  end loop;
  select count(*) into v_n from public.food_transactions where reason = 'habit_reward' and habit_id = hr;
  if v_n <> 3 then raise exception 'FAIL B2: 三個排程日各一次獎勵，應為 3 筆，得到 %', v_n; end if;
  select h.value into r from jsonb_array_elements(public.list_habit_stats() -> 'habits') h where h.value ->> 'habitId' = hr::text;
  if (r ->> 'completedDays')::int <> 3 or (r ->> 'longestStreak')::int <> 2 or (r ->> 'currentStreak')::int <> 0 then
    raise exception 'FAIL B3: 一、（漏三）、五、一 → 累積 3、最長 2（跨週末休息日）、目前 0，得到 %', r;
  end if;

  -- ===== C. 跨日：午夜前後歸屬不同日期；分鐘型跨午夜的重疊；改時區不改舊紀錄 =====
  a := public.record_activity(hm, 30, (y + time '00:10') at time zone tz, null, req_hm, rev_m);
  if a ->> 'habitDate' <> to_char(y, 'YYYY-MM-DD') then
    raise exception 'FAIL C1: 00:10 結束的 30 分鐘應歸 %，得到 %', y, a ->> 'habitDate';
  end if;
  begin
    perform public.record_activity(hm, 30, (y2 + time '23:50') at time zone tz, null, gen_random_uuid(), rev_m);
    raise exception 'FAIL C2: 23:20–23:50 與 23:40–00:10 跨午夜重疊，應被拒絕';
  exception when sqlstate '22023' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'ACTIVITY_OVERLAP' then raise exception 'FAIL C2: 預期 ACTIVITY_OVERLAP，得到 %', v_hint; end if;
  end;
  a := public.record_activity(hm, 30, (y2 + time '23:40') at time zone tz, null, gen_random_uuid(), rev_m);
  if a ->> 'habitDate' <> to_char(y2, 'YYYY-MM-DD') then
    raise exception 'FAIL C3: 首尾相接（23:10–23:40）應允許並歸 %，得到 %', y2, a;
  end if;

  a := public.record_activity(hc, 1, (y2 + time '23:59:59') at time zone tz, null, gen_random_uuid(), rev_c);
  v_id := a ->> 'id';
  r := public.record_activity(hc, 1, (y + time '00:00') at time zone tz, null, req_hc_y, rev_c);
  if a ->> 'habitDate' <> to_char(y2, 'YYYY-MM-DD') or r ->> 'habitDate' <> to_char(y, 'YYYY-MM-DD') then
    raise exception 'FAIL C4: 23:59:59 歸 %、00:00 歸 %，得到 % / %', y2, y, a ->> 'habitDate', r ->> 'habitDate';
  end if;
  a := public.record_activity(hc, 1, (y + time '12:00') at time zone tz, null, gen_random_uuid(), rev_c);
  if a ->> 'id' <> r ->> 'id' then raise exception 'FAIL C5: 勾選型同一天第二次應回傳原紀錄'; end if;
  select count(*) into v_n from public.food_transactions
  where reason = 'habit_reward' and habit_id = hc and habit_date in (y, y2);
  if v_n <> 2 then raise exception 'FAIL C6: 午夜前後兩天各發一次獎勵，應為 2 筆，得到 %', v_n; end if;

  execute 'reset role';
  update public.profiles set timezone = 'America/Los_Angeles' where id = u1;
  execute 'set local role authenticated';
  if not exists (select 1 from jsonb_array_elements(public.list_activities(y2)) x where x.value ->> 'id' = v_id) then
    raise exception 'FAIL C7: 改時區後，舊紀錄應維持原本的歸屬日 %', y2;
  end if;
  a := public.record_activity(hc, 1, ((t - 5) + time '00:30') at time zone tz, null, gen_random_uuid(), rev_c);
  if a ->> 'habitDate' <> to_char(t - 6, 'YYYY-MM-DD') then
    raise exception 'FAIL C8: 改成洛杉磯時區後，台北 % 00:30 應歸洛杉磯的 %，得到 %', t - 5, t - 6, a ->> 'habitDate';
  end if;
  execute 'reset role';
  update public.profiles set timezone = tz where id = u1;
  execute 'set local role authenticated';

  -- ===== D. 補登：過去的日期可以補、獎勵時間是送出時間；建立前與未來不可 =====
  a := public.record_activity(hc, 1, ((t - 10) + time '12:00') at time zone tz, null, gen_random_uuid(), rev_c);
  select count(*) into v_n from public.food_transactions f
  where f.reason = 'habit_reward' and f.habit_id = hc and f.habit_date = t - 10 and f.created_at = now();
  if a ->> 'habitDate' <> to_char(t - 10, 'YYYY-MM-DD') or v_n <> 1
     or (a ->> 'submittedAt')::timestamptz <= (a ->> 'occurredAt')::timestamptz then
    raise exception 'FAIL D1: 補登 10 天前應歸該日、獎勵時間為送出時間，得到 %，獎勵 % 筆', a, v_n;
  end if;
  r := public.save_habit_settings(null::bigint, 'C邊界新習慣', 'morning', 'leaf', 'check', null::numeric, 'count',
                                  '{1,2,3,4,5,6,7}'::smallint[], null::integer, gen_random_uuid());
  hn := (r ->> 'id')::bigint;  rev_n := (r ->> 'revision')::int;
  execute 'reset role';
  update public.habits set created_at = now() where id = hn;   -- 確保是「今天」建立
  execute 'set local role authenticated';
  begin
    perform public.record_activity(hn, 1, (y + time '12:00') at time zone tz, null, gen_random_uuid(), rev_n);
    raise exception 'FAIL D2: 不能補登習慣建立之前的日期';
  exception when sqlstate '22023' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'NOT_SCHEDULED' then raise exception 'FAIL D2: 預期 NOT_SCHEDULED，得到 %', v_hint; end if;
  end;
  begin
    perform public.record_activity(hn, 1, now() + interval '1 minute', null, gen_random_uuid(), rev_n);
    raise exception 'FAIL D3: 未來的時間應被拒絕';
  exception when sqlstate '22023' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'FUTURE_ACTIVITY' then raise exception 'FAIL D3: 預期 FUTURE_ACTIVITY，得到 %', v_hint; end if;
  end;
  perform public.record_activity(hr, 1, (m + 2 + time '12:00') at time zone tz, null, gen_random_uuid(), rev_r);
  select h.value into r from jsonb_array_elements(public.list_habit_stats() -> 'habits') h where h.value ->> 'habitId' = hr::text;
  if (r ->> 'completedDays')::int <> 4 or (r ->> 'longestStreak')::int <> 4 then
    raise exception 'FAIL D4: 補登漏掉的星期三後，累積 4、最長 4，得到 %', r;
  end if;

  -- ===== E. 修改／取消後的獎勵：已發的獎勵不收回；之後依新設定判斷；同一習慣日最多一次 =====
  select coalesce(sum(amount_delta), 0) into v_bal from public.food_transactions where user_id = u1;
  -- E1 目標 60 → 90：已發的獎勵保留，進度依新目標顯示未達標
  r := public.save_habit_settings(hq, 'C邊界讀書', 'evening', 'book', 'quantity', 90::numeric, 'min',
                                  '{1,2,3,4,5,6,7}'::smallint[], rev_q, gen_random_uuid());
  rev_q := (r ->> 'revision')::int;
  select p.value into r from jsonb_array_elements(public.list_daily_progress(d_a)) p where p.value ->> 'habitId' = hq::text;
  select count(*) into v_n from public.food_transactions where reason = 'habit_reward' and habit_id = hq and habit_date = d_a;
  select coalesce(sum(amount_delta), 0) into v_bal2 from public.food_transactions where user_id = u1;
  if (r ->> 'isCompleted')::boolean or v_n <> 1 or v_bal2 <> v_bal then
    raise exception 'FAIL E1: 提高目標後進度未達標、獎勵保留、餘額不變，得到 %，獎勵 % 筆，餘額 %→%', r, v_n, v_bal, v_bal2;
  end if;
  -- E2 目標 90 → 50：獎勵在「打卡時」判斷，降低目標本身不發；下一次打卡才發
  perform public.record_activity(hq, 70, (d_b + time '08:00') at time zone tz, null, gen_random_uuid(), rev_q);
  r := public.save_habit_settings(hq, 'C邊界讀書', 'evening', 'book', 'quantity', 50::numeric, 'min',
                                  '{1,2,3,4,5,6,7}'::smallint[], rev_q, gen_random_uuid());
  rev_q := (r ->> 'revision')::int;
  select p.value into r from jsonb_array_elements(public.list_daily_progress(d_b)) p where p.value ->> 'habitId' = hq::text;
  select count(*) into v_n from public.food_transactions where reason = 'habit_reward' and habit_id = hq and habit_date = d_b;
  if not (r ->> 'isCompleted')::boolean or v_n <> 0 then
    raise exception 'FAIL E2: 降低目標後進度顯示達標，但獎勵要等下一次打卡，得到 %，獎勵 % 筆', r, v_n;
  end if;
  perform public.record_activity(hq, 1, (d_b + time '09:00') at time zone tz, null, gen_random_uuid(), rev_q);
  select count(*) into v_n from public.food_transactions where reason = 'habit_reward' and habit_id = hq and habit_date = d_b;
  if v_n <> 1 then raise exception 'FAIL E2: 降低目標後下一次打卡應發獎勵，得到 % 筆', v_n; end if;
  -- E3 用舊版本號記錄 → CONFLICT
  begin
    perform public.record_activity(hq, 5, (d_b + time '10:00') at time zone tz, null, gen_random_uuid(), rev_q - 1);
    raise exception 'FAIL E3: 舊版本號應被拒絕';
  exception when sqlstate '40001' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'CONFLICT' then raise exception 'FAIL E3: 預期 CONFLICT，得到 %', v_hint; end if;
  end;
  -- E4 計量 → 勾選：舊的分鐘紀錄不算；當天仍可打勾（202612210001 修正）；同一習慣日不重複發獎勵
  r := public.save_habit_settings(hq, 'C邊界讀書', 'evening', 'book', 'check', null::numeric, 'count',
                                  '{1,2,3,4,5,6,7}'::smallint[], rev_q, gen_random_uuid());
  rev_q := (r ->> 'revision')::int;
  select p.value into r from jsonb_array_elements(public.list_daily_progress(d_a)) p where p.value ->> 'habitId' = hq::text;
  if (r ->> 'isCompleted')::boolean then raise exception 'FAIL E4: 改成勾選後舊的分鐘紀錄不應算達標，得到 %', r; end if;
  a := public.record_activity(hq, 1, (d_a + time '20:00') at time zone tz, null, gen_random_uuid(), rev_q);
  select p.value into r from jsonb_array_elements(public.list_daily_progress(d_a)) p where p.value ->> 'habitId' = hq::text;
  if a ->> 'goalType' <> 'check' or not (r ->> 'isCompleted')::boolean then
    raise exception 'FAIL E4: 改成勾選後當天應能打勾並達標（不應回傳舊的分鐘紀錄），得到 % / %', a, r;
  end if;
  select count(*) into v_n from public.food_transactions where reason = 'habit_reward' and habit_id = hq and habit_date = d_a;
  if v_n <> 1 then raise exception 'FAIL E4: 同一習慣日最多一次獎勵，得到 % 筆', v_n; end if;
  perform public.record_activity(hq, 1, (d_c + time '20:00') at time zone tz, null, gen_random_uuid(), rev_q);
  select count(*) into v_n from public.food_transactions where reason = 'habit_reward' and habit_id = hq and habit_date = d_c;
  if v_n <> 1 then raise exception 'FAIL E4: 改型別後新的一天應照常發獎勵，得到 % 筆', v_n; end if;
  -- E5 從排程移除某個星期：已發的獎勵保留，該星期之後不能再記錄
  select array_agg(d::smallint order by d) into v_days from generate_series(1, 7) d where d <> extract(isodow from y);
  r := public.save_habit_settings(hc, 'C邊界喝水', 'morning', 'cup', 'check', null::numeric, 'count',
                                  v_days, rev_c, gen_random_uuid());
  rev_c := (r ->> 'revision')::int;
  select count(*) into v_n from public.food_transactions where reason = 'habit_reward' and habit_id = hc and habit_date = y;
  if v_n <> 1 then raise exception 'FAIL E5: 移除排程日後原本的獎勵應保留，得到 % 筆', v_n; end if;
  begin
    perform public.record_activity(hc, 1, ((y - 7) + time '12:00') at time zone tz, null, gen_random_uuid(), rev_c);
    raise exception 'FAIL E5: 已移除的星期應不能再記錄';
  exception when sqlstate '22023' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'NOT_SCHEDULED' then raise exception 'FAIL E5: 預期 NOT_SCHEDULED，得到 %', v_hint; end if;
  end;
  -- E6 停用（取消）：不能記錄、獎勵與餘額不變、統計暫不顯示；重送仍拿回原結果；重新啟用後歷史仍在
  select coalesce(sum(amount_delta), 0) into v_bal from public.food_transactions where user_id = u1;
  r := public.set_habit_active(hc, false, rev_c);
  rev_c := (r ->> 'revision')::int;
  begin
    perform public.record_activity(hc, 1, now(), null, gen_random_uuid(), rev_c);
    raise exception 'FAIL E6: 停用的習慣不能記錄';
  exception when sqlstate '22023' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'NOT_FOUND' then raise exception 'FAIL E6: 預期 NOT_FOUND，得到 %', v_hint; end if;
  end;
  a := public.record_activity(hc, 1, (y + time '00:00') at time zone tz, null, req_hc_y, rev_c);
  if a ->> 'habitDate' <> to_char(y, 'YYYY-MM-DD') then
    raise exception 'FAIL E6: 停用後重送原請求應回傳原紀錄，得到 %', a;
  end if;
  select coalesce(sum(amount_delta), 0) into v_bal2 from public.food_transactions where user_id = u1;
  if v_bal2 <> v_bal
     or exists (select 1 from jsonb_array_elements(public.list_habit_stats() -> 'habits') h where h.value ->> 'habitId' = hc::text)
     or exists (select 1 from jsonb_array_elements(public.list_daily_progress(y2)) p where p.value ->> 'habitId' = hc::text) then
    raise exception 'FAIL E6: 停用後餘額不變（%→%）、統計與每日進度不顯示該習慣', v_bal, v_bal2;
  end if;
  r := public.set_habit_active(hc, true, rev_c);
  rev_c := (r ->> 'revision')::int;
  select h.value into r from jsonb_array_elements(public.list_habit_stats() -> 'habits') h where h.value ->> 'habitId' = hc::text;
  if (r ->> 'completedDays')::int <> 4 then
    raise exception 'FAIL E6: 重新啟用後歷史仍在（前天、昨天、6 天前、10 天前共 4 天），得到 %', r;
  end if;
  -- E7 調整 reward_food：舊獎勵維持原數量，新獎勵用新數值
  execute 'reset role';
  update public.pet_rules set reward_food = 25;
  execute 'set local role authenticated';
  perform public.record_activity(hc, 1, now(), null, gen_random_uuid(), rev_c);
  select coalesce(sum(amount_delta) filter (where habit_date = t), 0), coalesce(sum(amount_delta) filter (where habit_date = y), 0)
    into v_sum, v_n
  from public.food_transactions where reason = 'habit_reward' and habit_id = hc;
  if v_sum <> 25 or v_n <> 10 then
    raise exception 'FAIL E7: 新獎勵 25、舊獎勵維持 10，得到 % / %', v_sum, v_n;
  end if;
  execute 'reset role';
  update public.pet_rules set reward_food = 10, feed_cost = 1;
  execute 'set local role authenticated';

  -- ===== F. 等級門檻：99/100、199/200、399/400；一次從 Lv1 跳到 Lv5（略過成長期）=====
  pa := (public.adopt_pet('dog', 'C邊界小黃', gen_random_uuid()) ->> 'id')::bigint;
  for i in 1 .. array_length(xp, 1) loop
    execute 'reset role';
    update public.pet_rules set feed_experience = xp[i];
    execute 'set local role authenticated';
    r := public.feed_pet(pa, gen_random_uuid());
    if (r #>> '{pet,experience}')::int <> ex_exp[i] or (r ->> 'levelAfter')::int <> ex_lv[i]
       or r #>> '{pet,stage}' <> ex_st[i] or (r ->> 'levelsGained')::int <> ex_gain[i]
       or (r ->> 'stageChanged')::boolean <> ex_chg[i] then
      raise exception 'FAIL F1: 經驗 % 應為 Lv% %（升 % 級，階段改變 %），得到 %',
        ex_exp[i], ex_lv[i], ex_st[i], ex_gain[i], ex_chg[i], r;
    end if;
  end loop;
  if (r #>> '{pet,experienceInLevel}')::int <> 0 then
    raise exception 'FAIL F1: 剛好 400 經驗時，本級經驗應為 0，得到 %', r -> 'pet';
  end if;
  pb := (public.adopt_pet('cat', 'C邊界咪咪', gen_random_uuid()) ->> 'id')::bigint;
  execute 'reset role';
  update public.pet_rules set feed_experience = 450;
  execute 'set local role authenticated';
  r := public.feed_pet(pb, gen_random_uuid());
  if (r ->> 'levelBefore')::int <> 1 or (r ->> 'levelAfter')::int <> 5 or (r ->> 'levelsGained')::int <> 4
     or r ->> 'stageBefore' <> 'baby' or r ->> 'stageAfter' <> 'adult' or not (r ->> 'stageChanged')::boolean then
    raise exception 'FAIL F2: 一次 +450 應從 Lv1 幼年跳到 Lv5 成年，得到 %', r;
  end if;
  execute 'reset role';
  update public.pet_rules set experience_per_level = 50;
  execute 'set local role authenticated';
  select p.value into r from jsonb_array_elements(public.get_pet_overview() -> 'pets') p where (p.value ->> 'id')::bigint = pa;
  if (r ->> 'level')::int <> 9 then
    raise exception 'FAIL F3: 每級改成 50 經驗後，400 經驗應即時算成 Lv9，得到 %', r;
  end if;
  execute 'reset role';
  update public.pet_rules set experience_per_level = 100, feed_experience = 15, feed_cost = 1;

  -- ===== G. 交易失敗：寫入飼料交易時失敗 → 整筆回滾；同一識別碼可以重送 =====
  create function public.c_test_fail_tx() returns trigger
  language plpgsql set search_path = ''
  as $f$
  begin
    if new.reason = current_setting('c_test.fail_reason', true) then
      raise exception 'C測試：模擬寫入失敗（%）', new.reason;
    end if;
    return new;
  end;
  $f$;
  create trigger c_test_fail_tx before insert on public.food_transactions
    for each row execute function public.c_test_fail_tx();
  perform set_config('c_test.fail_reason', 'feed', true);
  execute 'set local role authenticated';

  select experience into v_exp from public.pets where id = pa;
  select coalesce(sum(amount_delta), 0) into v_bal from public.food_transactions where user_id = u1;
  begin
    perform public.feed_pet(pa, req_fail);
    raise exception 'FAIL G1: 模擬失敗時餵食應報錯';
  exception when others then
    get stacked diagnostics v_msg = message_text;
    if v_msg not like 'C測試：模擬寫入失敗%' then raise; end if;
  end;
  select count(*) into v_n from public.pet_interactions where actor_id = u1 and request_id = req_fail;
  select coalesce(sum(amount_delta), 0) into v_bal2 from public.food_transactions where user_id = u1;
  if v_n <> 0 or v_bal2 <> v_bal or (select experience from public.pets where id = pa) <> v_exp then
    raise exception 'FAIL G1: 扣款失敗時互動、經驗、餘額都不應改變（互動 % 筆，餘額 %→%）', v_n, v_bal, v_bal2;
  end if;
  perform set_config('c_test.fail_reason', '', true);
  r := public.feed_pet(pa, req_fail);
  if (r #>> '{pet,experience}')::int <> v_exp + 15 or (r ->> 'foodBalance')::int <> v_bal - 1 then
    raise exception 'FAIL G2: 失敗後用同一識別碼重送應成功一次，得到 %', r;
  end if;

  perform set_config('c_test.fail_reason', 'habit_reward', true);
  begin
    perform public.record_activity(hq, 1, (d_d + time '12:00') at time zone tz, null, req_rw, rev_q);
    raise exception 'FAIL G3: 發獎勵失敗時打卡應報錯';
  exception when others then
    get stacked diagnostics v_msg = message_text;
    if v_msg not like 'C測試：模擬寫入失敗%' then raise; end if;
  end;
  if exists (select 1 from public.activity_logs where user_id = u1 and request_id = req_rw)
     or exists (select 1 from public.habit_checkins where habit_id = hq and habit_date = d_d) then
    raise exception 'FAIL G3: 發獎勵失敗時活動與打卡應一起回滾';
  end if;
  perform set_config('c_test.fail_reason', '', true);
  perform public.record_activity(hq, 1, (d_d + time '12:00') at time zone tz, null, req_rw, rev_q);
  select count(*) into v_n from public.food_transactions where reason = 'habit_reward' and habit_id = hq and habit_date = d_d;
  if v_n <> 1 then raise exception 'FAIL G4: 重送後應有活動與一次獎勵，得到 % 筆', v_n; end if;

  execute 'reset role';
  drop trigger c_test_fail_tx on public.food_transactions;
  drop function public.c_test_fail_tx();

  -- ===== H. 好友餵食邊界 =====
  insert into public.friendships (requester_id, recipient_id, status, requested_at, responded_at)
  values (u2, u1, 'accepted', now() - interval '1 hour', now());
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u2::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', u2::text, true);
  execute 'set local role authenticated';
  r := public.save_habit_settings(null::bigint, 'C邊界好友伸展', 'morning', 'cup', 'check', null::numeric, 'count',
                                  '{1,2,3,4,5,6,7}'::smallint[], null::integer, gen_random_uuid());
  hv := (r ->> 'id')::bigint;  rev_v := (r ->> 'revision')::int;
  perform public.record_activity(hv, 1, now(), null, gen_random_uuid(), rev_v);
  q2 := (public.adopt_pet('cat', 'C邊界好友貓', gen_random_uuid()) ->> 'id')::bigint;
  -- H1 兩人用同一個識別碼各自餵對方：識別碼依餵食者區分，互不影響
  r := public.feed_pet(pa, req_shared);
  if not (r ->> 'friendFeed')::boolean or (r ->> 'feedDate')::date <> t then
    raise exception 'FAIL H1: 好友餵食應成功並記主人的今天 %，得到 %', t, r;
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u1::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', u1::text, true);
  r := public.feed_pet(q2, req_shared);
  if not (r ->> 'friendFeed')::boolean or (r #>> '{pet,id}')::bigint <> q2 then
    raise exception 'FAIL H1: 另一人用同一識別碼餵另一隻應是新的餵食，得到 %', r;
  end if;
  -- H2 主人餵自己的寵物沒有每日次數限制
  perform public.feed_pet(pa, gen_random_uuid());
  r := public.feed_pet(pa, gen_random_uuid());
  if (r ->> 'friendFeed')::boolean or r ->> 'feedDate' is not null then
    raise exception 'FAIL H2: 主人自己餵應不受每日一次限制，且不是好友餵食，得到 %', r;
  end if;
  -- H3 解除好友後重新加回（新的好友關係 ID），同一天仍不能再餵同一隻
  execute 'reset role';
  delete from public.friendships where requester_id in (u1, u2) and recipient_id in (u1, u2);
  insert into public.friendships (requester_id, recipient_id, status, requested_at, responded_at)
  values (u1, u2, 'accepted', now() - interval '1 minute', now());
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u2::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', u2::text, true);
  execute 'set local role authenticated';
  begin
    perform public.feed_pet(pa, gen_random_uuid());
    raise exception 'FAIL H3: 重新加好友後同一天不能再餵同一隻';
  exception when sqlstate '22023' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'ALREADY_FED_TODAY' then raise exception 'FAIL H3: 預期 ALREADY_FED_TODAY，得到 %', v_hint; end if;
  end;
  perform public.feed_pet(pb, gen_random_uuid());   -- 另一隻可以
  -- H4 好友關係被拒絕後不能餵，但重送仍拿回原結果
  execute 'reset role';
  update public.friendships set status = 'declined', responded_at = now()
  where requester_id in (u1, u2) and recipient_id in (u1, u2);
  execute 'set local role authenticated';
  begin
    perform public.feed_pet(pb, gen_random_uuid());
    raise exception 'FAIL H4: 非好友不能餵';
  exception when sqlstate '42501' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'NOT_FOUND' then raise exception 'FAIL H4: 預期 NOT_FOUND，得到 %', v_hint; end if;
  end;
  r := public.feed_pet(pa, req_shared);
  if (r #>> '{pet,id}')::bigint <> pa or not (r ->> 'friendFeed')::boolean then
    raise exception 'FAIL H4: 解除好友後重送應拿回原結果，得到 %', r;
  end if;

  -- ===== I. 飼料不足與重送（u1）=====
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u1::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', u1::text, true);
  v_bal := (public.get_pet_overview() ->> 'foodBalance')::int;
  if v_bal < 1 then raise exception 'FAIL I0: 準備失敗，u1 應有飼料，得到 %', v_bal; end if;
  execute 'reset role';
  update public.pet_rules set feed_cost = v_bal;   -- 餘額剛好等於一次餵食
  execute 'set local role authenticated';
  r := public.feed_pet(pa, req_last);
  if (r ->> 'foodBalance')::int <> 0 then raise exception 'FAIL I1: 餘額剛好夠時應能餵且剩 0，得到 %', r; end if;
  select count(*), max(experience) into v_n, v_exp
  from public.pet_interactions i join public.pets p on p.id = i.pet_id where i.actor_id = u1 and p.id = pa;
  begin
    perform public.feed_pet(pa, gen_random_uuid());
    raise exception 'FAIL I2: 餘額 0 應不能餵';
  exception when sqlstate '22023' then
    get stacked diagnostics v_hint = pg_exception_hint, v_msg = message_text;
    if v_hint <> 'INSUFFICIENT_FOOD' or v_msg not like format('%%需要 %s，目前有 0%%', v_bal) then
      raise exception 'FAIL I2: 預期 INSUFFICIENT_FOOD 並說明需要 %、目前 0，得到 % / %', v_bal, v_hint, v_msg;
    end if;
  end;
  if (select count(*) from public.pet_interactions where actor_id = u1 and pet_id = pa) <> v_n
     or (select experience from public.pets where id = pa) <> v_exp then
    raise exception 'FAIL I2: 飼料不足時不應留下紀錄或加經驗';
  end if;
  execute 'reset role';
  update public.pet_rules set feed_experience = 77;
  execute 'set local role authenticated';
  r := public.feed_pet(pa, req_last);
  if (r ->> 'experienceGained')::int <> 15 or (r ->> 'foodBalance')::int <> 0 then
    raise exception 'FAIL I3: 餘額 0 時重送仍拿回原結果（+15，不再扣款），得到 %', r;
  end if;
  begin
    perform public.feed_pet(pb, req_last);
    raise exception 'FAIL I4: 同一識別碼換寵物應被拒絕';
  exception when sqlstate '22023' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'REQUEST_CONFLICT' then raise exception 'FAIL I4: 預期 REQUEST_CONFLICT，得到 %', v_hint; end if;
  end;
  -- I5 習慣設定改過後，重送原本的活動仍拿回原紀錄
  r := public.save_habit_settings(hm, 'C邊界冥想', 'evening', 'moon', 'quantity', 40::numeric, 'min',
                                  '{1,2,3,4,5,6,7}'::smallint[], rev_m, gen_random_uuid());
  a := public.record_activity(hm, 30, (y + time '00:10') at time zone tz, null, req_hm, rev_m);
  if a ->> 'habitDate' <> to_char(y, 'YYYY-MM-DD') or (a ->> 'quantity')::numeric <> 30 then
    raise exception 'FAIL I5: 改設定後重送應回傳原活動，得到 %', a;
  end if;

  -- ===== J. 時區無效：不讓自己的功能或好友的清單、餵食失敗（202612210001 修正）=====
  execute 'reset role';
  update public.profiles set timezone = 'Mars/Base' where id = u1;
  update public.friendships set status = 'accepted', responded_at = now()
  where requester_id in (u1, u2) and recipient_id in (u1, u2);
  update public.pet_rules set feed_cost = 1, feed_experience = 15;
  execute 'set local role authenticated';
  a := public.record_activity(hm, 10, now() - interval '3 hours', null, gen_random_uuid(), (r ->> 'revision')::int);
  if a ->> 'habitDate' <> to_char((now() - interval '3 hours') at time zone tz, 'YYYY-MM-DD') then
    raise exception 'FAIL J1: 時區無效時應以 Asia/Taipei 歸日，得到 %', a;
  end if;
  if public.list_habit_stats() ->> 'today' <> to_char(t, 'YYYY-MM-DD') then
    raise exception 'FAIL J1: 時區無效時統計的今天應為台北的 %', t;
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u2::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', u2::text, true);
  select f.value into r from jsonb_array_elements(public.list_friend_pets() -> 'friends') f where f.value ->> 'userId' = u1::text;
  if r is null or (r ->> 'today')::date <> t then
    raise exception 'FAIL J2: 好友時區無效時，好友清單仍應正常並以台北日期 % 顯示，得到 %', t, r;
  end if;
  begin
    perform public.feed_pet(pa, gen_random_uuid());
    raise exception 'FAIL J3: 今天已餵過 pa，應回 ALREADY_FED_TODAY';
  exception when sqlstate '22023' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'ALREADY_FED_TODAY' then raise exception 'FAIL J3: 預期 ALREADY_FED_TODAY，得到 %', v_hint; end if;
  end;
  execute 'reset role';
  update public.profiles set timezone = '' where id = u1;
  if public.c_user_timezone(u1) <> 'Asia/Taipei' or public.c_user_timezone(u2) <> tz then
    raise exception 'FAIL J4: 空字串應改用 Asia/Taipei，有效時區照用';
  end if;
  if has_function_privilege('authenticated', 'public.c_user_timezone(uuid)', 'execute')
     or has_function_privilege('anon', 'public.c_user_timezone(uuid)', 'execute') then
    raise exception 'FAIL J5: c_user_timezone 是內部函式，前端不應能呼叫';
  end if;
end
$test$;

select 'C 邊界測試全部通過' as result;

rollback;
