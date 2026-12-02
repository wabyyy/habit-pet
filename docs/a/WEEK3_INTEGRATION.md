# A｜11/30–12/06 活動與每日打卡

## 已完成與界線

A 已完成兩種目標的活動輸入、每日進度、達標顯示、補登與活動時間軸，沿用奶油色／鼠尾草綠及原本的趴睡貓素材。預設入口仍為本機模式；活動與設定只保存在同一瀏覽器、同一網站來源，換手機或網址不會同步。

2026/12/02 檢查共用專案時，Supabase 有 activity_logs、habit_checkins，但沒有這兩表的讀寫政策，也沒有活動提交／每日狀態 RPC；GitHub main 尚無 C 活動 API 或 B 登入頁。因此本次不寫入真實活動、不新增 SQL、不修改 C/D 的 RLS、Auth 或 D 的日記 PR。下列是 **交給 C 對接的前端契約**，不代表這些後端函式已存在。

## 使用方式

1. 今日習慣保留早上、中午、晚上。點習慣名稱或右側圓鈕，開啟活動表單。
2. 勾選型：確認實際活動時間，按「完成並打勾」。同一習慣、同一天只記一次。
3. 數量型：輸入這次的量，例如 25 分鐘，下一次再記 35 分鐘，即為 60/60；超過目標仍保留實際量。
4. 實際活動時間明確定義為「實際完成時間」。分鐘型（minute／min）的開始時刻 = occurredAt − quantity 分鐘，同一習慣的兩段時段不可重疊，首尾相接允許。檢查涵蓋完成日期不同但時段跨午夜的紀錄；其他習慣、頁數、次數與勾選型不套用。表單與時間軸會顯示推算時段，兩筆送出時間仍可以相同。實際時間可補登到習慣建立後、符合排程的日期，不接受未來活動。本週沒有計時器或預約開始時間。
5. 首頁「這天的小腳印」僅顯示所選日期按實際時間排序的最近 3 筆，旁邊標示「最近 N 筆／共 M 筆」；點查看活動紀錄可看完整資料。活動頁可看指定日期／全部紀錄，以實際時間由新到舊排序。每筆另列送出時間，跨日補登會標記「補登」。
6. 頁尾的「重設本機測試資料」只覆寫這個網站來源的 slow-days:a-week2:v1，恢復 4 個示範習慣與 0 筆活動，並更換習慣 ID 避免舊分頁表單寫回；不清除其他 localStorage、Supabase 帳號或日記。?reset=week3-overlap 只開啟同一個重設視窗，需按「恢復示範資料」才會重設，之後重新整理不會自動再重設。
7. 本週不提供活動修改、取消、飼料獎勵、累積連續天數或日記。

## 檔案分工

| 路徑（frontend/ 下） | 用途 |
| --- | --- |
| src/domain/activities.js | 活動輸入驗證、帳號時區轉換、每日量加總與排序 |
| src/components/activity-editor.js | 共用活動表單、預計累積量與完成提示 |
| src/pages/activities-page.js | 日期篩選與時間軸；今日頁也共用時間軸 |
| src/services/local-habit-service.js | 本機活動紀錄、去重、舊版資料升級 |
| src/services/supabase-habit-service.js | B/D 共用登入 client + C activityApi 注入入口 |
| src/services/contracts.d.ts | 習慣、活動及 ActivityApi 型別 |
| src/styles/activities.css | 新頁面樣式；不改貓素材與既有手機 caption 位置 |
| tests/activities.test.mjs、tests/browser/checkins.e2e.mjs | 活動邏輯與瀏覽器驗收 |

共用檔案有 habit-app.js（掛載／導覽／表單事件）、habit-row.js、today-page.js、styles.css 及 service 契約；B 合併登入頁時要保留這些功能。沿用既有套件與建置方式，額外加入固定版本 Playwright 作開發驗收。

## 給 C 的介面

B/D 在取得經驗證的登入使用者與 profiles 時區後，使用同一個 Supabase client 建立：

```js
const service = createSupabaseHabitService(sharedClient, {
  timezone: profileTimezone,
  activityApi, // C 實作下列三個非同步方法後才注入
});
const unmount = mountHabitApp(container, { service });
// 登出／切換帳號前呼叫 unmount，再用新帳號的 service 掛載。
```

activityApi 的方法由 C 包裝自己的 RPC／端點；A 沒有預設或猜測 RPC 名稱。不可把缺少 API、RLS 拒絕或網路錯誤當成成功，也不可失敗後自動轉成本機紀錄。

### listDailyProgress({ date })

回傳登入帳號所有啟用習慣在該日的狀態，含尚未記錄的習慣。id 統一字串，數量轉 number。即使當天不排程，也要有對應狀態；前端再依排程顯示。

```json
[
  { "habitId": "7", "value": 60, "isCompleted": true },
  { "habitId": "8", "value": 0, "isCompleted": false }
]
```

雲端的數量與達標結果以 C 回傳為準；A 不在瀏覽器替雲端推算達標或發飼料。沒有 activityApi 時，todayProgress 為 null、畫面顯示「暫未開放」，不虛構 0/60。缺漏狀態或查詢失敗會顯示錯誤。

### 分鐘型時段一致性（C 寫入端需同步實作）

occurredAt 是這筆活動的實際完成時刻。只針對同一登入使用者、同一 habitId 的有效 quantity 紀錄，且 unit 為 minute／min 時檢查：start = occurredAt − quantity × 60 秒，end = occurredAt。與既有紀錄有 start < existingEnd 且 end > existingStart 時，丟 HabitError('ACTIVITY_OVERLAP', 安全的中文說明, 'occurredAt') 並拒絕寫入；前後相接允許。請跨完成日期查詢，避免跨午夜漏檢。頁數／次數、不同習慣及勾選型不受影響。

