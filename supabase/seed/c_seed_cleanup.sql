-- 清除 c_seed_demo.sql 產生的測試資料。
-- 只刪除 email 結尾為 @seed.habitpet.test 的測試帳號及其所有資料；不影響真實帳號與 pet_types。
-- 依外鍵順序刪除，整份在同一筆交易內執行。

begin;

create temp table _seed_users on commit drop as
select id from auth.users where email like '%@seed.habitpet.test';

delete from public.food_transactions where user_id in (select id from _seed_users);
delete from public.pet_interactions
where actor_id in (select id from _seed_users)
   or pet_id in (select id from public.pets where owner_id in (select id from _seed_users));
delete from public.pets where owner_id in (select id from _seed_users);
delete from public.habit_checkins
where habit_id in (select id from public.habits where user_id in (select id from _seed_users))
   or activity_id in (select id from public.activity_logs where user_id in (select id from _seed_users));
delete from public.activity_logs where user_id in (select id from _seed_users);
delete from public.habit_schedules
where habit_id in (select id from public.habits where user_id in (select id from _seed_users));
delete from public.habits where user_id in (select id from _seed_users);
delete from public.journals where user_id in (select id from _seed_users);
delete from public.friendships
where requester_id in (select id from _seed_users) or recipient_id in (select id from _seed_users);
delete from public.user_consents where user_id in (select id from _seed_users);
delete from public.profiles where id in (select id from _seed_users);
delete from auth.users where id in (select id from _seed_users);

commit;

select count(*) as remaining_seed_users from auth.users where email like '%@seed.habitpet.test';
