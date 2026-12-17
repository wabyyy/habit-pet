-- A：排程連續紀錄與三種統計的唯讀回歸。
-- 可整份在 SQL Editor 執行；不建立帳號、不更改資料、不重跑 migration。
-- 擷取已部署 list_habit_stats 的統計 SELECT，只替換資料來源與日期。
-- 這份測試不代替 C/D 的 RPC 權限、交易與 RLS 測試。
begin read only;

do $test$
declare
  definition text := pg_get_functiondef('public.list_habit_stats()'::regprocedure);
  calculation text;
  fixtures text := $fixture$
    with fixture_units(id, code, name) as (
      values (1, 'count', '次'), (2, 'min', '分鐘'), (3, 'page', '頁')
    ), fixture_habits(id, user_id, goal_type, target_amount, unit_id, created_at, is_active) as (
      values
        (1, '11111111-1111-4111-8111-111111111111'::uuid, 'check', 1::numeric, 1, '2026-12-04T00:00:00+08'::timestamptz, true),
        (2, '11111111-1111-4111-8111-111111111111'::uuid, 'quantity', 30::numeric, 2, '2026-12-04T00:00:00+08'::timestamptz, true),
        (3, '22222222-2222-4222-8222-222222222222'::uuid, 'check', 1::numeric, 1, '2026-12-04T00:00:00+08'::timestamptz, true),
        (4, '11111111-1111-4111-8111-111111111111'::uuid, 'check', 1::numeric, 1, '2026-12-04T00:00:00+08'::timestamptz, false)
    ), fixture_habit_schedules(habit_id, weekday) as (
      select 1, d from unnest(array[1,3,5]) d
      union all select 2, d from generate_series(1,7) d
    ), fixture_events(id, habit_id, d, unit_id, quantity, goal_type, enabled) as (
      values
        (1, 1, '2026-12-04'::date, 1, 1::numeric, 'check', true),
        (2, 1, '2026-12-07'::date, 1, 1::numeric, 'check', $2),
        (3, 1, '2026-12-09'::date, 1, 1::numeric, 'check', $3),
        (4, 1, '2026-12-11'::date, 1, 1::numeric, 'check', true),
        (5, 1, '2026-12-14'::date, 1, 1::numeric, 'check', true),
        (6, 2, '2026-12-04'::date, 2, 29.99::numeric, 'quantity', true),
        (7, 2, '2026-12-04'::date, 2, 0.01::numeric, 'quantity', true),
        (8, 2, '2026-12-07'::date, 2, 29.99::numeric, 'quantity', true),
        (9, 2, '2026-12-07'::date, 2, 0.01::numeric, 'quantity', $4),
        (10, 2, '2026-12-04'::date, 3, 500::numeric, 'quantity', true),
        (11, 2, '2026-12-04'::date, 2, 500::numeric, 'check', true),
        (12, 3, '2026-12-04'::date, 1, 1::numeric, 'check', true),
        (13, 4, '2026-12-04'::date, 1, 1::numeric, 'check', true)
    ), fixture_activity_logs(id, unit_id, quantity) as (
      select id, unit_id, quantity from fixture_events where enabled and d <= $1
    ), fixture_habit_checkins(habit_id, activity_id, habit_date, goal_type) as (
      select habit_id, id, d, goal_type from fixture_events where enabled and d <= $1
    ),
  $fixture$;
  scenario record;
  result jsonb;
  check_stat jsonb;
  minute_stat jsonb;
begin
  calculation := split_part(split_part(definition, '  return (', 2), E'\n  );', 1);
  if calculation not like E'\n    with hb as (%' then
    raise exception 'list_habit_stats 結構已改變，請由 A/C 更新唯讀測試擷取方式。';
  end if;
  calculation := regexp_replace(calculation, '^\s*with ', '', 'i');
  calculation := replace(calculation, 'public.habit_schedules', 'fixture_habit_schedules');
  calculation := replace(calculation, 'public.habit_checkins', 'fixture_habit_checkins');
  calculation := replace(calculation, 'public.activity_logs', 'fixture_activity_logs');
  calculation := replace(calculation, 'public.habits', 'fixture_habits');
  calculation := replace(calculation, 'public.units', 'fixture_units');
  calculation := replace(calculation, 'v_actor', '''11111111-1111-4111-8111-111111111111''::uuid');
  calculation := replace(calculation, 'v_tz', '''Asia/Taipei''');
  calculation := replace(calculation, 'v_today', '$1::date');

  for scenario in
    select * from (values
      ('週末休息日保留週五紀錄', '2026-12-06'::date, false, false, false, 1, 1, 1),
      ('今天尚未完成不立即中斷', '2026-12-07'::date, false, false, false, 1, 1, 1),
      ('週一完成後跨休息日接續', '2026-12-07'::date, true, false, false, 2, 2, 2),
      ('週二休息日不加天不中斷', '2026-12-08'::date, true, false, false, 2, 2, 2),
      ('漏掉週三後於週四中斷', '2026-12-10'::date, true, false, false, 0, 2, 2),
      ('中斷後週五重新累積', '2026-12-11'::date, true, false, false, 1, 3, 2),
      ('週末後週一連續為兩天', '2026-12-14'::date, true, false, false, 2, 4, 2),
      ('補登週三接回五個排程日', '2026-12-14'::date, true, true, true, 5, 5, 5)
    ) x(label, today, monday_done, backfill, minute_backfill, streak, days, longest)
  loop
    execute fixtures || calculation into result
      using scenario.today, scenario.monday_done, scenario.backfill, scenario.minute_backfill;
    select h into check_stat from jsonb_array_elements(result->'habits') h where h->>'habitId' = '1';
    select h into minute_stat from jsonb_array_elements(result->'habits') h where h->>'habitId' = '2';
    if check_stat is null or minute_stat is null
       or (check_stat->>'currentStreak')::int <> scenario.streak
       or (check_stat->>'completedDays')::int <> scenario.days
       or (check_stat->>'totalQuantity')::numeric <> scenario.days
       or (check_stat->>'longestStreak')::int <> scenario.longest then
      raise exception 'FAIL %: %', scenario.label, result;
    end if;
    if jsonb_array_length(result->'habits') <> 2 then
      raise exception 'FAIL 其他帳號與停用習慣不應混入: %', result;
    end if;
    if (minute_stat->>'completedDays')::int <> (case when scenario.minute_backfill then 2 else 1 end)
       or (minute_stat->>'totalQuantity')::numeric <>
          (case when scenario.minute_backfill then 60 when scenario.today < '2026-12-07'::date then 30 else 59.99 end)
       or minute_stat->>'unitId' <> 'min' then
      raise exception 'FAIL 小數門檻、累積量與不同類型／單位隔離: %', minute_stat;
    end if;
    if (result->>'completedDays')::int <>
       scenario.days then
      raise exception 'FAIL 總達標日需依日期去重: %', result;
    end if;
  end loop;
end;
$test$;

select 'A 歷史／排程統計唯讀測試：8 個情境全部通過' as result;
rollback;
