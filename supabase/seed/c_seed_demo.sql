-- C 測試資料：習慣、排程、活動、打卡、飼料交易、寵物與餵食，合計約一萬筆。
--
-- 前提：已套用 supabase/migrations/202612030001_c_activity_checkins.sql。
-- 執行方式：整份貼到 Supabase SQL Editor 後按 Run。整份在同一筆交易內執行，任何一步失敗都會全部回滾。
-- 範圍：只新增 email 結尾為 @seed.habitpet.test 的測試帳號及其資料；不修改既有帳號與資料。
--       pet_types 若是空的，會補上 4 種寵物種類（共用參考資料，清除腳本不會刪除）。
-- 清除：執行 c_seed_cleanup.sql。重跑前必須先清除，否則本腳本會拒絕執行。
-- 登入：測試帳號沒有密碼，無法登入，只供查詢、報表與效能測試使用。
--
-- 產生規則（對應需求規格第 2–4 節）：
--   * 活動的計量單位與習慣相同；打勾型以 count 單位、數量 1 記錄。
--   * 打卡的 habit_date 為使用者時區下活動發生的當地日期。
--   * 與 record_activity 相同：只在排程日、習慣建立後打卡；分鐘型同一習慣的時段不重疊。
--   * 頁數／次數型的活動偶爾同時打卡到同單位的另一個習慣（同一習慣最多一次），用來測試累積量不重複加總。
--   * 排程日當日累計首次達到目標時發放一次飼料獎勵（獎勵規則待 12/07 週確認，數值可在參數調整）。
--   * 餵食只由主人進行，在獎勵之後的當晚發生；扣款前檢查餘額，餘額永遠不會小於 0。
--   * pets.experience 為該寵物所有 experience_delta 的總和。
--   * food_transactions 若已新增 habit_id / habit_date 欄位，獎勵會一併填入來源習慣日。

begin;

do $seed$
declare
  -- 可調整的參數 -------------------------------------------------------------
  c_users      constant int := 20;   -- 測試使用者數
  c_days       constant int := 60;   -- 往回產生幾天（到昨天為止）
  c_reward     constant int := 10;   -- 排程日首次達標的飼料獎勵
  c_feed_cost  constant int := 20;   -- 每次餵食扣除的飼料
  c_feed_xp    constant int := 15;   -- 每次餵食增加的經驗
  -- -------------------------------------------------------------------------
  v_missing   text;
  v_has_link  boolean;
  v_uid       uuid;
  v_tz        text;
  v_nick      text;
  v_today     date;
  v_day0      date;
  v_dil       numeric;
  v_hid       bigint;
  v_pid       bigint;
  v_aid       bigint;
  v_iid       bigint;
  v_start     date;
  v_target    numeric;
  v_days      smallint[];
  v_wd        int;
  v_p         numeric;
  v_sched     boolean;
  v_frac      numeric;
  v_total     numeric;
  v_left      numeric;
  v_q         numeric;
  v_n         int;
  v_lo        int;
  v_occ       timestamptz;
  v_sub       timestamptz;
  v_cap       timestamptz;
  v_note      text;
  v_credit    bigint[];
  v_other     bigint;
  v_cum       numeric;
  v_rew       boolean;
  v_balance   int;
  v_pet       bigint;
  v_feed_at   timestamptz;
  v_d         date;
  i           int;
  k           int;
  r           record;
  h           record;
  c           record;
  v_nicks     text[] := array['小安','阿哲','小晴','Mia','阿凱','小芸','Leo','佳佳','阿德','小魚',
                              'Nina','阿豪','小葵','Ken','柚子','阿寶','小雨','Ivy','阿翔','布丁'];
  v_pet_names text[] := array['麻糬','豆花','湯圓','可可','奶茶','布丁','芝麻','小米','饅頭','黑糖','雪球','栗子'];
  v_notes     text[] := array['今天狀態不錯','有點累但完成了','跟朋友一起','下雨改在室內','比昨天多一點','差點忘記'];
