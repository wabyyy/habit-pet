# D 組 journals migration 審查

Draft PR。已記錄線上資料相容性計數，完整管理盤點仍待確認。線上 migration 等待核准。

## 目前已知與待查

兩個測試登入能讀取三張表的 API，2026-11-30 查詢各自可見 0 筆。唯讀欄位探測確認 journals 的 `id`、`user_id`、`entry_date`、`mood`、`content` 可查，錯誤訊息確認前三者為 bigint、uuid、date。mood 和 content 的精確型別與完整欄位清單仍需查 catalog。

依使用者回報的 Supabase SQL Editor [唯讀 preflight](review/journals_preflight.sql) 最後一個查詢結果：

- `total_rows = 0`
- `null_user_id = 0`、`null_entry_date = 0`、`null_mood = 0`、`null_content = 0`
- `invalid_mood = 0`、`invalid_content = 0`

盤點當下 `public.journals` 為空，既有資料不會阻礙草案的 NOT NULL 或長度約束。實際套用時會在鎖內再次檢查，以涵蓋盤點後新增的資料。

其餘查詢結果仍待提供。欄位型別、預設值及可空性、constraints 與索引、RLS 啟用與強制狀態、每條 policy 的角色／操作／USING／WITH CHECK、表與欄位的直接及有效 grants，以及 ID sequence 使用權皆待核對。

## Migration 差異與決策

- 移除前版批次 DROP POLICY、重建 policy、批次 REVOKE/GRANT、sequence 權限與 table comment。草案只加驗證。
- 保留現有 policies。管理盤點後逐條比對 SELECT 的 owner 條件、INSERT 的 WITH CHECK 及 UPDATE 的 USING/WITH CHECK，並比對 ALL 和角色繼承。若已有等價保護與必要 grants，無需權限 migration。若有缺口，只規劃受影響的 policy 或 grant。加一條 permissive owner policy 無法縮小既有 permissive policy 的範圍。
- 不為測試新增 DELETE。以現有管理連線在同一交易建立 fixture、切換 authenticated role 驗證後回滾。若要用 HTTP 在 staging 交叉驗證，請由有權限的管理者依 fixture ID 精準清除已提交的暫存列。若盤點發現原本已有 DELETE，先查現有用途再決定是否撤銷。
- 草案將 user_id、entry_date、mood、content 設成 NOT NULL，mood 與 content 分別以修剪首尾空白後的字元數限制在 1–32 和 1–5000。SQL 採用與 JavaScript trim 相同的空白字元清單。原有 PK 和其他欄位不在修改範圍內。盤點若發現等價 constraint，應從最終 SQL 移除重複 DDL。

## 上線條件與風險

全表任一空值或不合長度都會阻擋草案，需先確認既有資料與其他寫入端契約。草案在鎖內再次檢查，失敗時整筆交易回滾。驗證要掃表，排他鎖會暫時阻擋查讀與寫入。鎖等待上限 5 秒，取得鎖後驗證時間取決於資料量。需以管理盤點與 staging 結果定稿並取得使用者核准。
