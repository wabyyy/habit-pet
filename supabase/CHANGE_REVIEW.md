# 已套用：A 習慣設定 Supabase 變更

狀態：2026-11-23 經使用者明確同意後，已套用至正式資料庫，並完成下列交易回滾驗證。這份 migration 已執行，請勿再次貼入 SQL Editor 執行。

專案：habit-pet（hpfyjnxjkjjpkcwcdyrq）。沿用現有資料表；D 新增 user_consents 後共 13 張表。A migration 不新增業務資料表，也不修改 user_consents。

## 具體改動

1. habits 新增 goal_type、revision、created_at、updated_at、request_id 五個欄位、目標類型與版本檢查條件，以及使用者／請求識別碼唯一索引。
2. habits、habit_schedules、units 加入已登入使用者的讀取政策：習慣與排程限本人，單位為共用字典。
3. 移除 anon 對這三張表的直接權限；移除 authenticated 對習慣／排程的直接寫入權限。透過下一項函式一次寫入習慣與排程。
4. 新增 save_habit_settings 寫入函式，SECURITY DEFINER、固定空 search_path、伺服器以 auth.uid() 判斷本人；檢查名稱、時段、圖示、目標與星期。只有 authenticated 可執行，public／anon 無執行權。
5. 建立請求可重送而不重複新增；修改時驗證 revision，避免舊分頁覆蓋新資料。

不刪除資料表或既有業務資料，不改好友、日記、寵物或登入資料。檢查時 habits 與 habit_schedules 均為 0 筆。

## 需要確認的原因

這會改變 C 後端未來寫入習慣的入口，需使用 save_habit_settings，而非直接從前端分別寫兩張表。SECURITY DEFINER 以函式擁有者權限執行，因此特別依賴函式中的身分、所有權、輸入驗證與最小執行權限。需和 C 共用這份 migration 及規格。

完整 SQL：migrations/202611230001_a_habit_settings.sql。

已以交易回滾方式驗證本人新增／修改、排程去重與整筆更新、勾選型目標正規化、重送去重、版本衝突、無效目標拒絕、直接寫表拒絕、跨帳號讀寫拒絕與未登入拒絕。測試後 habits 與 habit_schedules 仍為 0 筆，未留下使用者習慣。

這不代表 A／B 畫面已合併：公開 A 前端仍使用本機 service，待共用登入 client 串接後再驗收完整流程。

---

# 已套用：C 活動紀錄與打卡 Supabase 變更

狀態：2026-12-03 由 C 在 SQL Editor 以單一交易套用。這份 migration 已執行，請勿再次貼入。

完整 SQL：migrations/202612030001_c_activity_checkins.sql。規格與範例：docs/c/API.md。

## 具體改動

1. habits 新增 deactivated_at（與 is_active 一致的檢查條件）。
2. activity_logs 新增 request_id（使用者＋請求識別碼唯一）、內容與小記長度檢查、送出時間不早於發生時間、時間軸索引。
3. habit_checkins 新增 habit_name、habit_icon、goal_type 快照；勾選型每個習慣每天最多一筆；觸發器檢查活動與習慣屬於同一使用者、同一單位。
4. activity_logs、habit_checkins：本人可讀；anon 無權限；authenticated 不能直接寫入。
5. 新增 SECURITY DEFINER 函式 record_activity、list_daily_progress、list_activities、set_habit_active，固定空 search_path，以 auth.uid() 判斷本人，只有 authenticated 可執行。

不刪除資料表或既有資料，不修改 A 的 save_habit_settings。

## 驗證

- 套用前：C 函式 0 個、habits 0 筆、profiles 8 筆。
- supabase/tests/c_activity_checkins_test.sql 在正式資料庫通過（交易回滾，不留資料）。
- 另以 supabase/seed/c_seed_demo.sql 寫入 20 個 `@seed.habitpet.test` 測試帳號的 10,864 筆資料；c_seed_verify.sql 12 項規則皆 0 違規。可用 c_seed_cleanup.sql 整批刪除。

---

# 已套用：C 寵物、飼料獎勵與連續達標 Supabase 變更

狀態：2026-12-09 由 C 在 SQL Editor 以單一交易套用（先清除舊測試資料、套用 migration、重產測試資料）。這份 migration 已執行，請勿再次貼入。

完整 SQL：migrations/202612090001_c_pet_feeding.sql。規格與範例：docs/c/PET_API.md。

## 具體改動

1. 新增 `pet_rules` 單列數值表（達標 10 飼料、餵食 −20 飼料 +15 經驗、每 100 經驗一級、Lv3 成長期、Lv5 成年期）。登入者可讀，只有管理者能改。
2. `pet_types` 新增唯一 `code`（cat、dog），名稱與說明對齊 B 寵物頁；刪除沒有前端素材的兔子、倉鼠（當時沒有寵物使用）。
3. `pets` 新增 `request_id` 與名字 1–20 字檢查；`pet_interactions` 新增 `interaction_type`（feed／pat）與 `request_id`。
4. `food_transactions` 新增 `habit_id`、`habit_date`；原 `food_transactions_feeding_link` 換成 `food_transactions_source`：每筆交易恰有一個來源（習慣日獎勵或餵食扣款）；每個習慣日最多一筆獎勵；觸發器檢查獎勵屬於習慣主人、扣款屬於餵食者。
5. `habit_checkins` 新增 AFTER INSERT 觸發器 `habit_checkins_award_food`：排程日首次達標時自動發飼料。不修改 `record_activity`。
6. 五張表 anon 無權限，authenticated 只能讀（本人資料或共用參考資料），寫入只能透過函式。
7. 新增 SECURITY DEFINER 函式 `adopt_pet`、`feed_pet`、`get_pet_overview`、`list_habit_stats`，固定空 search_path，以 auth.uid() 判斷本人，只有 authenticated 可執行。