begin
  perform setseed(0.20261126);

  -- 事前檢查 ---------------------------------------------------------------
  if exists (select 1 from auth.users where email like '%@seed.habitpet.test') then
    raise exception '資料庫中已有測試帳號，請先執行 c_seed_cleanup.sql 再重跑。';
  end if;

  select string_agg(t.name, ', ') into v_missing
  from (values ('habits'),('activity_logs'),('pets'),('pet_types'),('pet_interactions'),('food_transactions')) t(name)
  where not exists (
    select 1 from information_schema.columns col
    where col.table_schema = 'public' and col.table_name = t.name and col.column_name = 'id'
      and (col.is_identity = 'YES' or col.column_default is not null));
  if v_missing is not null then
    raise exception '下列資料表的 id 沒有自動編號，無法產生資料：%', v_missing;
  end if;

  select string_agg(u.code, ', ') into v_missing
  from (values ('min'),('page'),('count')) u(code)
  where not exists (select 1 from public.units x where x.code = u.code);
  if v_missing is not null then
    raise exception 'units 缺少計量單位：%', v_missing;
  end if;

  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'habit_checkins' and column_name = 'goal_type') then
    raise exception '請先套用 supabase/migrations/202612030001_c_activity_checkins.sql 再產生測試資料。';
  end if;

  v_has_link := (select count(*) = 2 from information_schema.columns
                 where table_schema = 'public' and table_name = 'food_transactions'
                   and column_name in ('habit_id', 'habit_date'));

  -- 參考資料 ---------------------------------------------------------------
  if not exists (select 1 from public.pet_types) then
    insert into public.pet_types (name, image_path, description) values
      ('小貓', 'pets/cat.png',     '喜歡曬太陽、睡午覺的貓咪'),
      ('小狗', 'pets/dog.png',     '每天都想出門散步的小狗'),
      ('兔子', 'pets/rabbit.png',  '安靜吃草的垂耳兔'),
      ('倉鼠', 'pets/hamster.png', '把食物藏在臉頰裡的倉鼠');
  end if;

  -- 習慣範本：名稱、圖示、時段、達標方式、單位、目標量範圍、活動內容
  create temp table _tpl (name text, icon text, slot text, goal text, unit_code text,
                          tmin numeric, tmax numeric, content text) on commit drop;
  insert into _tpl values
    ('起床喝一杯溫水', 'cup',        'morning', 'check',    'count', 1,  1,  '喝了一杯溫水'),
    ('早晨伸展',       'leaf',       'morning', 'quantity', 'min',   10, 20, '伸展'),
    ('晨跑',           'dumbbell',   'morning', 'quantity', 'min',   20, 40, '慢跑'),
    ('幫植物澆水',     'plant',      'morning', 'check',    'count', 1,  1,  '幫植物澆水'),
    ('午休散步',       'sun',        'noon',    'quantity', 'min',   15, 30, '散步'),
    ('通勤聽 Podcast', 'headphones', 'noon',    'quantity', 'min',   20, 40, '聽 Podcast'),
    ('背英文單字',     'book',       'noon',    'quantity', 'count', 20, 50, '背單字'),
    ('多喝水',         'cup',        'noon',    'quantity', 'count', 6,  8,  '喝水'),
    ('睡前閱讀',       'book',       'evening', 'quantity', 'page',  10, 30, '閱讀'),
    ('寫三行日記',     'pen',        'evening', 'check',    'count', 1,  1,  '寫日記'),
    ('重量訓練',       'dumbbell',   'evening', 'quantity', 'count', 3,  5,  '重訓組數'),
    ('十二點前睡覺',   'moon',       'evening', 'check',    'count', 1,  1,  '準時上床');

  -- 每週排程樣式與權重
  create temp table _pat (days smallint[], w numeric) on commit drop;
  insert into _pat values
    ('{1,2,3,4,5,6,7}', 5), ('{1,2,3,4,5}', 3), ('{1,3,5}', 2),
    ('{2,4,6}', 1), ('{6,7}', 1), ('{1,2,4,5,7}', 1);

  create temp table _h (habit_id bigint primary key, user_id uuid, unit_id bigint, unit_code text, goal text,
                        target numeric, slot text, days smallint[], start_d date, content text,
                        hname text, hicon text) on commit drop;
  create temp table _p (pet_id bigint primary key, owner uuid, adopted_at timestamptz) on commit drop;
  create temp table _hd (habit_id bigint, hd_date date, total numeric not null default 0,
                         rewarded boolean not null default false, primary key (habit_id, hd_date)) on commit drop;

  -- 逐一產生使用者 ---------------------------------------------------------
  for i in 1..c_users loop
    v_uid  := gen_random_uuid();
    v_tz   := case when i % 10 = 3 then 'Asia/Tokyo'
                   when i % 10 = 7 then 'America/Los_Angeles'
                   when i = 12     then 'Europe/London'
                   else 'Asia/Taipei' end;
    v_nick := v_nicks[1 + (i - 1) % array_length(v_nicks, 1)];
    v_today := (now() at time zone v_tz)::date;
    v_day0  := v_today - c_days;
    v_dil   := 0.35 + random() * 0.6;        -- 每個人的自律程度不同
    v_balance := 0;

    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated',
            format('seed_user_%s@seed.habitpet.test', lpad(i::text, 2, '0')), '',
            ((v_day0 - 1) + time '20:00') at time zone v_tz,
            '{"provider":"email","providers":["email"]}',
            jsonb_build_object('nickname', v_nick, 'timezone', v_tz),
            ((v_day0 - 1) + time '20:00') at time zone v_tz,
            ((v_day0 - 1) + time '20:00') at time zone v_tz,
            '', '', '', '');

    -- handle_new_user 若已自動建立 profile，只更新暱稱與時區，保留它產生的好友碼
    insert into public.profiles (id, nickname, friend_code, timezone)
    values (v_uid, v_nick, 'SEED' || lpad(i::text, 4, '0'), v_tz)
    on conflict (id) do update set nickname = excluded.nickname, timezone = excluded.timezone;

    -- 習慣與排程：每人 3–5 個
    for r in select * from _tpl order by random() limit 3 + floor(random() * 3)::int loop
      v_start  := v_day0 + case when random() < 0.6 then 0 else floor(random() * 15)::int end;
      v_target := case when r.goal = 'check' then 1
                       else round(r.tmin + random() * (r.tmax - r.tmin)) end;
      if r.unit_code = 'min' then
        v_target := greatest(5, round(v_target / 5) * 5);
      end if;
      select p.days into v_days from _pat p order by -ln(1 - random()) / p.w limit 1;

      insert into public.habits (user_id, unit_id, name, icon, target_amount, time_slot, goal_type,
                                 created_at, updated_at)
      values (v_uid, (select id from public.units where code = r.unit_code), r.name, r.icon, v_target,
              r.slot, r.goal,
              ((v_start - 1) + time '21:00') at time zone v_tz,
              ((v_start - 1) + time '21:00') at time zone v_tz)
      returning id into v_hid;

      insert into public.habit_schedules (habit_id, weekday) select v_hid, unnest(v_days);
      insert into _h values (v_hid, v_uid, (select id from public.units where code = r.unit_code), r.unit_code,
                             r.goal, v_target, r.slot, v_days, v_start, r.content, r.name, r.icon);
    end loop;

    -- 寵物：多數人在第一天領養一隻，少數人晚幾天領養或養兩隻
    for k in 1..(case when random() < 0.1 then 2 else 1 end) loop
      insert into public.pets (owner_id, pet_type_id, name, experience, adopted_at)
      values (v_uid,
              (select id from public.pet_types order by random() limit 1),
              v_pet_names[1 + floor(random() * array_length(v_pet_names, 1))::int],
              0,
              ((v_day0 + case when random() < 0.8 then 0 else 3 + floor(random() * 8)::int end)
                 + time '09:00' + random() * interval '11 hours') at time zone v_tz)
      returning id, adopted_at into v_pid, v_feed_at;
      insert into _p values (v_pid, v_uid, v_feed_at);
    end loop;

    -- 逐日產生活動、打卡、獎勵與餵食 -----------------------------------------
    for v_d in select v_day0 + g from generate_series(0, c_days - 1) g loop
      v_wd := extract(isodow from v_d)::int;
      v_p  := v_dil * case when v_wd >= 6 then 0.85 else 1 end;

      for h in select * from _h
               where user_id = v_uid and start_d <= v_d
               order by case slot when 'morning' then 1 when 'noon' then 2 else 3 end, habit_id loop
        -- 與 record_activity 相同：只能記錄在排程日
        if not (v_wd = any (h.days)) then continue; end if;
        if random() < v_p then
          v_frac := 1.0 + random() * 0.4;            -- 達標
        elsif random() < 0.35 then
          v_frac := 0.2 + random() * 0.6;            -- 做了一部分
        else
          continue;                                   -- 沒做
        end if;

        if h.goal = 'check' then
          if v_frac < 1 then continue; end if;
          v_total := 1;
          v_n := 1;
        else
          v_total := greatest(1, round(h.target * v_frac));
          v_n := case when v_total >= 3 and random() < 0.35 then 2 + (random() < 0.3)::int else 1 end;
        end if;

        v_lo := case h.slot when 'morning' then 390 when 'noon' then 690 else 1110 end;  -- 06:30 / 11:30 / 18:30
        v_cap := (v_d + time '22:30') at time zone v_tz;
        v_left := v_total;

        for k in 1..v_n loop
          if k = v_n then
            v_q := v_left;
          else
            v_q := greatest(1, floor(v_left / (v_n - k + 1) * (0.6 + random() * 0.8)));
            v_q := least(v_q, v_left - (v_n - k));
          end if;
          v_left := v_left - v_q;

          -- 依序排開：開始 = 上一筆結束 + 0–30 分鐘；分鐘型的完成時刻 = 開始 + 分鐘數，同一習慣不重疊
          v_lo := v_lo + floor(random() * 30)::int + case when h.unit_code = 'min' then v_q::int else 10 end;
          v_occ := (v_d + make_interval(mins => v_lo)) at time zone v_tz;
          if random() < 0.85 then
            v_sub := v_occ + (1 + random() * 19) * interval '1 minute';
            v_note := case when random() < 0.12 then v_notes[1 + floor(random() * array_length(v_notes, 1))::int] end;
          else
            v_sub := v_occ + (v_cap - v_occ) * (0.3 + random() * 0.7);   -- 晚一點補登
            v_note := '晚上補登';
          end if;

          insert into public.activity_logs (user_id, unit_id, content, quantity, occurred_at, submitted_at, notes)
          values (v_uid, h.unit_id, h.content, v_q, v_occ, v_sub, v_note)
          returning id into v_aid;

          -- 偶爾讓同一筆活動也算進同單位的另一個數量型習慣
          v_credit := array[h.habit_id];
          if h.goal = 'quantity' and h.unit_code <> 'min' and random() < 0.08 then
            select o.habit_id into v_other from _h o
            where o.user_id = v_uid and o.habit_id <> h.habit_id and o.unit_id = h.unit_id
              and o.goal = 'quantity' and o.start_d <= v_d and v_wd = any (o.days)
            order by random() limit 1;
            if found then v_credit := v_credit || v_other; end if;
          end if;

          for c in select * from _h where habit_id = any (v_credit) loop
            insert into public.habit_checkins (habit_id, activity_id, habit_date, habit_name, habit_icon, goal_type)
            values (c.habit_id, v_aid, v_d, c.hname, c.hicon, c.goal);

            insert into _hd (habit_id, hd_date, total) values (c.habit_id, v_d, v_q)
            on conflict (habit_id, hd_date) do update set total = _hd.total + excluded.total
            returning total, rewarded into v_cum, v_rew;

            if (v_wd = any (c.days)) and not v_rew and v_cum >= c.target then
              if v_has_link then
                execute 'insert into public.food_transactions (user_id, amount_delta, reason, created_at, habit_id, habit_date)
                         values ($1, $2, $3, $4, $5, $6)'
                  using v_uid, c_reward, 'habit_reward', v_sub, c.habit_id, v_d;
              else
                insert into public.food_transactions (user_id, amount_delta, reason, created_at)
                values (v_uid, c_reward, 'habit_reward', v_sub);
              end if;
              update _hd set rewarded = true where habit_id = c.habit_id and hd_date = v_d;
              v_balance := v_balance + c_reward;
            end if;
          end loop;
        end loop;
      end loop;

      -- 當晚 22:45–23:45 餵食一次（餘額足夠且有已領養的寵物時）
      if v_balance >= c_feed_cost and random() < 0.7 then
        v_feed_at := (v_d + time '22:45' + random() * interval '60 minutes') at time zone v_tz;
        select pet_id into v_pet from _p
        where owner = v_uid and adopted_at < v_feed_at
        order by random() limit 1;
        if found then
          insert into public.pet_interactions (actor_id, pet_id, occurred_at, experience_delta)
          values (v_uid, v_pet, v_feed_at, c_feed_xp)
          returning id into v_iid;
          insert into public.food_transactions (user_id, pet_interaction_id, amount_delta, reason, created_at)
          values (v_uid, v_iid, -c_feed_cost, 'feed', v_feed_at);
          v_balance := v_balance - c_feed_cost;
        end if;
      end if;
    end loop;
  end loop;

  -- 寵物經驗值 = 該寵物所有互動經驗增量的總和
  update public.pets p
  set experience = coalesce((select sum(pi.experience_delta) from public.pet_interactions pi where pi.pet_id = p.id), 0)
  where p.id in (select pet_id from _p);
