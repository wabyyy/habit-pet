# A｜12/07–12/13：活動、習慣統計與心情日記

以 main `601d6a6` 為基礎，保留已合併的登入、雲端習慣打卡與小夥伴。這次直接接 C #13 的統計與 D #4 的日記 API，不修改資料庫結構、RLS、SQL、Auth URL 或既有寵物規則。

## 畫面與資料來源

### 活動時間軸

入口「活動紀錄」，或從某個習慣的統計卡點「查看活動時間軸」。沿用 `list_activities`，依實際完成時間由新到舊排列；保留分鐘型的活動起訖、補登標記及獨立的送出時間。可切指定日期／全部，並按習慣篩選；歷史活動保留快照名稱，停用後仍可出現在篩選選項。

### 每個習慣的統計

入口「習慣統計」，直接顯示 C `list_habit_stats` 的 `currentStreak`、`completedDays`、`totalQuantity` 及單位，另附最長連續天數。總覽「有達標的日子」使用 C 的跨習慣日期去重數，不把各習慣天數直接相加。分鐘、頁數、次數等單位分開顯示，不加成一個不明總量。

統計日期由 API 回傳，依帳號時區計算；連續達標遵守 C 的排程日規則，今天未完成不立即中斷。變更目標、單位或排程時，歷史有效量按 C 規則重新判斷。讀取失敗顯示錯誤及重新讀取，不能當成零。統計的習慣查詢不要求每日進度先成功（`includeProgress: false`）；既有呼叫預設仍包含每日進度。

### 心情日記

入口「心情日記」，可以新增、選擇清單查看、修改同一篇日記。沿用 D 的 `listJournals`／`createJournal`／`updateJournal`，同一天可有多篇；修改按日記 ID 進行。新增提供開心、平靜、有點累，舊日記的其他心情會保留，修改內容不會默默改掉心情值。

日期是日記日期，不捏造後端沒有提供的送出時間。心情 1–32、內容 1–5000 個 Unicode 字元，沿用 D 的規則。清單每次讀 50 篇，支援載入更多和按日期篩選；不將第一頁數量稱作全部篇數。

草稿只在目前工作區記憶體，不寫 localStorage、sessionStorage、URL 或日誌。未儲存離開會確認；儲存已知失敗時保留草稿。收不到新增／修改回應時不自動重送：鎖住這份草稿，先查最新日記，讓使用者確認相同內容或明確決定繼續編輯。成功結果先確認，再顯示已保存。

## 身分與服務相容性

- 共用原本的 Supabase client、session、Profile 時區及 `startAccountWorkspace`。
- 日記 factory 新增可選 `expectedUserId`、`signal`；每次讀寫前檢查仍是綁定本人，登出或換帳號取消查詢。原本 `getJournalService()` 與無 options 的呼叫方式仍可用。
- `listJournals` 新增可選 offset／limit（1–100）；不傳分頁參數時保留 D 原行為。
- 純日記驗證移到 `domain/journals.js`，原 service 仍重新匯出 `JournalError`、`normalizeJournal`。畫面不必為了驗證文字而載入 SDK，也保留既有本機元件測試入口。
- 統計每次請求前核對本人，取消後的延遲結果不能回填。前端不指定統計 owner，也不自行計算達標天數。
- 日記按本人 user ID 過濾、寫入 owner 從已驗證使用者取得；修改只送日期、心情、內容，不能從表單更改 owner。延遲結果在工作區卸載後不重建畫面。

D 目前沒有日記 request ID 或編輯版本欄位，因此不宣稱跨裝置同時修改有版本鎖。這版避免自動重送新增；要提供完整的後端去重或衝突檢查，需要 D 後續提供對應合約。這次沒有新增這些資料庫欄位。

## 程式碼分類

| 檔案 | 用途 |
| --- | --- |
| `frontend/src/habit-app.js` | 六個導覽入口、各頁載入與卸載 |
| `frontend/src/pages/activities-page.js` | 真實時間軸、日期及習慣篩選 |
| `frontend/src/pages/habit-stats-page.js` | 每習慣統計卡與時間軸入口 |
| `frontend/src/pages/journals-page.js` | 日記狀態、讀取、編輯、儲存與草稿生命週期 |
| `frontend/src/pages/journal-views.js` | 清單、唯讀內文、日期與心情表單 |
| `frontend/src/domain/journals.js` | D 原有的純驗證及錯誤型別 |
| `frontend/src/services/habit-stats-service.js` | 綁定帳號的 C 統計合約 |
| `frontend/src/services/journal-service.js` | 沿用 D 日記服務，補可選取消、綁定帳號及分頁 |
| `frontend/src/styles/stats-journals.css` | 原有奶油白／鼠尾草綠風格、統計與日記、手機六格導覽 |

## 給一位組員的驗收

使用已驗證的測試帳號即可，先測本 PR Preview。新預覽網域的註冊驗證信／重設密碼回跳不在本次範圍。

1. 記一筆活動，進「習慣統計」確認每項天數與單位；點該習慣的時間軸，查看日期篩選、實際完成／活動時段與送出時間。補登以前的日期時，統計應按 C 的規則更新。
2. 新增一篇有日期、心情與內容的日記，重新整理或換裝置用同帳號讀回，再修改並確認仍是同一篇。取消未儲存修改時保留原本內容。
3. 手機看統計卡、日記心情選項與篩選列是否正常；換另一帳號時，不應看到前一帳號的日記。只有一個帳號時，先完成前兩項及手機檢查。

## 驗證

每日全數達標動畫、合併天數規則及新增驗收，另見 [每日全數達標動畫](DAILY_COMPLETION.md)。加入動畫後，整體更新為 102 項 Node 測試與六組瀏覽器檢查通過。

```sh
cd frontend
npm run check
npm test
npm run build
npm run test:integration
npm run test:cloud
npm run test:browser
npm run test:pets
npm run test:stats-journals
npm run test:celebration
```

102 項 Node 測試及六組瀏覽器檢查通過。檢查包含 C 伺服器統計與小數單位、活動時間排序及篩選、日記新增／查看／修改、重新整理及另一瀏覽器讀回、兩帳號、失敗保留草稿、回應遺失查核、舊心情保留、5000 字限制、55 篇分頁、登出取消、XSS 轉義及 320–1440px。

瀏覽器使用實際 Supabase SDK 與 HTTP Auth／REST fixtures，沒有建立真實帳號、寄送郵件或寫入正式日記。正式 Supabase 僅唯讀確認統計 RPC 存在、journals RLS 啟用及登入者 SELECT／INSERT／UPDATE 權限；不代替 C／D 真實資料庫交易和 RLS 測試。實機 iOS／Android 由組員使用 Preview 確認。本次未執行 migration、seed 或資料清除。
