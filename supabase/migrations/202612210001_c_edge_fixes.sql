-- C 12/21–12/27：邊界測試找到的兩個問題的修正。
-- 依賴：202612030001、202612090001、202612140001（皆已套用）。
-- 1. 時區無效時不再讓整個功能失敗
--    profiles.timezone 沒有檢查，使用者可透過 API 存入任意字串（例如 'Mars/Base'）。
--    原本這會讓該使用者的 record_activity、list_habit_stats 失敗；更嚴重的是，所有好友呼叫
--    list_friend_pets、feed_pet 時也會一起失敗。現在一律經過 c_user_timezone()：空值或
--    無法辨識的時區改用 Asia/Taipei。（是否在 profiles 加入時區檢查，由 D 決定。）
-- 2. 習慣從「計量」改成「勾選」後，當天仍可打勾
--    原本 record_activity 只要看到當天有任何打卡（包括改型別前的計量紀錄）就直接回傳舊紀錄，
--    使用者看到「未達標」卻怎麼打勾都沒用。現在只看勾選型的打卡，與 list_daily_progress 一致。
-- 不變：回傳格式、錯誤碼、權限、其他規則。record_activity、list_habit_stats 的原有授權與說明保留。

-- ---------------------------------------------------------------------------
-- 0. 事前檢查
-- ---------------------------------------------------------------------------
do $pre$
begin
  if to_regprocedure('public.list_friend_pets()') is null then
    raise exception '請先套用 202612140001_c_friend_feeding.sql。';
  end if;
end
$pre$;

-- ---------------------------------------------------------------------------
-- 1. 使用者時區：空值或無法辨識時改用 Asia/Taipei；c_local_date 改用它
-- ---------------------------------------------------------------------------
create function public.c_user_timezone(p_user_id uuid) returns text
language plpgsql stable set search_path = ''
as $$
declare
  v_tz text;
begin
  select btrim(p.timezone) into v_tz from public.profiles p where p.id = p_user_id;
  if v_tz is null or v_tz = '' then
    return 'Asia/Taipei';
  end if;
  begin
    perform now() at time zone v_tz;
    return v_tz;
  exception when invalid_parameter_value then
    return 'Asia/Taipei';
  end;
end;
$$;
revoke all on function public.c_user_timezone(uuid) from public, anon, authenticated;

create or replace function public.c_local_date(p_user_id uuid, p_at timestamptz) returns date
language sql stable set search_path = ''
as $$ select (p_at at time zone public.c_user_timezone(p_user_id))::date $$;

