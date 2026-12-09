# D 組日記 API 與 RLS（2026/11/30–12/06）

`frontend/src/services/journal-service.js` 的 `getJournalService()` 使用與 A/B 帳號功能相同的 `getSharedSupabaseClient()`。登入後可直接呼叫以下 API。這個 service 在每次操作都讀取當前使用者，切換帳號時沿用目前的登入狀態。

- `listJournals({ from, to })` 依日期倒序列出本人日記，可選日期區間。
- `createJournal({ entryDate, mood, content })` 從登入狀態取得 owner。
- `updateJournal(id, { entryDate, mood, content })` 依 id 與目前使用者查找並修改。

日期格式為 YYYY-MM-DD。心情與內容裁掉首尾空白後分別接受 1–32 和 1–5000 個字元。實際跨帳號保護由專案 RLS 提供。

## 測試

在 frontend 執行 `npm test`、`npm run check`、`npm run build`。HTTP 測試讀取本機測試環境。環境變數 `HABIT_PET_TEST_ENV` 可指定既有的本機 .env 路徑。

`npm test` 包含 A/B 登入與 D 日記共用 session 的案例，透過本機 HTTP fixture 檢查 CRUD 請求的權杖、owner，以及登出與切換帳號，不需連線 Supabase。

- `HABIT_PET_RLS_MODE=readonly` 時，`npm run test:rls` 只做雙向唯讀探測，跳過有資料的案例。
- 有資料的 HTTP 測試使用 `HABIT_PET_RLS_FIXTURES` JSON。鍵為 journals、habits、activity_logs，各值為兩個字串 ID，依 A、B 排序。每方依指定 ID 查本人及對方的資料。對 activity_logs 如兩方都被禁止讀取，HTTP 案例會標為跳過，改由管理 SQL 確認實際資料存在及拒絕結果。
- 用 `supabase/tests/two_account_rls.sql` 執行交易內實體 fixture 測試。以管理連線和 psql 執行並提供 `-v fixture_sql=/path/to/seed.sql`。seed 檔應依已確認的欄位、外鍵與活動類型，為兩個專用測試帳號各新增一筆 journals、habits、activity_logs。將六筆資料註冊進暫存表 `rls_fixture(relation, account, owner_id, row_id, owner_visible)`。若已確認 activity_logs 應拒絕所有用戶讀取，將該表兩筆的 owner_visible 設 false。seed 檔不得自行提交。腳本先用管理角色確認每筆資料及其 owner，再各別切換為 A 與 B 比對本人及跨帳號讀取，並直接驗證 journal 修改。測試交易最後回滾。自動流水號仍可能前進。

線上已知與待確認項目見 [migration 審查](../../supabase/CHANGE_REVIEW_D.md)。

2026-11-30 測試結果。前端 28 項測試、語法檢查與建置通過。本機 PostgreSQL 合成資料驗證了不相容資料會擋下 migration、既有政策與權限保留、六筆 fixture 隔離、故意放寬 policy 時測試會失敗，以及回滾後資料清空。線上 HTTP 唯讀模式三項通過，三項有 fixture 的案例跳過。