本機已完成上述規則，失敗不寫入，也不增加進度。雲端目前仍待 C API；C 必須在自己的資料庫寫入交易中，按習慣序列化／鎖定後檢查並儲存，不能只先 SELECT 再分開 INSERT。先處理同一 requestId 的成功重試，再檢查新活動，避免把重試當成與自己重疊。A 的雲端 adapter 保留 requestId，將 C 回傳的 HabitError 顯示在表單；不額外用過期列表擋住成功重試，也不宣稱已有伺服器端保護。本次未改 SQL、RPC 或 RLS。

目前仍是手動輸入分鐘數與完成時間，沒有啟動／停止計時器。新的規則不會自動猜測、改寫或刪掉舊紀錄。要清除本機舊測試資料，可使用上方重設入口。完整計時器與可編輯的開始／結束欄位仍待小組另排。

### recordActivity(input, { requestId, expectedRevision })

```json
{
  "habitId": "7",
  "quantity": 35,
  "occurredAt": "2026-12-02T01:00:00.000Z",
  "notes": "讀完喜歡的一章"
}
```

requestId 是每次開啟表單產生的 UUID，失敗重試沿用同一個；expectedRevision 是開表單時的習慣版本。勾選型 quantity 固定 1，數量型需為正數、最多兩位小數、單次上限 100,000。A 不送 user_id、submitted_at、habit_date、經驗、飼料或達標結果。成功回傳完整 Activity（至少必須有 id 才當成送出確認），前端再重查每日進度與活動。

C 需在單一後端交易中驗證 auth.uid()、習慣所有權、版本與排程，從 habits 決定單位與目標型別；依 profiles 的時區計算 habit_date、以伺服器產生 submitted_at，原子寫入 activity_logs／habit_checkins。同一 user/requestId 重試回傳原活動；相同 key 內容不同應拒絕；勾選型同日防重複，不要用先查再分開新增的非原子流程。資料庫唯一限制與交易仍由 C 實作。本週不加入獎勵規則。

### listActivities({ date? })

省略 date 表示所有日期；有 date 時依 habit_date 篩選。只回傳已登入使用者可見且有效的紀錄，去除 JOIN 造成的重複，不是依 submitted_at 切日期。

```json
[{
  "id": "101",
  "habitId": "7",
  "name": "讀一點喜歡的書",
  "iconId": "book",
  "goalType": "quantity",
  "quantity": 35,
  "unitId": "min",
  "unitLabel": "分鐘",
  "habitDate": "2026-12-02",
  "occurredAt": "2026-12-02T01:00:00.000Z",
  "submittedAt": "2026-12-02T02:10:00.000Z",
  "notes": "讀完喜歡的一章"
}]
```

保存／回傳當時的名稱、圖示、目標型別及單位，讓舊活動不因習慣改名或換單位被改寫。前端同時顯示實際與送出時間。活動頁目前沒有分頁；較多紀錄時由 A/C 擴充游標分頁，不可靜默截掉後仍顯示「全部」。

### 錯誤

可丟 HabitError，包含安全的繁體中文 message、code 與可選 field（habitId、quantity、occurredAt、notes）。例如 CONFLICT、INVALID_QUANTITY、FUTURE_ACTIVITY、NOT_SCHEDULED、ACTIVITY_OVERLAP、REQUEST_CONFLICT、UNAUTHENTICATED。其餘錯誤轉為一般雲端失敗提示；不要把 SQL、金鑰、個資或完整內部回應直接放入 message。

## 本機與歷史規則

- 保留 slow-days:a-week2:v1 這個儲存 key，內部格式升為 version 2，保留原有習慣與建立日期。舊 sampleProgress 的 1 次喝水／25 分鐘閱讀是示意數字，移除後從真實新增的活動計算，不能匯入帳號冒充活動。
- 同一 habitDate、目標型別與單位的有效活動才加總；分鐘不會改標成頁數。名稱、單位與型別快照保留在活動中。
- 目前排程與目標設定作用於歷史日的本機顯示；本週不實作目標版本歷史。雲端歷史目標、改排程／取消活動後如何處理，需 A/C 後續確認，不能視為已完成。
- 跨午夜：看「今天」的人會跟到新一天；自行選的歷史日期保留。若正在填表，不打斷輸入，送出仍依實際活動時間歸屬日期。
- datetime-local 先依帳號時區轉 UTC；不使用瀏覽器所在時區。夏令時間跳過的時刻會拒絕；重複的時刻採可往返驗證的第一個候選，進階 offset 選擇不在本週。
- 本機資料沒有跨裝置同步能力。localStorage 的多步交易不能取代伺服器資料庫鎖與唯一限制。

## 驗收

```bash
cd frontend
npm ci
npm run check
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

可用 PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH 指定已安裝 Chromium；QA_BASE_URL 可測已建置的公開預覽（測試以隔離的測試瀏覽器、固定時間與虛構資料進行）。截圖預設在 /tmp/habit-pet-week3，可用 QA_ARTIFACT_DIR 改位置。

已驗證：25＋35 達標、勾選型同日去重、重試去重、版本衝突、兩位小數、超標保留實際量、錯誤不寫入、舊版升級、單位隔離、補登日期、活動排序、文字跳脫、重新整理保存，以及 320／375／390／768／1440px 排版。瀏覽器設定為 UTC，仍以台灣時間顯示及午夜換日。

雲端真實雙帳號寫入／讀取尚待 C API 與 B 登入合併後再驗收；本次沒有宣稱已完成該項驗收。
