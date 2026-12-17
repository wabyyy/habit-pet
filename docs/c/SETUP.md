# 資料庫啟動說明（C 整理，D 請核對帳號與好友部分）

資料表與關聯見 [ERD.md](ERD.md)，測試清單見 [TESTS.md](TESTS.md)。前端怎麼跑見根目錄 [README](../../README.md)。

## 1. 現有環境（直接用）

- Supabase 專案：`habit-pet-dev`（project ref `hpfyjnxjkjjpkcwcdyrq`），四人共用。
- 前端只用 publishable key 與使用者登入 session，資料表權限由 RLS 與函式控管。**不要**把 database password、service_role／secret key 放進 repo 或前端。
- 下表的 migration 都已套用到這個專案。**已套用的不要再貼一次**；大多數會因物件已存在而失敗，部分會重複改資料。

| 順序 | 檔案 | 負責 | 內容 | 狀態 |
| --- | --- | --- | --- | --- |
| 0 | （無檔案） | 全組 | 最初的資料表（`pet_rules` 以外的 13 張）：在 Supabase 介面建立，早於 migration 資料夾 | 已存在 |
| 1 | `202611230001_a_habit_settings.sql` | A | 習慣目標型別、版本號、`save_habit_settings` | 11/23 已套用 |
| 2 | `202611300001_d_journal_rls.sql` | D | 日記 RLS 與限制 | 已套用（見 CHANGE_REVIEW_D.md） |
| 3 | `202612030001_c_activity_checkins.sql` | C | 活動、打卡、每日達標、停用 | 12/03 已套用 |
| 4 | `202612090001_c_pet_feeding.sql` | C | `pet_rules`、領養、達標發飼料、餵食、統計 | 12/09 已套用 |
| 5 | `202612100001_d_friend_display_names.sql` | D | 好友暱稱查詢 | 已套用（線上已有該函式） |
| 6 | `202612120001_d_send_friend_request.sql` | D | 送出／重新邀請好友 | 已套用（線上已有該函式） |
| 7 | `202612140001_c_friend_feeding.sql` | C | 好友餵食、`list_friend_pets` | 12/14 已套用 |
| 8 | `202612210001_c_edge_fixes.sql` | C | 時區無效改用台北、改成勾選後當天可打勾 | 12/16 已套用 |

## 2. 新增資料庫變更的流程

1. 新檔案命名為 `supabase/migrations/YYYYMMDDNNNN_<組別>_<內容>.sql`，只做這次的變更，不修改已套用的檔案。
2. 寫一份交易回滾的驗收測試（`supabase/tests/`），成功時最後輸出一行「…全部通過」。
3. 在 SQL Editor 先演練：用 `begin;`、migration、所有測試、`rollback;` 包成一次執行。全部通過才正式套用 migration。
4. 套用後再單獨跑一次所有測試與 `c_seed_verify.sql`，把結果寫進 `supabase/CHANGE_REVIEW.md`（D 寫 `CHANGE_REVIEW_D.md`），開 PR 並在群組告知。

## 3. 驗收測試（每次改動後都跑）

整份貼到 SQL Editor 執行即可，全部在交易內回滾，不會留下資料。測試會借用 `profiles` 依 id 排序的前兩、三個帳號，在交易內暫時改時區、好友關係與 `pet_rules`。

| 檔案 | 成功訊息 |
| --- | --- |
| `supabase/tests/c_activity_checkins_test.sql` | C 活動與打卡測試全部通過 |
| `supabase/tests/c_pet_feeding_test.sql` | C 寵物與飼料測試全部通過 |
| `supabase/tests/c_friend_feeding_test.sql` | C 好友餵食測試全部通過 |
| `supabase/tests/c_edge_cases_test.sql` | C 邊界測試全部通過 |

D 的 `d_friend_display_names_test.sql` 與 `two_account_rls.sql` 由 D 維護。`two_account_rls.sql` 要用 psql 搭配 fixture 檔執行，用法見該檔開頭。

前端單元測試：在 `frontend/` 執行 `npm ci`，再執行 `npm test`。

## 4. 展示用測試資料

詳見 [supabase/seed/README.md](../../supabase/seed/README.md)。目前專案裡已經有這批資料（12/16 確認）：20 個 `@seed.habitpet.test` 帳號，以及他們 60 天的習慣、活動、獎勵、寵物、好友與好友餵食。

| 順序 | 檔案 | 用途 |
| --- | --- | --- |
| 1 | `c_seed_demo.sql` | 測試帳號、習慣、活動、打卡、獎勵、寵物、主人餵食 |
| 2 | `c_seed_friends.sql` | 測試帳號之間的好友關係與好友餵食 |
| — | `c_seed_verify.sql` | 唯讀檢查，17 項都應為 0 |
| — | `c_seed_cleanup.sql` | 刪除所有測試帳號與其資料 |

重產順序：cleanup → demo → friends → verify。測試帳號沒有密碼，不能登入；展示畫面請用自己的帳號。

## 5. 在全新的 Supabase 專案重建（備用）

最初的資料表沒有 migration 檔，所以全新專案不能只靠 `migrations/` 重建。若需要（例如換專案或期末交付要可重現），請由有資料庫密碼的人在自己的電腦執行：

```bash
supabase link --project-ref hpfyjnxjkjjpkcwcdyrq
supabase db dump --schema public -f supabase/schema_snapshot.sql
```

把結果檢查過、確認不含資料或密碼後再提交，新專案就能先套用這份快照。注意事項：
- 快照已包含上表所有 migration 的結果，不要再接著套用 migration。
- `auth.users` 由 Supabase 管理，不在快照內。
- `units`（min／page／count）與 `pet_types`（cat／dog）是參考資料，需另外匯出。
- `pet_rules` 的一列由 `202612090001` 建立，用快照重建時需另外補上。
