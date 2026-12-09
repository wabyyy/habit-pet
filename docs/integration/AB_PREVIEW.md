# A＋B 整合測試

此分支 `integration/a-b-login` 包含 A 的 PR #5（b1b21f5）與 B 的 PR #6（236a256）的完整提交，並接上同一網站內的登入、習慣與個人資料流程。原本分支與 `main` 不變；這份預覽不是正式發布。

## 已整合的流程

- 未登入開首頁 → 登入頁；登入成功 → 今日習慣。
- 首頁右上角帳號名稱 → 個人資料 → 回到今日習慣。
- 首頁與個人資料頁都可登出；另一分頁登出時也會移除目前顯示的習慣頁。
- A 的兩種打卡、25＋35 分鐘累積、同一習慣分鐘時段重疊拒絕、活動時間軸和重設測試資料沿用 #5。
- B 的信箱驗證、忘記／重設密碼與條款閱讀介面保留；過期的返回連結有返回登入入口。
- 個人資料以 `public.profiles` 為準。暱稱與時區寫回目前登入者的資料列，好友碼由資料庫提供且唯讀。登入 Email 仍來自 Auth。
- 登入、習慣頁都從相同的 `getSharedSupabaseClient()` 取得 Auth client；正式與開發模式都使用 lockfile 固定版本的 SDK，不再透過外部 CDN 載入另一版本。

## 資料目前存在哪裡

帳號登入由同一個 Supabase 專案處理。習慣與活動仍是本機測試：儲存 key 為 `slow-days:a-week2:v1:user:<validated-user-id>`，在相同瀏覽器、相同網址中按帳號分開顯示。

切換帳號不會將另一個帳號或舊匿名草稿帶進來；重設只影響目前帳號在這個網址的本機習慣與活動。舊 key `slow-days:a-week2:v1` 保留。不同預覽網址／瀏覽器／裝置不會同步，登入也不會自動把資料搬到 Supabase。

習慣與活動的本機隔離不代表雲端權限。Profiles 請求沿用共享 Supabase client 的登入 session，由既有 RLS 控管；user_consents 與雲端活動仍待串接驗收。

## B／D 的驗證信返回設定

在這份整合預覽網址產生後，到 Supabase → Authentication → URL Configuration → Redirect URLs，保留既有項目，另外加入這份固定分支網址的兩個完整路徑：

```text
https://slow-days-companion-git-integration-a-b-login-katty930126-3392.vercel.app/auth-preview.html
https://slow-days-companion-git-integration-a-b-login-katty930126-3392.vercel.app/auth-preview.html?mode=recovery
```

註冊的程式參數和允許清單統一使用 `auth-preview.html`，不加 `#login`。本專案的實測結果顯示：加入不帶 fragment 的網址後，不帶 fragment 的請求能回到 Vercel，原先帶 `#login` 的請求仍退回 localhost；因此前端也一併移除 fragment，不依賴不同 Auth 版本的 fragment 比對行為。郵件回來時，SDK 仍會處理實際的驗證 session，頁面不需要 `#login` 才能顯示登入入口。

實際完整網址也列在整合 PR 的預覽與待驗收段落。`origin` 是網址開頭的 `https://...vercel.app`，不含路徑。不要以本次預覽取代正式 Site URL，也不要為測試加入所有網域的萬用允許規則。

請在這份預覽重新要求驗證信或重設信，再開啟新信；舊信仍保存原本的返回網址。註冊需真實完成信箱驗證；既有、已驗證的測試帳號可直接測登入和整合畫面。

B 的原 PR 記錄 429 寄信限制；這不會因合併或公開 GitHub 而解除。如果目前使用 Supabase 預設 SMTP，只能寄給組織成員信箱且有寄信限制；對一般信箱開放需要 D／管理者設定自訂 SMTP。不要以關閉信箱驗證代替處理寄信問題。

實測：2026/12/02，使用明確無效的測試 token、不跟隨跳轉、不寄信、不寫帳號，已確認註冊（不帶 fragment）及重設密碼返回網址都被本專案接受。這只驗證返回位置，不等同真實驗證信已通過驗收。

官方說明：[Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)、[SMTP](https://supabase.com/docs/guides/auth/auth-smtp)。

## 合併到正式網址前

正式站的 origin 和預覽不同。請先在 Redirect URLs 另外加入以下兩筆，保留原本本機與預覽項目：

```text
https://slow-days-companion.vercel.app/auth-preview.html
https://slow-days-companion.vercel.app/auth-preview.html?mode=recovery
```

正式合併並部署後，從正式站重新要求信件驗收。Site URL 可在正式整合版上線後改成 `https://slow-days-companion.vercel.app`；不要再用舊信判斷新設定有沒有生效。


## 手動驗收

1. 開整合預覽，未登入應進登入頁。使用專用、已驗證的測試帳號甲登入；密碼只輸入網站，勿貼到 PR 或聊天。
2. 登入後看見原本今日習慣。閱讀兩次記錄 25 分鐘與 35 分鐘；實際完成時間需符合相接／不重疊，今日累積應為 60。重新整理後仍在。
3. 進個人資料，確認登入 Email 正確且好友碼唯讀。修改暱稱與時區後重新載入，確認仍顯示 profiles 的值，再返回首頁確認右上名稱已更新。切換測試帳號後應只顯示新帳號的資料。
4. 登出，應回登入。換專用測試帳號乙登入，不能看到甲的本機活動；再登入甲，原紀錄仍在。
5. 同一瀏覽器開兩個分頁，在另一頁登出，原本的習慣頁也應回登入。
6. 甲做「重設本機測試資料」，只清甲的這份本機習慣與活動；乙及 Supabase 帳號、日記不受影響。
7. 在手機與電腦測試主要流程。原本睡貓素材與手機文字位置應保留。
8. 設好上面的允許網址及寄信服務後，另測真實「註冊 → 收信 → 點回整合預覽 → 登入」與「忘記密碼 → 收信 → 設新密碼 → 新密碼登入」。這兩段不能用本機模擬測試代替。

## 開發與自動檢查

```sh
cd frontend
npm ci
npm run dev
```

開 `http://localhost:5173`，同樣需要有效的 Supabase 測試帳號。`npm run dev` 會即時打包兩個瀏覽器入口；修改後重新整理即可。若要從信件返回本機，也須保留相應 localhost Redirect URLs。

```sh
npm run check
npm test
npm run build
npm run test:browser
npm run test:integration
```

瀏覽器測試需要 Playwright Chromium；系統有 Chromium 時可設 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium`。兩組測試各自使用 5173，請依序執行；測正式建置可用 `QA_BASE_URL` 指到本機 `dist/` 的靜態伺服器。

`test:integration` 只在隔離的 Playwright 瀏覽器攔截 Auth HTTP，驗證導航、錯誤處理、分帳號本機資料、跨分頁登出與 SDK recovery 事件；不建立真實帳號、不寄信、不寫真實資料庫。`test:browser` 在同樣隔離的登入模擬下驗證 A 的原有打卡與活動流程。

## 合併前仍需確認

- 真實帳號在本分支網址登入／登出，以及新寄出的驗證與重設信完整流程。
- 正式環境的 profiles 驗收，以及 B／D 的條款版本與 user_consents 串接。註冊畫面的勾選尚未保存正式同意紀錄。
- C 的雲端習慣／活動介面與雙帳號隔離。
- 一位組員檢查共用檔案變更後，由專案負責人決定合併方式；不要把原 PR 的檔案再手動覆蓋到整合版。