-- ---------------------------------------------------------------------------
-- 2. record_activity：與原版相同，只改兩處（時區、勾選型當天是否已打卡）
-- ---------------------------------------------------------------------------
create or replace function public.record_activity(
  p_habit_id bigint,
  p_quantity numeric,
  p_occurred_at timestamptz,
  p_notes text,
  p_request_id uuid,
  p_expected_revision integer
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_now timestamptz := now();
  v_habit public.habits%rowtype;
  v_tz text;
  v_date date;
  v_quantity numeric;
  v_notes text;
  v_unit_code text;
  v_prior public.activity_logs%rowtype;
  v_prior_habit bigint;
  v_existing bigint;
  v_activity_id bigint;
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = '請先登入。', hint = 'UNAUTHENTICATED';
  end if;
  if p_request_id is null then
    raise exception using errcode = '22023', message = '缺少送出識別碼，請重新開啟表單。', hint = 'REQUEST_CONFLICT';
  end if;

  -- 鎖住這個習慣：同一習慣的寫入依序處理，重疊與同日檢查不會被並行請求繞過
  select * into v_habit from public.habits where id = p_habit_id and user_id = v_actor for update;
  if not found then
    raise exception using errcode = '42501', message = '找不到這個習慣，請重新讀取清單。',
      hint = 'NOT_FOUND', detail = 'habitId';
  end if;

  v_notes := nullif(btrim(coalesce(p_notes, '')), '');
  v_quantity := case when v_habit.goal_type = 'check' then 1 else p_quantity end;

  -- 先處理同一 requestId 的重試：內容相同回傳原活動，內容不同拒絕
  select * into v_prior from public.activity_logs where user_id = v_actor and request_id = p_request_id;
  if found then
    select habit_id into v_prior_habit from public.habit_checkins where activity_id = v_prior.id order by habit_id limit 1;
    if v_prior_habit is distinct from p_habit_id
       or v_prior.quantity is distinct from v_quantity
       or v_prior.occurred_at is distinct from p_occurred_at
       or coalesce(v_prior.notes, '') <> coalesce(v_notes, '') then
      raise exception using errcode = '22023', message = '這次送出內容已變更，請關閉後重新開啟表單。',
        hint = 'REQUEST_CONFLICT';
    end if;
    return public.c_activity_json(v_actor, null, v_prior.id) -> 0;
  end if;

  if p_expected_revision is null or p_expected_revision <> v_habit.revision then
    raise exception using errcode = '40001', message = '這個習慣的設定已改變，請關閉表單並重新整理後再記錄。',
      hint = 'CONFLICT';
  end if;
  if not v_habit.is_active then
    raise exception using errcode = '22023', message = '這個習慣已停用，無法記錄活動。',
      hint = 'NOT_FOUND', detail = 'habitId';
  end if;

  if p_occurred_at is null or p_occurred_at = 'infinity'::timestamptz or p_occurred_at = '-infinity'::timestamptz then
    raise exception using errcode = '22023', message = '請選擇有效的實際活動時間。',
      hint = 'INVALID_TIME', detail = 'occurredAt';
  end if;
  if p_occurred_at > v_now then
    raise exception using errcode = '22023', message = '活動還沒發生，完成後再記下來吧。',
      hint = 'FUTURE_ACTIVITY', detail = 'occurredAt';
  end if;

  -- 歸屬日 = 使用者目前時區下的實際活動日期；之後改時區也沿用寫入時的 habit_date
  v_tz := public.c_user_timezone(v_actor);   -- 12/21：時區無效時改用 Asia/Taipei
  v_date := (p_occurred_at at time zone v_tz)::date;

  if v_date < (v_habit.created_at at time zone v_tz)::date
     or not exists (select 1 from public.habit_schedules s
                    where s.habit_id = v_habit.id and s.weekday = extract(isodow from v_date)) then
    raise exception using errcode = '22023', message = '這天沒有安排這個習慣，請選擇排程內的日期。',
      hint = 'NOT_SCHEDULED', detail = 'occurredAt';
  end if;

  if v_quantity is null or v_quantity = 'NaN'::numeric or v_quantity <= 0 or v_quantity > 100000
     or round(v_quantity, 2) <> v_quantity then
    raise exception using errcode = '22023', message = '請填寫大於 0、最多兩位小數的活動量（上限 100,000）。',
      hint = 'INVALID_QUANTITY', detail = 'quantity';
  end if;
  if v_notes is not null and char_length(v_notes) > 300 then
    raise exception using errcode = '22023', message = '小記最多 300 個字。', hint = 'INVALID_NOTES', detail = 'notes';
  end if;

  -- 勾選型：同一天已經打過「勾選」卡就回傳原本那筆，不重複新增
  -- 12/21：只看勾選型的打卡。習慣從計量改成勾選後，當天舊的計量紀錄不再擋住打勾（與 list_daily_progress 一致）
  if v_habit.goal_type = 'check' then
    select ci.activity_id into v_existing from public.habit_checkins ci
    where ci.habit_id = v_habit.id and ci.habit_date = v_date
      and coalesce(ci.goal_type, v_habit.goal_type) = 'check'
    order by ci.activity_id limit 1;
    if found then
      return public.c_activity_json(v_actor, null, v_existing) -> 0;
    end if;
  end if;

  -- 分鐘型：同一習慣的時段 [完成時刻 − 分鐘數, 完成時刻) 不可重疊，首尾相接允許；跨日也檢查
  select code into v_unit_code from public.units where id = v_habit.unit_id;
  if v_habit.goal_type = 'quantity' and v_unit_code = 'min' then
    if exists (
      select 1
      from public.habit_checkins ci
      join public.activity_logs a on a.id = ci.activity_id
      where ci.habit_id = v_habit.id
        and coalesce(ci.goal_type, 'quantity') = 'quantity'
        and a.unit_id = v_habit.unit_id
        and p_occurred_at - make_interval(secs => v_quantity * 60) < a.occurred_at
        and p_occurred_at > a.occurred_at - make_interval(secs => a.quantity * 60)
    ) then
      raise exception using errcode = '22023',
        message = '這段時間與同一習慣的既有紀錄重疊。請確認分鐘數及實際完成時間。',
        hint = 'ACTIVITY_OVERLAP', detail = 'occurredAt';
    end if;
  end if;

  insert into public.activity_logs (user_id, unit_id, content, quantity, occurred_at, submitted_at, notes, request_id)
  values (v_actor, v_habit.unit_id, v_habit.name, v_quantity, p_occurred_at, v_now, v_notes, p_request_id)
  returning id into v_activity_id;

  insert into public.habit_checkins (habit_id, activity_id, habit_date, habit_name, habit_icon, goal_type)
  values (v_habit.id, v_activity_id, v_date, v_habit.name, v_habit.icon, v_habit.goal_type);

  return public.c_activity_json(v_actor, null, v_activity_id) -> 0;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. list_habit_stats：與原版相同，只改用 c_user_timezone
-- ---------------------------------------------------------------------------
create or replace function public.list_habit_stats()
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
  v_tz := public.c_user_timezone(v_actor);   -- 12/21：時區無效時改用 Asia/Taipei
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
-- 4. 說明
-- ---------------------------------------------------------------------------
comment on function public.c_user_timezone(uuid)
is 'C internal: profiles.timezone when it is a recognised time zone, otherwise Asia/Taipei.';
