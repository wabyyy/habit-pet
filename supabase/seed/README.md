# C 測試資料

| 檔案 | 用途 |
| --- | --- |
| `c_seed_demo.sql` | 產生 20 位測試使用者、60 天的習慣、排程、活動、打卡、飼料交易、寵物與餵食，合計約一萬筆 |
| `c_seed_friends.sql` | 在上面的測試使用者之間加入好友關係（已接受 40、等待中 4、已拒絕 3）與好友餵食（約 260 次）。先跑 `c_seed_demo.sql` |
| `c_seed_verify.sql` | 唯讀檢查資料是否符合規格，17 項的 violations 都應為 0 |
| `c_seed_cleanup.sql` | 刪除上面產生的所有測試資料 |

## 執行

1. 先套用 `supabase/migrations/202612030001_c_activity_checkins.sql` 與 `202612090001_c_pet_feeding.sql`，並在組內告知：資料會寫進大家共用的 Supabase 專案。
2. Supabase → SQL Editor → New query，貼上 `c_seed_demo.sql` 全文後按 Run。
3. 結果會列出各表新增的筆數與總數。若出現錯誤，整份會回滾，資料庫不會留下半套資料。
4. 接著貼上 `c_seed_friends.sql` 執行（需要已套用 `202612140001_c_friend_feeding.sql`），最後執行 `c_seed_verify.sql` 確認 17 項皆為 0。

目前線上專案已有這批資料（12/16 重新確認）。

## 範圍與限制

- 只新增 email 結尾為 `@seed.habitpet.test` 的帳號；不修改既有帳號與資料。
- 寵物種類使用 migration 建立的貓（cat）、狗（dog），對應 B 的素材。
- 測試帳號沒有密碼，無法登入。測 RLS 時請用自己的帳號。
- 重跑前先執行 `c_seed_cleanup.sql`；已有測試帳號時，產生腳本會拒絕執行。
- 人數與天數在 `c_seed_demo.sql` 開頭；獎勵、餵食飼料量與經驗值讀自 `public.pet_rules`，和正式規則一致。

## 資料遵守的規則

- 與 `record_activity` 相同：只在排程日、習慣建立之後打卡；分鐘型同一習慣的時段不重疊。
- 活動單位與習慣單位相同；打勾型習慣用 `count` 單位、數量 1；打卡保存當時的習慣名稱、圖示與目標型別。
- `habit_checkins.habit_date` 是使用者時區下活動發生的當地日期；測試帳號涵蓋台北、東京、洛杉磯、倫敦時區。
- 頁數／次數型活動偶爾同時打卡到同單位的另一個習慣（同一習慣最多一次），用來測試累積量不重複加總。
- 排程日當日累計首次達標時，由資料庫觸發器 `habit_checkins_award_food` 發一次獎勵，並記錄來源習慣日；與 App 實際使用時相同。
- `c_seed_demo.sql` 只有主人餵食；`c_seed_friends.sql` 再加入好友餵食：只在成為已接受好友之後、每天每隻最多一次（主人時區）、扣訪客飼料。扣款前檢查餘額，任何時間點的飼料餘額都不小於 0。
- `pets.experience` 等於該寵物所有 `experience_delta` 的總和。