end
$seed$;

commit;

-- 執行結果：各資料表新增的測試資料筆數
with su as (select id from auth.users where email like '%@seed.habitpet.test')
select '1 profiles' as table_name, count(*) as seed_rows from public.profiles where id in (select id from su)
union all select '2 habits', count(*) from public.habits where user_id in (select id from su)
union all select '3 habit_schedules', count(*) from public.habit_schedules s join public.habits h on h.id = s.habit_id where h.user_id in (select id from su)
union all select '4 activity_logs', count(*) from public.activity_logs where user_id in (select id from su)
union all select '5 habit_checkins', count(*) from public.habit_checkins ci join public.habits h on h.id = ci.habit_id where h.user_id in (select id from su)
union all select '6 pets', count(*) from public.pets where owner_id in (select id from su)
union all select '7 pet_interactions', count(*) from public.pet_interactions where actor_id in (select id from su)
union all select '8 food_transactions', count(*) from public.food_transactions where user_id in (select id from su)
union all select '9 TOTAL', (
    (select count(*) from public.profiles where id in (select id from su))
  + (select count(*) from public.habits where user_id in (select id from su))
  + (select count(*) from public.habit_schedules s join public.habits h on h.id = s.habit_id where h.user_id in (select id from su))
  + (select count(*) from public.activity_logs where user_id in (select id from su))
  + (select count(*) from public.habit_checkins ci join public.habits h on h.id = ci.habit_id where h.user_id in (select id from su))
  + (select count(*) from public.pets where owner_id in (select id from su))
  + (select count(*) from public.pet_interactions where actor_id in (select id from su))
  + (select count(*) from public.food_transactions where user_id in (select id from su)))
order by table_name;
