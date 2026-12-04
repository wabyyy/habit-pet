-- C 11/23–12/06：習慣停用、活動紀錄、打卡、依時區歸屬日期、兩種目標的每日達標。
-- 依賴：202611230001_a_habit_settings.sql（已套用）。不修改 A 的 save_habit_settings。
-- 對應前端契約：docs/a/WEEK3_INTEGRATION.md 的 ActivityApi（listDailyProgress、listActivities、recordActivity）。
-- 本次不發飼料獎勵；獎勵、領養、餵食在 12/07–12/13 的 migration 加入。

-- ---------------------------------------------------------------------------
-- 1. 習慣停用：記錄停用時間，讓之後的連續天數可以排除停用後的日期
-- ---------------------------------------------------------------------------
alter table public.habits add column deactivated_at timestamptz;
update public.habits set deactivated_at = updated_at where not is_active and deactivated_at is null;
alter table public.habits
  add constraint habits_deactivated_matches_active
  check ((is_active and deactivated_at is null) or (not is_active and deactivated_at is not null));

-- ---------------------------------------------------------------------------
-- 2. 活動紀錄：重送識別碼、內容長度、送出不早於發生、時間軸索引
-- ---------------------------------------------------------------------------
alter table public.activity_logs
  add column request_id uuid,
  add constraint activity_logs_content_length check (char_length(content) between 1 and 200),
  add constraint activity_logs_notes_length check (notes is null or char_length(notes) <= 300),
  add constraint activity_logs_submitted_after_occurred check (occurred_at <= submitted_at);

create unique index activity_logs_owner_request_unique
  on public.activity_logs (user_id, request_id) where request_id is not null;
create index activity_logs_user_occurred_idx on public.activity_logs (user_id, occurred_at desc);

-- ---------------------------------------------------------------------------
-- 3. 打卡：保存打卡當時的習慣名稱、圖示與目標型別，舊紀錄不因改名或改型別而變動
-- ---------------------------------------------------------------------------
alter table public.habit_checkins
  add column habit_name text,
  add column habit_icon text,
  add column goal_type text,
  add constraint habit_checkins_goal_type_valid check (goal_type is null or goal_type in ('check', 'quantity'));

create index habit_checkins_activity_idx on public.habit_checkins (activity_id);
-- 勾選型同一習慣、同一天只會有一筆打卡
create unique index habit_checkins_check_once_per_day
  on public.habit_checkins (habit_id, habit_date) where goal_type = 'check';

-- 活動與習慣必須屬於同一位使用者，且活動單位必須等於習慣的計量單位
create function public.habit_checkins_validate() returns trigger
language plpgsql set search_path = ''
as $$
declare
  v_habit_user uuid;
  v_habit_unit bigint;
  v_activity_user uuid;
  v_activity_unit bigint;
begin
  select user_id, unit_id into v_habit_user, v_habit_unit from public.habits where id = new.habit_id;
  select user_id, unit_id into v_activity_user, v_activity_unit from public.activity_logs where id = new.activity_id;
  if v_habit_user is distinct from v_activity_user then
    raise exception using errcode = '23514', message = '活動與習慣必須屬於同一位使用者。';
  end if;
  if v_habit_unit is distinct from v_activity_unit then
    raise exception using errcode = '23514', message = '活動的計量單位與習慣不同。';
  end if;
  return new;
end;
$$;
revoke all on function public.habit_checkins_validate() from public, anon, authenticated;

create trigger habit_checkins_validate
before insert or update of habit_id, activity_id on public.habit_checkins
for each row execute function public.habit_checkins_validate();

-- ---------------------------------------------------------------------------
-- 4. 權限：本人可讀；寫入只能透過下方 RPC
-- ---------------------------------------------------------------------------
revoke all on public.activity_logs, public.habit_checkins from anon;
revoke insert, update, delete, truncate, references, trigger
  on public.activity_logs, public.habit_checkins from authenticated;
grant select on public.activity_logs, public.habit_checkins to authenticated;

create policy activity_logs_select_owner on public.activity_logs
for select to authenticated using ((select auth.uid()) = user_id);

create policy habit_checkins_select_owner on public.habit_checkins
for select to authenticated
using (exists (select 1 from public.habits h where h.id = habit_id and h.user_id = (select auth.uid())));

