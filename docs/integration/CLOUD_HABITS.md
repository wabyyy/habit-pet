# A＋C 雲端習慣與活動測試

基底：已合併 C PR #8 的 main（23fa6b2）。本次把 A 的習慣與打卡畫面接上已套用的 Supabase API；不重跑 migration、seed，不更動日記、RLS 或帳號設定。合併及正式發布由專案負責人操作。

## 給組員的測試方式

使用此 PR 的公開 Preview 網址，手機與電腦皆可。每位測試者使用自己的「已完成信箱驗證」測試帳號登入，不共用密碼，不把密碼貼到聊天、PR 或報告。預覽先測登入與雲端習慣；建立帳號或忘記密碼可使用已設定返回網址的正式站。若要從本預覽要求新信，管理者須另外允許本分支的 auth-preview.html 和 auth-preview.html?mode=recovery。

1. 第一次登入：右上顯示「雲端帳號」。若帳號從未建立雲端習慣，清單是空的，並非資料遺失；本機示範不會自動搬進雲端。
2. 新增「讀書測試」，選早上、書本圖示、數量累積、60 分鐘、每天重複。儲存並重新整理，設定應保留。
3. 記錄 25 分鐘，再記錄 35 分鐘。都填今天已經過去的完成時間，兩段不重疊，例如 09:00 完成 25 分鐘、09:35 完成 35 分鐘。今日應累積為 60 並達標。
4. 同一習慣再把一段 35 分鐘填為 09:00 完成，應提示重疊，既有數量不變。不要為方便測試填未來時間。
5. 新增「伸展測試」，選完成即可勾選，記錄一次後應打勾。同日不應重複建立完成紀錄。
6. 開活動紀錄，確認實際完成時間、推算的分鐘時段與送出時間分開顯示，排序依實際完成時間。
7. 電腦和手機開同一份預覽，分別登入同一個帳號。手機完成一筆後，電腦重新整理應看到相同設定、活動和進度；目前不包含即時推送更新。
8. 登出換另一個帳號，不能看到第一個帳號的私人習慣與活動；再登入原帳號，原紀錄應仍在。
9. 確認手機沒有橫向捲動，貓咪和原本配色保留。發生錯誤時留下操作步驟及錯誤文字，勿分享驗證 token、密碼或完整信件連結。

完成後由負責人檢查本 PR，再自行按 Merge。正式部署 Ready 後改從 https://slow-days-companion.vercel.app 測試。

## 資料保存範圍

- 公開入口固定使用 createAccountCloudService；不提供網址參數切回本機，也不會在雲端錯誤時回退到本機或假造進度。
- 習慣用 A 的 save_habit_settings；每日進度、活動清單及記錄使用 C 的 list_daily_progress、list_activities、record_activity。
- 暱稱／個人資料頁仍沿用 main 的 B 版本；D #4 的正式 profiles 寫入修正尚未包含於本分支。習慣頁的活動日期使用 profiles.timezone，與 C 伺服器一致。測試本次功能時以習慣頁顯示的帳號時區為準；修改個人資料時區應待 D 的資料表串接完成後另驗收。
- 原有本機 key（包括每帳號的本機習慣與活動）保持原樣。不自動匯入、不刪除，也不在雲端顯示「重設本機測試資料」。舊的 reset=week3-overlap 連結不能刪雲端資料。
- 本次不新增雲端資料刪除按鈕；測試資料清理由負責人與 C 依需求另行處理。請使用易辨識的測試習慣名稱。
- 不使用約一萬筆 seed 資料的假帳號登入；它們沒有可登入密碼。

## 共用程式與 D／C 對接

account-workspace 的 createService 現在可非同步載入。載入結果若已過期會 dispose，換帳號／登出時會 abort 舊服務的查詢及寫入；Supabase service 在每次操作前確認驗證的帳號 ID。這些措施不取代伺服器端 RLS 與 RPC auth.uid() 驗證。

account-cloud-service 只讀本人 profiles 的 id、timezone，沿用唯一的 getSharedSupabaseClient，不使用 user_metadata 決定權限或雲端日期。個人資料缺失、時區錯誤或連線失敗會顯示重試，不偷偷改用另一份資料。

C 的 createActivityApi 新增選用的 signal 參數供請求取消，既有 API 呼叫方式仍相容，C 的商業規則與 SQL 未修改。活動小記 maxlength 在雲端是 300，符合 C 契約；本機元件測試仍維持既有 600 字規格。

D #4 也修改 account-workspace。後續整合時需保留雲端 createService、非同步結果檢查及舊服務 dispose，不要用舊的本機入口覆蓋；日記 migration 與其驗收維持獨立。

## 驗證與實際限制

```sh
cd frontend
npm ci
npm run check
npm test
npm run build
npm run test:browser
npm run test:integration
npm run test:cloud
```

三組瀏覽器測試各自用 5173，需依序執行。系統安裝 Chromium 時可設 PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium；QA_BASE_URL 可指向本機 dist 靜態伺服器。

- test:browser 為原 A 畫面的隔離本機元件回歸測試；只在 Playwright 攔截 HTML／模組建立測試 harness，不會發布本機切換入口。
- test:integration 使用真正 SDK 配合模擬 Auth／REST，驗證帳號與頁面流程。test:cloud 使用共享的 HTTP 契約 fixture，驗證兩個獨立瀏覽器讀同一個帳號、另一帳號隔離、雲端錯誤、沒有本機 fallback 與舊草稿保留。
- HTTP fixture 的商業規則不代表真實資料庫規則通過。C 的 SQL 驗收已由專案負責人另外執行通過；本次唯讀核對 profiles、habits、activity_logs 的 RLS 已啟用，authenticated 具必要讀取權限。
- 自動化不建立真實帳號、不取得使用者密碼、不寫入線上測試者資料。真實登入與跨裝置資料同步仍須由組員在公開預覽用現有帳號實測。
