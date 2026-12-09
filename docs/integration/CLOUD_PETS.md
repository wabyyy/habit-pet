# 小夥伴雲端串接

以 main `83ffc4e`（已合併 #4、#11、#13）為基礎，把既有小夥伴畫面接上 C 的 `createPetApi(sharedClient)`。保持已確認的登入、貓狗素材、摸摸與先靠近固定飯碗再低頭的動畫；本次不變更資料表、SQL、RLS 或 Auth 設定。

## 現在的操作與資料

- 登入後透過 `get_pet_overview` 讀取本人的寵物、飼料餘額及規則。沒有雲端寵物時才顯示領養；以 `adopt_pet` 送出種類、名字與 request ID。
- 餵食透過 `feed_pet` 完成；由 C 決定扣款、經驗、等級與成長階段。前端收到成功結果後才播放吃飯動畫，結束後顯示新的成長狀態。API 失敗時不播放成功動畫，也不在本機增加經驗。
- 同一次領養／餵食連點只送一次；送出結果不明時，在目前頁面重試會沿用同一個 request ID。未知結果的領養名稱會鎖住，避免把重試改成另一筆領養。
- 重新整理、切回分頁、按「重新讀取」，會重新查詢雲端。其他同帳號分頁完成領養／餵食時，以不含業務資料的本機通知要求更新。
- C 已套用的打卡觸發器負責在排程日首次達標時發飼料。回到小夥伴頁即可讀到新的餘額；不另外從前端發獎勵。預設為達標 +10、每次餵食 −20 / +15 EXP，但畫面和成長條均使用伺服器回傳值。
- 多隻寵物可在「我的小夥伴」選單切換；「再領養一位」會新增雲端寵物，保留原有寵物。
- 表情、選中的寵物只是依帳號區隔的裝置顯示偏好。三階段按鈕是外觀預覽，不修改實際等級；預覽其他階段時須先返回目前外觀才能餵食。

## 登入、舊資料與尚未提供的功能

`pet.js` 沿用既有 `startAccountWorkspace`。`pet-cloud-service.js` 每次讀寫前以 SDK `auth.getUser()` 驗證仍為建立工作區時的本人；換帳號或登出後取消請求、卸載動畫，延遲結果不會還原私人畫面。不傳送 user ID、飼料量、經驗或達標結果給寫入 RPC。

舊展示鍵 `habit-pet-b-pet-demo-v1`、`habit-pet-b-pet-demo-v1:user:<id>` 保留原樣，不作為雲端寵物或已賺經驗的來源。首次使用且雲端沒有寵物時，需要重新領養；原展示進度不會轉成真實獎勵。新版只在 `habit-pet:appearance:v1:user:<id>` 保存表情與選中寵物 ID，不快取寵物名字、餘額或成長資料。

C #13 目前提供領養、查詢和餵食，尚無改名／刪除 API；本頁保留領養時取名，改名與棄養需後端另補安全入口。已移除展示用加經驗、重設經驗、補飼料及清除寵物工具。好友餵食及連續達標統計畫面不在本次串接範圍。

## 程式分類

| 檔案 | 用途 |
| --- | --- |
| `frontend/src/pet.js` | 共用登入工作區，掛載雲端小夥伴 |
| `frontend/src/services/c-pet-api.js` | 沿用 C 的 RPC 合約，本次不修改 |
| `frontend/src/services/pet-cloud-service.js` | 本人驗證、取消生命週期及回傳格式檢查 |
| `frontend/src/domain/pets.js` | 貓狗、階段與表情的顯示字典 |
| `frontend/src/pages/pet-select-page.js` | 讀取、領養、切換、餵食、重試與畫面生命週期 |
| `frontend/src/pages/pet-views.js` | HTML、飼料與成長條，保留原有場景 |
| `frontend/src/components/pet-scene.js`、`companion-motion.js` | 沿用動畫，不管理飼料或經驗 |
| `frontend/tests/pet-cloud-service.test.mjs` | 帳號綁定、登出取消、回傳規則與失敗處理 |
| `frontend/tests/browser/pet-fixture.mjs` | 僅供測試的 HTTP 寵物合約，阻擋真實 Supabase 請求 |

## 給一位組員的線上驗收

用已完成信箱驗證的測試帳號，先測 Preview；新預覽網域的註冊／重設密碼信件不在本次驗收範圍。

1. 進「小夥伴」，領養並命名，重新整理或在另一台裝置用同帳號登入，確認可讀到同一隻及相同經驗。原本已有雲端寵物的帳號應直接看到牠。
2. 飼料足夠時餵一次，確認只扣畫面標示的飼料、增加伺服器規則的經驗，先走近、停下、低頭再回原位；重新整理後數字仍相同。飼料不足時按鈕不可餵，依畫面說明完成習慣取得飼料。
3. 手機查看貓狗及三階段外觀是否完整，試摸摸、切表情與暫停動畫。外觀預覽不會讓真實等級改變。

## 已執行的檢查與限制

```sh
cd frontend
npm run check
npm test
npm run build
npm run test:integration
npm run test:cloud
npm run test:browser
npm run test:pets
```

80 項 Node 測試、語法檢查、建置及四組瀏覽器檢查。新版寵物檢查涵蓋回應遺失重試、連點、伺服器規則與階段、拒絕餵食、不同瀏覽器讀回、兩帳號、讀取失敗不回退展示、登出、舊展示保留、XSS 文字轉義與 320–1440px 排版。

瀏覽器使用實際 Supabase SDK 與 HTTP Auth／REST fixtures，不建立真實帳號、不寄信、不寫入正式寵物資料，不代替 C 的資料庫交易／RLS 驗收。正式 Supabase 僅唯讀確認 API 與規則；未執行 migration、seed、刪除或權限調整。實機 iOS／Android 的操作由組員使用 Preview 確認。
