# D 組 journals migration 審查

Draft PR。`670a457` 的 migration 設計已獲准進入套用準備，實際線上執行仍需另行確認。

## 線上盤點

以下為使用者在 Supabase SQL Editor 盤點後回報的結果。

| 項目 | 盤點結果 |
| --- | --- |
| 資料 | 0 筆。四項 NULL 計數與兩項長度異常計數均為 0。 |
| 欄位 | `id bigint NOT NULL`（Identity）、`user_id uuid NOT NULL`、`entry_date date NOT NULL`、`mood text` 可空、`content text NOT NULL`。 |
| Constraints | `journals_pkey`、`journals_user_id_entry_date_key`、`journals_user_id_fkey`（指向 `profiles(id)`）。尚無 mood/content 長度約束。 |
| RLS | 已啟用。`journals_select_own`、`journals_insert_own`、`journals_update_own` 對 authenticated 按 `auth.uid() = user_id` 限制。UPDATE 的 USING 與 WITH CHECK 均為本人條件。 |
| 目前表權限 | anon 和 authenticated 均有 SELECT、INSERT、UPDATE、DELETE、TRUNCATE、REFERENCES、TRIGGER。 |
| 欄位有效權限 | anon、authenticated 對 id、user_id、entry_date、mood、content 五欄的 SELECT、INSERT、UPDATE 均為 true，共 10 組角色／欄位結果。 |
| PUBLIC 直接授權 | 表級 0 筆、欄位級 0 筆。 |
| Identity Sequence ACL | anon、authenticated、postgres、service_role 各有 USAGE、SELECT、UPDATE 共 12 筆直接授權，皆為 `is_grantable = false`。盤點未見 PUBLIC 直接授權。 |
| Identity Sequence 有效權限 | anon 與 authenticated 的 USAGE、SELECT、UPDATE 六項均為 true。 |

更新後的 [唯讀 preflight](review/journals_preflight.sql) 會列出 PUBLIC 的表／欄位／序列 grants，並查兩個角色的有效序列 USAGE／SELECT／UPDATE。

## SQL 差異

- 只有 `mood` 新增 NOT NULL。新增 `journals_mood_length_valid` 與 `journals_content_length_valid`，依與 JavaScript trim 相同的首尾空白規則，分別限制 1–32 及 1–5000 個字元。
- 撤銷 PUBLIC、anon、authenticated 的 journals 表級與欄位級 grants，再只授予 authenticated 表級 SELECT、INSERT、UPDATE。此方式也移除這三個主體的欄位例外與 grant option。若其他角色的繼承權限仍讓兩個 API 角色超出範圍，整筆 migration 中止。
- 保留現有三條 policies、PRIMARY KEY、UNIQUE(user_id, entry_date)、指向 profiles 的 Foreign Key 與 Identity 定義。
- 由系統目錄定位 `public.journals.id` 的 Identity Sequence，只撤銷 anon、authenticated 的直接 USAGE、SELECT、UPDATE。postgres 與 service_role 的授權保留。撤權後若任一 API 角色仍有任一有效序列權限（例如經 PUBLIC 或其他角色取得），整筆交易回滾。
- 使用管理連線在單一交易建立測試資料並回滾，測試不需要 DELETE grant。

## 測試計畫與風險

1. 留存上線前的表、欄位、序列有效權限，並比對現有三條 RLS policies 和約束定義。
2. 在測試環境套用 SQL。比對主鍵、UNIQUE、Foreign Key、Identity 與 RLS policies 保留。驗證 anon 無表及欄位操作權限，authenticated 僅有 SELECT、INSERT、UPDATE，且未取得 DELETE 或 TRUNCATE。測試中應涵蓋 PUBLIC 表級與欄位級授權，以及另由角色繼承的不符權限。
3. 驗證 anon、authenticated 無 USAGE、SELECT、UPDATE 序列權限，postgres、service_role 仍各有三項權限。模擬 PUBLIC 或群組授權，確認會觸發回滾。驗證 NULL mood、修剪後空白內容、超長值與同帳號同日重複日記遭拒絕。
4. 在管理交易內為兩帳號各建立三表 fixture。[雙帳號隔離測試](tests/two_account_rls.sql) 會讓兩帳號各省略 id 新增一筆日記並取得自動 ID，確認雙向讀取與日記修改隔離後回滾。activity_logs 若原本禁止本人查閱，應確認有資料時仍拒絕讀取。由於 PostgreSQL 序列計數不會隨交易回滾，這項測試應在測試環境執行。

線上盤點當下資料相容。上線 SQL 會持排他鎖重查資料，若盤點後有不相容寫入或權限驗證失敗，整筆交易回滾。鎖等待上限為 5 秒。若有流程依賴 anon、PUBLIC 或 authenticated 的既有擴張權限，套用後該流程會被拒絕。若存在依賴中的轉授權，預設 RESTRICT 會中止撤權，需先查明來源。

本機 PostgreSQL 合成環境已驗證兩個 API 角色的三項序列權限全部撤銷，postgres、service_role 的直接 ACL 保留。PUBLIC 或群組繼承的序列權限會觸發回滾。兩個 API 角色直接呼叫 nextval 均遭拒絕，兩個已登入帳號仍可新增日記並自動取得 ID。既有 RLS、主鍵、UNIQUE 和外鍵保留，六筆隔離 fixture 與兩筆新增日記都隨測試交易清除。線上 migration 與隔離測試尚未執行。

## 線上執行順序與驗收證據

1. 用已授權的管理連線，執行完整唯讀 preflight，將所有結果集連同 UTC 時間保存為 `journals-before.txt`。逐項與先前盤點比對欄位、Identity、約束、RLS、直接與有效 ACL，以及資料相容性。若先前只有摘要，標明哪些項目只能核對已回報值，並將此次輸出作為完整基準。遇到未預期的差異或查詢錯誤時停止。
2. 將基準與任何差異交由使用者審閱，取得這一次線上執行的明確確認。若確認後到執行前基準又有異動，停止並重新確認。實際執行使用與已審閱 `670a457` 相同的 migration 檔案，保存執行輸出、交易結果與退出狀態。
3. 立即再執行同一份 preflight，把所有結果保存為 `journals-after.txt`。檢查僅有預期的 mood 可空性、長度約束和授權差異。原有主鍵、UNIQUE、外鍵、Identity、三條 RLS policies 與管理角色授權須與基準一致。任何不符都停止並回報。
4. 用兩個專用測試帳號完成驗收。以單一管理交易建立測試 fixture，驗證匿名讀取遭拒、兩帳號各自新增／查閱／修改、自動取得 ID，以及 journals、habits、activity_logs 的雙向隔離。保存各項結果、退出狀態與清理結果。測試資料在交易回滾後消失，序列產生的號碼可能跳號。須使用已核對且無外部副作用的 seed 檔。
5. PR #4 保持 Draft，記錄執行時間、測試成功／失敗結果，以及兩份完整證據的受限保存位置。任何測試失敗時停止後續操作，清理測試 fixture 後回報。若 migration 已提交，回報其狀態，等待決定是否另行回復 schema 或 ACL。

目前線上驗收待執行。上方是使用者回報的盤點基準。實際執行前須用已授權的管理連線重新唯讀核對最新狀態並保存完整快照。如有差異，停止並先回報。正式環境尚未取得執行授權。
