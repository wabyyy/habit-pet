# D 組 journals migration 審查

Draft PR，等待 SQL 差異核准。

## 線上盤點

以下為使用者在 Supabase SQL Editor 盤點後回報的結果。

| 項目 | 盤點結果 |
| --- | --- |
| 資料 | 0 筆。四項 NULL 計數與兩項長度異常計數均為 0。 |
| 欄位 | `id bigint NOT NULL`（Identity）、`user_id uuid NOT NULL`、`entry_date date NOT NULL`、`mood text` 可空、`content text NOT NULL`。 |
| Constraints | `journals_pkey`、`journals_user_id_entry_date_key`、`journals_user_id_fkey`（指向 `profiles(id)`）。尚無 mood/content 長度約束。 |
| RLS | `journals_select_own`、`journals_insert_own`、`journals_update_own` 對 authenticated 按 `auth.uid() = user_id` 限制。UPDATE 的 USING 與 WITH CHECK 均為本人條件。 |
| 目前表權限 | anon 和 authenticated 均有 SELECT、INSERT、UPDATE、DELETE、TRUNCATE、REFERENCES、TRIGGER。 |
| 待查 ACL | PUBLIC 表／欄位 ACL、Identity Sequence 名稱與 ACL，以及 anon、authenticated 的有效序列權限仍待線上回傳。 |

更新後的 [唯讀 preflight](review/journals_preflight.sql) 會列出 PUBLIC 的表／欄位／序列 grants，並查兩個角色的有效序列 USAGE／SELECT／UPDATE。

## SQL 差異

- 只有 `mood` 新增 NOT NULL。新增 `journals_mood_length_valid` 與 `journals_content_length_valid`，依與 JavaScript trim 相同的首尾空白規則，分別限制 1–32 及 1–5000 個字元。
- 撤銷 PUBLIC、anon、authenticated 的 journals 表級與欄位級 grants，再只授予 authenticated 表級 SELECT、INSERT、UPDATE。此方式也移除這三個主體的欄位例外與 grant option。若其他角色的繼承權限仍讓兩個 API 角色超出範圍，整筆 migration 中止。
- 保留現有三條 policies、PRIMARY KEY、UNIQUE(user_id, entry_date)、指向 profiles 的 Foreign Key 與 Identity 定義。
- Identity Sequence ACL 僅盤點。一般新增透過欄位自動產生 ID，本機已驗證不需給 authenticated 直接 sequence 權限。若線上盤點發現 PUBLIC／anon 的直接或繼承序列權限，應另行確認是否撤銷及是否有直接呼叫 sequence 的依賴。
- 使用管理連線在單一交易建立測試資料並回滾，測試不需要 DELETE grant。

## 測試計畫與風險

1. 核准前完成 PUBLIC 與 Identity Sequence ACL 的唯讀確認。以實際角色檢查表、欄位、序列的有效權限，並比對現有三條 RLS policies 和約束定義。
2. 在測試環境套用 SQL。比對主鍵、UNIQUE、Foreign Key、Identity 與 RLS policies 保留。驗證 anon 無表及欄位操作權限，authenticated 僅有 SELECT、INSERT、UPDATE，且未取得 DELETE 或 TRUNCATE。測試中應涵蓋 PUBLIC 表級與欄位級授權，以及另由角色繼承的不符權限。
3. 用 authenticated 省略 id 新增日記並確認有自動 ID。驗證 NULL mood、修剪後空白內容、超長值、同帳號同日重複日記，以及不屬本人資料的讀取與修改均被拒絕。
4. 在管理交易內為兩帳號各建立三表 fixture，執行 [雙帳號隔離](tests/two_account_rls.sql) 後回滾。activity_logs 若原本禁止本人查閱，應確認有資料時仍拒絕讀取。

線上盤點當下資料相容。上線 SQL 會持排他鎖重查資料，若盤點後有不相容寫入或權限驗證失敗，整筆交易回滾。鎖等待上限為 5 秒。若有流程依賴 anon、PUBLIC 或 authenticated 的既有擴張權限，套用後該流程會被拒絕。若存在依賴中的轉授權，預設 RESTRICT 會中止撤權，需先查明來源。

本機 PostgreSQL 合成環境已驗證 PUBLIC 表級與欄位級授權被移除、其他角色的繼承 DELETE 會觸發回滾、三條 policies 與主鍵／UNIQUE／Foreign Key 保留。authenticated 在無直接 sequence 權限下成功新增並取得自動 ID。anon 查詢、authenticated 刪除、同日重複、NULL mood、空白內容、超長 mood 與代他人新增均遭拒絕。線上 ACL 與有資料的隔離測試仍待完成。
