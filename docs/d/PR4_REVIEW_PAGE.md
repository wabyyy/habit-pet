# 親自驗收 PR #4

這個頁面在獨立的 test/d-journal-review 分支，供負責合併的組員親自操作。它使用 D 的 d59b18f943c0dab81ca439d6193e0e8c82ab56b6 中原始 journal-service.js，沒有修改 D 的日記 API、SQL、RLS 或 Auth 設定，也沒有合併 #4／#5。不必把這個驗收工具併入產品。

## 開始

1. 在 Supabase 的 Authentication → Users 建立兩個專用測試帳號，使用自己可控制的信箱並設定密碼。若管理後台提供 Auto Confirm User，可僅為這兩個測試帳號啟用；否則先完成驗證。不要關閉全站信箱驗證，也不要在聊天、PR、程式碼中貼帳密。
2. 打開分支部署的 /pr4-review.html，將兩個帳密直接輸入甲、乙欄位。這是驗收工具自己的暫時登入，不依賴 B 的正式登入頁。
3. 先以甲帳號新增測試日記，按重新查閱，修改心情／內容並儲存。乙帳號重做一次。
4. 按檢查兩個帳號的資料隔離。程式先確認兩篇測試日記存在且各自屬於該登入帳號，再直接查另一方的 id、嘗試原樣更新它，刻意不加前端 user_id 篩選以免掩蓋 RLS 問題；另用未登入 client 查這兩篇。
5. 通過／失敗／未完成分別列出。網路錯誤、帳號失效、空資料或缺少 fixture 不會冒充隔離成功。
6. 下載測試結果，交給 D 核對尚未驗證的項目。最後由負責人決定合併；頁面不會批准 PR、執行 migration 或按 Merge。

## 寫入與清理

按新增會在現有共用 Supabase 建立專用日記，選 2099 年空白日期，前綴為 [PR4-本次代號]。不覆寫既有日記，修改及跨帳號的原樣更新只針對本頁剛建立且重新驗證過的資料。沒有刪除權限或刪除按鈕；重新整理會清掉暫存登入，但不會刪資料庫紀錄。下載報告中的 testRows 列出日記 id 和日期，請 D 核對後清理。

Auth 使用 persistSession:false、autoRefreshToken:false、detectSessionInUrl:false，甲、乙及未登入 client 各自獨立。密碼不保存在 controller、報告、localStorage、sessionStorage 或網址，也不傳給 Vercel；只透過 Supabase SDK 的 HTTPS 登入請求提交。報告不含 email、密碼、token、登入 user UUID 或日記全文。頁面的 CSP 只允許本站程式與指定 Supabase 連線，阻擋表單原生送出及第三方腳本；不含登入 secret／service_role key。

## 驗收範圍

本頁只證明本次日記新增、查閱、修改與 journals 的測試資料隔離。未驗證 D 的 migration 上線、資料庫長度限制與 ACL 最終狀態、habits／activity_logs 的實體 fixture 隔離，或 B／A 的正式畫面整合。PR #4 仍依原狀保留 Draft。畫面全綠也不代表可以略過這些待驗項目。

匿名查詢回傳零筆或 42501 都表示這兩篇 fixture 沒有外洩；是否已依 migration 撤銷 anon 的表權限，要看 D 的 ACL 盤點，不能從零筆推論。

## 本機操作

GitHub Desktop：Fetch origin → Current branch → test/d-journal-review。切換前先保留自己尚未提交的修改。

```bash
cd frontend
npm ci
npm run review:pr4
```

開啟 http://localhost:5174/pr4-review.html。測完切回自己的分支，不必 Merge。

驗收工具以 node 測試確保故意放寬 RLS 時會失敗、無 fixture 或離線時不會通過、報告不含登入資料。瀏覽器操作測試使用隔離的模擬回應，不對真實專案寫入。真實 API 的成功與否，須由負責人登入測試帳號操作後確認。
