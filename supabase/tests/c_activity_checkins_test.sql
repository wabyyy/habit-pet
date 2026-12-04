-- C 活動與打卡 migration 的驗收測試（交易回滾，不留下任何資料）
-- 前提：已套用 202612030001_c_activity_checkins.sql；profiles 至少有兩個帳號。
-- 用法：整份貼到 Supabase SQL Editor 執行。成功時最後顯示「C 活動與打卡測試全部通過」；
--       任何一項失敗會顯示 FAIL 與原因，整個交易回滾。

begin;

do $test$
declare
  u1 uuid;
  u2 uuid;
  tz1 text;
  v_y date;
  r jsonb;
  h_read bigint;
  h_check bigint;
  rev_read int;
  rev_check int;
  a_25 jsonb;
  a_35 jsonb;
  a_10 jsonb;
  a_chk jsonb;
  req_35 uuid := gen_random_uuid();
  v_hint text;
  v_state text;
  v_n int;
  v_list jsonb;
begin
  select id, timezone into u1, tz1 from public.profiles order by id limit 1;
  select id into u2 from public.profiles where id <> u1 order by id limit 1;
  if u2 is null then
    raise exception 'FAIL: 需要至少兩個帳號（profiles）才能測試。';
  end if;
  v_y := (now() at time zone tz1)::date - 1;   -- 以 u1 時區的「昨天」測試，避免未來時間與跨午夜

  -- ===== 以 u1 身分建立兩個每天排程的習慣 =====
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u1::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', u1::text, true);
  execute 'set local role authenticated';

  r := public.save_habit_settings(null::bigint, 'C測試讀書', 'evening', 'book', 'quantity', 60::numeric, 'min',
                                  '{1,2,3,4,5,6,7}'::smallint[], null::integer, gen_random_uuid());
  h_read := (r ->> 'id')::bigint;
  rev_read := (r ->> 'revision')::int;
  r := public.save_habit_settings(null::bigint, 'C測試喝水', 'morning', 'cup', 'check', null::numeric, 'count',
                                  '{1,2,3,4,5,6,7}'::smallint[], null::integer, gen_random_uuid());
  h_check := (r ->> 'id')::bigint;
  rev_check := (r ->> 'revision')::int;

  -- 把建立時間往前移 3 天，才能補登昨天（以管理者身分調整測試資料）
  execute 'reset role';
  update public.habits set created_at = created_at - interval '3 days' where id in (h_read, h_check);
  execute 'set local role authenticated';

  -- ===== 1. 讀書 25 + 35 分鐘 → 當日達標（週驗收項目）=====
  a_25 := public.record_activity(h_read, 25, (v_y + time '08:00') at time zone tz1, '早上讀一點', gen_random_uuid(), rev_read);
  if a_25 ->> 'habitDate' <> to_char(v_y, 'YYYY-MM-DD') then
    raise exception 'FAIL: habitDate 應為 %，得到 %', v_y, a_25 ->> 'habitDate';
  end if;
  select p.value into r from jsonb_array_elements(public.list_daily_progress(v_y)) p where p.value ->> 'habitId' = h_read::text;
  if (r ->> 'value')::numeric <> 25 or (r ->> 'isCompleted')::boolean then
    raise exception 'FAIL: 25 分鐘後應為 25/60 未達標，得到 %', r;
  end if;

  a_35 := public.record_activity(h_read, 35, (v_y + time '20:00') at time zone tz1, null, req_35, rev_read);
  select p.value into r from jsonb_array_elements(public.list_daily_progress(v_y)) p where p.value ->> 'habitId' = h_read::text;
  if (r ->> 'value')::numeric <> 60 or not (r ->> 'isCompleted')::boolean then
    raise exception 'FAIL: 25+35 分鐘應為 60/60 達標，得到 %', r;
  end if;

  -- ===== 2. 同一 requestId 重試回傳原活動；內容不同則拒絕 =====
  r := public.record_activity(h_read, 35, (v_y + time '20:00') at time zone tz1, null, req_35, rev_read);
  if r ->> 'id' <> a_35 ->> 'id' then
    raise exception 'FAIL: 重試應回傳原活動 %，得到 %', a_35 ->> 'id', r ->> 'id';
  end if;
  begin
    perform public.record_activity(h_read, 40, (v_y + time '20:00') at time zone tz1, null, req_35, rev_read);
    raise exception 'FAIL: 同一 requestId 內容不同應被拒絕';
  exception when sqlstate '22023' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'REQUEST_CONFLICT' then raise exception 'FAIL: 預期 REQUEST_CONFLICT，得到 %', v_hint; end if;
  end;

  -- ===== 3. 分鐘時段重疊拒絕；首尾相接允許 =====
  begin
    -- 07:40–08:10 與 07:35–08:00 重疊
    perform public.record_activity(h_read, 30, (v_y + time '08:10') at time zone tz1, null, gen_random_uuid(), rev_read);
    raise exception 'FAIL: 重疊時段應被拒絕';
  exception when sqlstate '22023' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'ACTIVITY_OVERLAP' then raise exception 'FAIL: 預期 ACTIVITY_OVERLAP，得到 %', v_hint; end if;
  end;
  -- 07:25–07:35 剛好接在 07:35–08:00 之前
  a_10 := public.record_activity(h_read, 10, (v_y + time '07:35') at time zone tz1, null, gen_random_uuid(), rev_read);

  -- ===== 4. 勾選型：同日第二次回傳同一筆 =====
  a_chk := public.record_activity(h_check, 999, (v_y + time '09:00') at time zone tz1, null, gen_random_uuid(), rev_check);
  if (a_chk ->> 'quantity')::numeric <> 1 or a_chk ->> 'goalType' <> 'check' or a_chk ->> 'unitId' <> 'count' then
    raise exception 'FAIL: 勾選型應固定為 1 count，得到 %', a_chk;
  end if;
  r := public.record_activity(h_check, 1, (v_y + time '10:00') at time zone tz1, null, gen_random_uuid(), rev_check);
  if r ->> 'id' <> a_chk ->> 'id' then
    raise exception 'FAIL: 勾選型同日應回傳原本那筆';
  end if;
  select p.value into r from jsonb_array_elements(public.list_daily_progress(v_y)) p where p.value ->> 'habitId' = h_check::text;
  if not (r ->> 'isCompleted')::boolean then
    raise exception 'FAIL: 勾選型打卡後應達標，得到 %', r;
  end if;

  -- ===== 5. 未來時間、排程外日期、版本過期、數量錯誤 =====
  begin
    perform public.record_activity(h_read, 10, now() + interval '1 hour', null, gen_random_uuid(), rev_read);
    raise exception 'FAIL: 未來活動應被拒絕';
  exception when sqlstate '22023' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'FUTURE_ACTIVITY' then raise exception 'FAIL: 預期 FUTURE_ACTIVITY，得到 %', v_hint; end if;
  end;
  begin
    perform public.record_activity(h_read, 10, now() - interval '10 days', null, gen_random_uuid(), rev_read);
    raise exception 'FAIL: 習慣建立前的日期應被拒絕';
  exception when sqlstate '22023' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'NOT_SCHEDULED' then raise exception 'FAIL: 預期 NOT_SCHEDULED，得到 %', v_hint; end if;
  end;
  begin
    perform public.record_activity(h_read, 10, (v_y + time '12:00') at time zone tz1, null, gen_random_uuid(), rev_read + 1);
    raise exception 'FAIL: 過期版本應被拒絕';
  exception when sqlstate '40001' then
    null;
  end;
  begin
    perform public.record_activity(h_read, 1.234, (v_y + time '12:00') at time zone tz1, null, gen_random_uuid(), rev_read);
    raise exception 'FAIL: 三位小數應被拒絕';
  exception when sqlstate '22023' then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint <> 'INVALID_QUANTITY' then raise exception 'FAIL: 預期 INVALID_QUANTITY，得到 %', v_hint; end if;
  end;

  -- ===== 6. 活動時間軸：依實際時間新到舊，分開保存實際與送出時間 =====
  v_list := public.list_activities(v_y);
  select count(*) into v_n from jsonb_array_elements(v_list) a
  where a.value ->> 'id' in (a_25 ->> 'id', a_35 ->> 'id', a_10 ->> 'id', a_chk ->> 'id');
  if v_n <> 4 then
    raise exception 'FAIL: 時間軸應有 4 筆測試活動，得到 %', v_n;
  end if;
  if (select array_agg(a ->> 'id' order by o) from jsonb_array_elements(v_list) with ordinality t(a, o)
      where a ->> 'id' in (a_25 ->> 'id', a_35 ->> 'id', a_10 ->> 'id', a_chk ->> 'id'))
     <> array[a_35 ->> 'id', a_chk ->> 'id', a_25 ->> 'id', a_10 ->> 'id'] then
    raise exception 'FAIL: 時間軸排序錯誤：%', v_list;
  end if;
  if (a_25 ->> 'submittedAt')::timestamptz <= (a_25 ->> 'occurredAt')::timestamptz then
    raise exception 'FAIL: 補登的送出時間應晚於實際時間';
  end if;

  -- ===== 7. 直接寫表被拒絕 =====
  begin
    insert into public.activity_logs (user_id, unit_id, content, quantity, occurred_at)
    values (u1, (select id from public.units where code = 'min'), 'x', 1, now());
    raise exception 'FAIL: 一般帳號不應能直接寫入 activity_logs';
  exception when insufficient_privilege then
    null;
  end;

  -- ===== 8. 停用後不能再記錄，也不出現在每日進度 =====
  r := public.set_habit_active(h_check, false, rev_check);
  if (r ->> 'is_active')::boolean then raise exception 'FAIL: 習慣應已停用'; end if;
  begin
    perform public.record_activity(h_check, 1, (v_y - 1 + time '09:00') at time zone tz1, null, gen_random_uuid(), (r ->> 'revision')::int);
    raise exception 'FAIL: 停用的習慣不應能記錄';
  exception when sqlstate '22023' then
    null;
  end;
  if exists (select 1 from jsonb_array_elements(public.list_daily_progress(v_y)) p where p.value ->> 'habitId' = h_check::text) then
    raise exception 'FAIL: 停用的習慣不應出現在每日進度';
  end if;

  -- ===== 9. 換成 u2：看不到 u1 的活動與進度，也不能替 u1 記錄 =====
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u2::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', u2::text, true);
  if exists (select 1 from jsonb_array_elements(public.list_activities(null)) a where a.value ->> 'id' = a_35 ->> 'id') then
    raise exception 'FAIL: u2 不應看到 u1 的活動';
  end if;
  if exists (select 1 from jsonb_array_elements(public.list_daily_progress(v_y)) p where p.value ->> 'habitId' = h_read::text) then
    raise exception 'FAIL: u2 不應看到 u1 的進度';
  end if;
  select count(*) into v_n from public.activity_logs where id = (a_35 ->> 'id')::bigint;
  if v_n <> 0 then raise exception 'FAIL: RLS 應擋住 u2 直接讀 u1 的活動'; end if;
  select count(*) into v_n from public.habit_checkins where activity_id = (a_35 ->> 'id')::bigint;
  if v_n <> 0 then raise exception 'FAIL: RLS 應擋住 u2 直接讀 u1 的打卡'; end if;
  begin
    perform public.record_activity(h_read, 5, (v_y + time '12:00') at time zone tz1, null, gen_random_uuid(), rev_read);
    raise exception 'FAIL: u2 不應能替 u1 的習慣記錄';
  exception when sqlstate '42501' then
    null;
  end;

  -- ===== 10. 未登入（anon）不能呼叫 =====
  execute 'reset role';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('request.jwt.claim.sub', '', true);
  execute 'set local role anon';
  begin
    perform public.list_activities(null);
    raise exception 'FAIL: anon 不應能呼叫 list_activities';
  exception when insufficient_privilege then
    null;
  end;
  execute 'reset role';

  -- ===== 11. 資料庫層：活動單位必須等於習慣單位 =====
  begin
    insert into public.habit_checkins (habit_id, activity_id, habit_date)
    values (h_check, (a_25 ->> 'id')::bigint, v_y);
    raise exception 'FAIL: 單位不同的打卡應被觸發器拒絕';
  exception when sqlstate '23514' then
    null;
  end;
end
$test$;

select 'C 活動與打卡測試全部通過' as result;

rollback;
