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
