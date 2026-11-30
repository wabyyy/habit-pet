# D 組日記 API 與 RLS 紀錄（2026/11/30–12/06）

## 已確認的線上現況

2026-11-30 使用 Supabase publishable key 與兩個一般測試帳號做唯讀盤點：

- `journals` 存在，欄位為 `id bigint`、`user_id uuid`、`entry_date date`、`mood text`、`content text`。
- 兩個帳號查詢 `journals`、`habits`、`activity_logs` 均成功，當時各自可見 0 筆。
- REST OpenAPI 現在要求 secret key，專案也未啟用 `pg_graphql`，所以一般帳號無法列出 constraint 與 policy 名稱。
- 現有環境沒有 Dashboard 瀏覽器控制、Supabase access token、資料庫連線或 service role；因此不能宣稱已完成管理層級的 schema/policy 盤點或已套用 migration。

沒有把密碼、secret key 或 service role 寫入 repository、指令輸出或文件。

## Journal service

`frontend/src/services/journal-service.js` 提供：

- `listJournals({ from, to })`：依日期倒序讀取目前登入者的日記，可選日期區間。
- `createJournal({ entryDate, mood, content })`：新增日記；`user_id` 永遠由登入 session 取得。
- `updateJournal(id, { entryDate, mood, content })`：只修改目前登入者可見的日記。

日期必須是有效 `YYYY-MM-DD`；心情去除前後空白後為 1–32 字元；內容為 1–5000 字元。前端 owner filter 是縱深防禦，真正的跨帳號邊界仍由 RLS 負責。

## 待核准的線上變更

Migration：`supabase/migrations/202611300001_d_journal_rls.sql`

1. 鎖定並檢查既有 `journals`，不重建資料表。
2. 保持 RLS 啟用，移除 journals 的舊 policies，避免任何舊 permissive policy 與新 policy 以 `OR` 合併而繞過限制。
3. 將五個既有欄位設為 `NOT NULL`，加入 mood/content 長度 constraints。
4. `anon` 無權限；`authenticated` 僅有 `SELECT/INSERT/UPDATE/DELETE`。
5. 四個操作都使用 `auth.uid() = user_id`。DELETE 僅供 owner 清除自己的整合測試 fixture，應用 service 未暴露刪除功能。

套用前需以管理連線執行 preflight，確認所有既有資料符合 NOT NULL 與長度規則，並保存當時的 policy 定義。若有不相容資料，應先停止而非強制修改資料。

## 測試

本機測試：

```powershell
cd frontend
npm ci
npm test
npm run check
npm run build
```

線上 RLS 測試只從環境變數讀取兩個測試帳號，不接受 service role：

```powershell
$env:HABIT_PET_TEST_ENV = 'C:\safe\path\.env'
npm run test:rls
```

測試會新增三篇未來日期的 journal fixture，驗證本人新增／讀取／修改與雙向跨帳號拒絕，最後由各 owner 刪除。`habits` 與 `activity_logs` 會驗證兩個帳號的可見資料全部屬於本人，並對另一帳號 ID 做雙向查詢；它不會修改這兩張表。

若這兩張表沒有 fixture（2026-11-30 盤點時皆為 0 筆），測試只能確認當下查詢結果的隔離，不能取代由管理連線在 transaction 內 seed、驗證並 rollback 的資料承載測試。