## 驗證

- 先在同一交易內完整演練（清除、migration、兩份驗收測試、重產測試資料、驗證）後回滾，確認無誤再正式套用。
- 正式套用後：`c_activity_checkins_test.sql` 與 `c_pet_feeding_test.sql` 皆通過（交易回滾）；`c_seed_verify.sql` 14 項規則皆 0 違規；`pet_rules` 為預設值，沒有留下測試寵物。
- 測試資料：20 個測試帳號，活動 3,514、打卡 3,549、達標獎勵 2,295、餵食 753、寵物 21。

---

# 已套用：C 好友餵食 Supabase 變更

狀態：2026-12-14 由 C 在 SQL Editor 套用。這份 migration 已執行，請勿再次貼入。

完整 SQL：migrations/202612140001_c_friend_feeding.sql。規格與範例：docs/c/PET_API.md。

## 具體改動

1. `feed_pet` 改為也能餵已接受好友的寵物（`friendships.status = 'accepted'`，雙向皆可），扣餵食者自己的飼料、沿用 `pet_rules` 與升級規則。每位好友每天對同一隻寵物一次，日期以寵物主人的 `profiles.timezone` 計，寫入既有的 `pet_interactions.friend_feed_date`（沿用既有唯一索引）。第二次回 `ALREADY_FED_TODAY`；非好友回 `NOT_FOUND`。回傳多了 `friendFeed`、`feedDate`，原欄位不變。
2. 新增 `list_friend_pets()`：已接受好友的暱稱、主人時區的今天、寵物與 `fedToday`。SECURITY DEFINER、空 search_path、只有 authenticated 可執行。
3. 新增 `pet_interactions` BEFORE INSERT 觸發器 `pet_interactions_validate`：主人的互動不能有 `friend_feed_date`；非主人的互動必須是餵食、有已接受好友關係、日期為主人時區當天。
4. 內部函式 `c_are_friends`、`c_local_date`（不開放呼叫）。不修改 D 的 `friendships` 表、政策與函式；只用雙方 user id 判斷，不依賴 `friendships.id`。

## 驗證

- 先在同一交易內演練（migration、`c_pet_feeding_test.sql`、`c_friend_feeding_test.sql`）後回滾，確認無誤再正式套用。
- 正式套用後：`c_activity_checkins_test.sql`、`c_pet_feeding_test.sql`、`c_friend_feeding_test.sql` 皆通過（交易回滾）；`c_seed_verify.sql` 14 項規則皆 0 違規。
- `c_pet_feeding_test.sql` 第 8 節改為先移除兩個測試帳號間的好友關係（回滾後還原），避免兩人剛好是好友時誤判。

---

# 已套用：C 邊界修正與好友測試資料

狀態：2026-12-16 由 C 在 SQL Editor 套用。這份 migration 已執行，請勿再次貼入。

完整 SQL：`migrations/202612210001_c_edge_fixes.sql`；測試：`tests/c_edge_cases_test.sql`；規則與找到的問題：`docs/c/TESTS.md`。

## 具體改動

1. 新增內部函式 `c_user_timezone(uuid)`：回傳 `profiles.timezone`；空值或無法辨識的時區改用 Asia/Taipei。不開放前端呼叫。
2. `c_local_date` 改用它，所以 `feed_pet`、`list_friend_pets`、`pet_interactions_validate` 不會因為某位好友存了無效時區而失敗。
3. `record_activity`、`list_habit_stats` 重新建立，內容與原版相同，只改兩處：
   - 時區改用 `c_user_timezone`；
   - 勾選型「當天是否已打卡」只看勾選型紀錄，計量改成勾選後當天可以打勾。
   原有授權與說明保留；回傳格式與錯誤碼不變。
4. 不修改資料表、資料與 D 的物件。

## 測試資料

執行 `seed/c_seed_friends.sql`，只在 20 個 `@seed.habitpet.test` 帳號之間新增：
- 好友關係 47 組（已接受 40、等待中 4、已拒絕 3）；
- 好友餵食 260 次。

`c_seed_verify.sql` 新增三項好友檢查，共 17 項。

## 驗證

- **修正前：** 在同一交易內，對未修正的線上函式執行 `c_edge_cases_test.sql`。A–E3 都通過，E4「改成勾選後當天應能打勾」失敗，問題重現。
- **套用前演練：** migration ＋ 四份 C 測試放在同一交易內，全部通過後回滾，再正式套用。
- **套用後：** 四份 C 測試各自通過（交易回滾）。
- **測試資料：** 先演練並回滾（17 項 0 違規），再正式執行，執行後 `c_seed_verify.sql` 仍是 17 項皆 0 違規。