-- ---------------------------------------------------------------------------
-- 5. 內部：把活動轉成前端 Activity 格式（camelCase）。不開放給前端直接呼叫。
-- ---------------------------------------------------------------------------
create function public.c_activity_json(p_user_id uuid, p_date date, p_activity_id bigint)
returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(x.obj order by x.occurred_at desc, x.submitted_at desc, x.id desc), '[]'::jsonb)
  from (
    -- 一筆活動若關聯多個習慣，只回傳一列，避免 JOIN 造成重複
    select distinct on (a.id)
      a.id, a.occurred_at, a.submitted_at,
      jsonb_build_object(
        'id', a.id::text,
        'habitId', ci.habit_id::text,
        'name', coalesce(ci.habit_name, a.content),
        'iconId', coalesce(ci.habit_icon, h.icon),
        'goalType', coalesce(ci.goal_type, h.goal_type),
        'quantity', a.quantity,
        'unitId', u.code,
        'unitLabel', u.name,
        'habitDate', to_char(ci.habit_date, 'YYYY-MM-DD'),
        'occurredAt', to_char(a.occurred_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'submittedAt', to_char(a.submitted_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'notes', coalesce(a.notes, '')
      ) as obj
    from public.activity_logs a
    join public.habit_checkins ci on ci.activity_id = a.id
    join public.habits h on h.id = ci.habit_id
    join public.units u on u.id = a.unit_id
    where a.user_id = p_user_id
      and (p_date is null or ci.habit_date = p_date)
      and (p_activity_id is null or a.id = p_activity_id)
    order by a.id, ci.habit_id
  ) x;
$$;
revoke all on function public.c_activity_json(uuid, date, bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. recordActivity：一筆活動、一個習慣，單一交易完成驗證、去重、寫入
--    錯誤：message 為可顯示的繁中說明，hint 為前端 HabitError code，detail 為欄位名稱
-- ---------------------------------------------------------------------------
create function public.record_activity(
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
  select coalesce(timezone, 'Asia/Taipei') into v_tz from public.profiles where id = v_actor;
  v_tz := coalesce(v_tz, 'Asia/Taipei');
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

  -- 勾選型：同一天已經打過卡就回傳原本那筆，不重複新增
  if v_habit.goal_type = 'check' then
    select ci.activity_id into v_existing from public.habit_checkins ci
    where ci.habit_id = v_habit.id and ci.habit_date = v_date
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
-- 7. listDailyProgress：該日所有啟用習慣的累積量與是否達標（含未排程、未記錄的習慣）
-- ---------------------------------------------------------------------------
create function public.list_daily_progress(p_date date)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = '請先登入。', hint = 'UNAUTHENTICATED';
  end if;
  if p_date is null then
    raise exception using errcode = '22023', message = '請選擇日期。', hint = 'INVALID_TIME';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'habitId', h.id::text,
             'value', coalesce(p.total, 0),
             'isCompleted', case when h.goal_type = 'check' then coalesce(p.n, 0) >= 1
                                 else coalesce(p.total, 0) >= h.target_amount end
           ) order by h.created_at, h.id), '[]'::jsonb)
    from public.habits h
    left join lateral (
      -- 只加總與目前目標型別、單位相符的有效打卡（分鐘不會被當成頁數）
      select sum(a.quantity) as total, count(*) as n
      from public.habit_checkins ci
      join public.activity_logs a on a.id = ci.activity_id
      where ci.habit_id = h.id and ci.habit_date = p_date
        and coalesce(ci.goal_type, h.goal_type) = h.goal_type
        and a.unit_id = h.unit_id
    ) p on true
    where h.user_id = v_actor and h.is_active
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. listActivities：活動時間軸，依實際活動時間新到舊；可依 habit_date 篩選
-- ---------------------------------------------------------------------------
create function public.list_activities(p_date date default null)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = '請先登入。', hint = 'UNAUTHENTICATED';
  end if;
  return public.c_activity_json(v_actor, p_date, null);
end;
$$;

-- ---------------------------------------------------------------------------
-- 9. 習慣停用／重新啟用（C 11/23–11/29 項目）；版本號沿用 A 的 revision
-- ---------------------------------------------------------------------------
create function public.set_habit_active(p_habit_id bigint, p_is_active boolean, p_expected_revision integer)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_habit public.habits%rowtype;
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = '請先登入。', hint = 'UNAUTHENTICATED';
  end if;
  if p_is_active is null then
    raise exception using errcode = '22023', message = '請指定要啟用或停用。';
  end if;
  select * into v_habit from public.habits where id = p_habit_id and user_id = v_actor for update;
  if not found then
    raise exception using errcode = '42501', message = '習慣不存在或沒有操作權限。', hint = 'NOT_FOUND';
  end if;
  if p_expected_revision is null or p_expected_revision <> v_habit.revision then
    raise exception using errcode = '40001', message = '習慣已被更新，請重新開啟後再編輯。', hint = 'CONFLICT';
  end if;
  if v_habit.is_active <> p_is_active then
    update public.habits
    set is_active = p_is_active,
        deactivated_at = case when p_is_active then null else now() end,
        revision = revision + 1,
        updated_at = now()
    where id = v_habit.id
    returning * into v_habit;
  end if;
  -- 與 save_habit_settings 相同的回傳格式，前端可共用 mapDatabaseHabit
  return to_jsonb(v_habit) || jsonb_build_object(
    'id', v_habit.id::text,
    'habit_schedules', (select jsonb_agg(jsonb_build_object('weekday', s.weekday) order by s.weekday)
                        from public.habit_schedules s where s.habit_id = v_habit.id),
    'units', (select jsonb_build_object('code', u.code, 'name', u.name) from public.units u where u.id = v_habit.unit_id)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 10. 執行權限：只有已登入使用者能呼叫 RPC
-- ---------------------------------------------------------------------------
revoke all on function public.record_activity(bigint, numeric, timestamptz, text, uuid, integer) from public, anon;
revoke all on function public.list_daily_progress(date) from public, anon;
revoke all on function public.list_activities(date) from public, anon;
revoke all on function public.set_habit_active(bigint, boolean, integer) from public, anon;
grant execute on function public.record_activity(bigint, numeric, timestamptz, text, uuid, integer) to authenticated;
grant execute on function public.list_daily_progress(date) to authenticated;
grant execute on function public.list_activities(date) to authenticated;
grant execute on function public.set_habit_active(bigint, boolean, integer) to authenticated;

comment on function public.record_activity(bigint, numeric, timestamptz, text, uuid, integer)
is 'C: owner-only atomic activity + check-in. Server derives auth.uid(), habit_date (profile timezone) and submitted_at; idempotent by request_id; check habits once per day; minute intervals must not overlap per habit. SECURITY DEFINER is intentional; anon execution revoked.';
comment on function public.list_daily_progress(date) is 'C: per active habit value/isCompleted for one habit_date of the signed-in user.';
comment on function public.list_activities(date) is 'C: signed-in user activity timeline (camelCase Activity objects), newest occurred_at first.';
comment on function public.set_habit_active(bigint, boolean, integer) is 'C: owner-only deactivate/reactivate with optimistic revision.';
