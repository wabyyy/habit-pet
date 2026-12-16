-- 唯讀檢查：執行 c_seed_demo.sql 後，確認測試資料符合需求規格。每一列的 violations 都應為 0（共 17 項）。
-- 12/28：執行 c_seed_friends.sql 後，最後三項檢查好友餵食；沒有好友資料時這三項自然為 0。
with su as (select id from auth.users where email like '%@seed.habitpet.test'),
tz as (select id, timezone from public.profiles where id in (select id from su)),
reward_days as (
  -- 依獎勵時間找回當日（餵食以外的交易），用來比對達標習慣日數
  select user_id, count(*) as n from public.food_transactions
  where reason = 'habit_reward' and user_id in (select id from su) group by user_id
),
completed as (
  -- 排程日且當日打卡總量達到目標的習慣日
  select h.user_id, count(*) as n
  from (
    select ci.habit_id, ci.habit_date, sum(a.quantity) as total
    from public.habit_checkins ci join public.activity_logs a on a.id = ci.activity_id
    group by ci.habit_id, ci.habit_date
  ) x
  join public.habits h on h.id = x.habit_id
  join public.habit_schedules s on s.habit_id = h.id and s.weekday = extract(isodow from x.habit_date)
  where h.user_id in (select id from su) and x.total >= h.target_amount
  group by h.user_id
),
running as (
  select user_id, sum(amount_delta) over (partition by user_id order by created_at, id) as bal
  from public.food_transactions where user_id in (select id from su)
)
select '活動與習慣屬於不同使用者' as rule, count(*) as violations
from public.habit_checkins ci
join public.habits h on h.id = ci.habit_id
join public.activity_logs a on a.id = ci.activity_id
where h.user_id in (select id from su) and a.user_id <> h.user_id
union all
select '活動單位與習慣單位不同', count(*)
from public.habit_checkins ci
join public.habits h on h.id = ci.habit_id
join public.activity_logs a on a.id = ci.activity_id
where h.user_id in (select id from su) and a.unit_id <> h.unit_id
union all
select '打卡日不是當地發生日', count(*)
from public.habit_checkins ci
join public.activity_logs a on a.id = ci.activity_id
join tz on tz.id = a.user_id
where ci.habit_date <> (a.occurred_at at time zone tz.timezone)::date
union all
select '排程外或習慣建立前打卡', count(*)
from public.habit_checkins ci
join public.habits h on h.id = ci.habit_id
join tz on tz.id = h.user_id
where not exists (select 1 from public.habit_schedules s where s.habit_id = h.id and s.weekday = extract(isodow from ci.habit_date))
   or ci.habit_date < (h.created_at at time zone tz.timezone)::date
union all
select '分鐘型同一習慣時段重疊', count(*)
from public.habit_checkins c1
join public.activity_logs a1 on a1.id = c1.activity_id
join public.units u on u.id = a1.unit_id and u.code = 'min'
join public.habit_checkins c2 on c2.habit_id = c1.habit_id and c2.activity_id > c1.activity_id
join public.activity_logs a2 on a2.id = c2.activity_id
where a1.user_id in (select id from su)
  and a1.occurred_at - make_interval(secs => a1.quantity * 60) < a2.occurred_at
  and a1.occurred_at > a2.occurred_at - make_interval(secs => a2.quantity * 60)
union all
select '送出時間早於發生時間', count(*)
from public.activity_logs where user_id in (select id from su) and submitted_at < occurred_at
union all
select '獎勵筆數與排程日達標數不符（人）', count(*)
from completed c full join reward_days r using (user_id)
where coalesce(c.n, 0) <> coalesce(r.n, 0)
union all
select '飼料餘額曾小於 0', count(*) from running where bal < 0
union all
select '好友餵食日期與餵食者身分不一致', count(*)   -- 主人自己餵沒有日期；好友來餵一定有（12/14 起）
from public.pet_interactions pi join public.pets p on p.id = pi.pet_id
where p.owner_id in (select id from su) and (pi.actor_id <> p.owner_id) <> (pi.friend_feed_date is not null)
union all
select '餵食早於領養', count(*)
from public.pet_interactions pi join public.pets p on p.id = pi.pet_id
where p.owner_id in (select id from su) and pi.occurred_at < p.adopted_at
union all
select '餵食沒有恰好一筆扣款', count(*)
from public.pet_interactions pi
where pi.actor_id in (select id from su)
  and (select count(*) from public.food_transactions f where f.pet_interaction_id = pi.id and f.amount_delta < 0) <> 1
union all
select '寵物經驗值與互動總和不符', count(*)
from public.pets p
where p.owner_id in (select id from su)
  and p.experience <> coalesce((select sum(experience_delta) from public.pet_interactions where pet_id = p.id), 0)
union all
select '獎勵沒有來源習慣日或不屬於習慣主人', count(*)
from public.food_transactions f
left join public.habits h on h.id = f.habit_id
where f.user_id in (select id from su) and f.reason = 'habit_reward'
  and (f.habit_id is null or f.habit_date is null or h.user_id is distinct from f.user_id)
union all
select '獎勵的習慣日沒有達標', count(*)
from public.food_transactions f
join public.habits h on h.id = f.habit_id
where f.user_id in (select id from su) and f.reason = 'habit_reward'
  and coalesce((select sum(a.quantity) from public.habit_checkins ci
                join public.activity_logs a on a.id = ci.activity_id
                where ci.habit_id = f.habit_id and ci.habit_date = f.habit_date), 0) < h.target_amount
union all
select '好友餵食時不是已接受的好友', count(*)
from public.pet_interactions pi join public.pets p on p.id = pi.pet_id
where p.owner_id in (select id from su) and pi.actor_id <> p.owner_id
  and not exists (select 1 from public.friendships f
                  where f.status = 'accepted'
                    and least(f.requester_id, f.recipient_id) = least(pi.actor_id, p.owner_id)
                    and greatest(f.requester_id, f.recipient_id) = greatest(pi.actor_id, p.owner_id)
                    and f.responded_at <= pi.occurred_at)
union all
select '好友餵食日期不是寵物主人當地的日期', count(*)
from public.pet_interactions pi
join public.pets p on p.id = pi.pet_id
join tz on tz.id = p.owner_id
where pi.friend_feed_date is not null and pi.friend_feed_date <> (pi.occurred_at at time zone tz.timezone)::date
union all
select '好友同一天餵同一隻超過一次', count(*)
from (select pi.actor_id, pi.pet_id, pi.friend_feed_date
      from public.pet_interactions pi join public.pets p on p.id = pi.pet_id
      where p.owner_id in (select id from su) and pi.friend_feed_date is not null
      group by 1, 2, 3 having count(*) > 1) x;
