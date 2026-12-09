# 登入與小夥伴介面整合

這次將已確認的奶油白、鼠尾草綠、嫩芽腳印 Logo、睡貓登入場景與貓狗寵物畫面接入實際網站。從首頁的「小夥伴」可進入寵物頁，並可返回今日習慣與個人資料。

## 功能與資料範圍

- 登入頁仍使用 B 的表單 ID、欄位名稱與既有 `auth.js`。註冊、信箱驗證、密碼重設、條款與隱私權流程沿用既有 Auth service，本次沒有更改回跳網址邏輯或 Supabase 設定。
- 習慣及活動仍走 A＋C 已整合的雲端 API，本次沒有修改 API、SQL、RLS、資料表或 ERD。
- 寵物仍保留 B 的貓狗選擇、領養、1–20 字命名、三種手動表情、三階段預覽、展示經驗增加／重設、重新領養及本機保存。每級 100 EXP；Lv. 3 成長期、Lv. 5 成年，仍是 B 的展示規則，並非 C 最終成長規則。
- 新增摸摸、展示餵食、改名與獨立的狗狗反應。貓會瞇眼蹭蹭，狗會開心抬前腳。餵食先保持原姿勢靠近固定的側邊飯碗，停下後才低頭，再抬頭返回。狗另外使用站立靠近及吃飽開心的姿勢。
- 表情仍可手動選擇「開心／平常／想睡覺」，互動完成會回到所選表情；平常狀態會間歇張望、伸展、打盹。這是前端呈現，不是飢餓或疲勞計算。
- 展示餵食只消耗本機展示飼料、增加 B 的 25 EXP；不呼叫正式獎勵或餵食交易，不改帳號真正的飼料。頁面會明確標示展示模式。C 提供正式 API 後，應先以後端成功結果更新資料，再呼叫動畫。
- 已同步 main 中合併的 D PR #4（main `5ffe8a9`），保留個人資料的 `profiles` 同步與日記 API，並沿用 D 的登入生命週期與測試。`user_consents` 仍待串接；本次只整合既有程式，未執行資料庫變更。

## 登入與舊展示資料

寵物入口 `/pet-preview.html` 現在沿用既有 `startAccountWorkspace` 驗證登入。未登入先到登入頁；跨分頁登出或換帳號會卸載寵物頁與動畫。

寵物尚未改為雲端儲存。為避免同瀏覽器的帳號互相看到展示寵物，新的資料鍵為：

```text
habit-pet-b-pet-demo-v1:user:<已驗證的 Auth user ID>
```

B 原本的 `habit-pet-b-pet-demo-v1` 不會刪除，也不會自動歸到任何帳號。若舊資料存在而該帳號還沒有展示寵物，選擇頁會出現「匯入舊版展示寵物」，由使用者明確選擇複製。重新領養只清除目前帳號的展示鍵。

這項帳號區隔是瀏覽器展示資料的整理，並非伺服器權限保護；真實寵物資料仍須由 C 的 API 與 RLS 管理。

## 程式碼分類與後續串接

| 路徑 | 用途 |
| --- | --- |
| `frontend/src/pages/login-page.js` | 已確認的新登入視覺；保留原本表單合約 |
| `frontend/src/components/brand-ui.js` | Logo、頁首、登入插畫場景 |
| `frontend/src/components/motion-settings.js` | 動畫暫停、裝置減少動態設定、密碼顯示切換 |
| `frontend/src/pages/pet-select-page.js` | B 的寵物狀態、驗證、本機保存與事件流程 |
| `frontend/src/pages/pet-views.js` | 選擇、命名、主畫面的 HTML |
| `frontend/src/components/companion-art.js` | 共用插畫與依種類／階段／姿勢顯示素材 |
| `frontend/src/components/companion-profile.js` | 各種類圖集、完整裁切範圍、動作時序與定位 |
| `frontend/src/components/companion-motion.js` | 共用動作流程，不修改飼料或經驗 |
| `frontend/src/components/pet-scene.js` | 畫面定位與動作生命週期，離頁時取消計時 |
| `frontend/src/assets/companions/` | 已確認的貓狗原創圖集；B 原素材亦保留 |
| `frontend/src/styles/cozy-common.css` | 共用品牌與控制項 |
| `frontend/src/styles/cozy-login.css` | 登入場景與表單樣式 |
| `frontend/src/styles/pet.css` | 寵物各流程與響應式畫面 |
| `frontend/src/styles/companion-motion.css` | 共用地面基準及貓狗動作差異 |

新增寵物時提供相同的階段與姿勢設定即可共用流程，不需為了顯示動畫新增資料庫實體。裁切範圍應包住完整角色，不能單純依格線切圖，避免成年耳尖超出格線而被裁掉。

## 組員驗收

使用已完成信箱驗證的測試帳號登入整合 Preview。新 Preview 主機若尚未加入 Supabase Redirect URLs，驗證／重設郵件的回跳不算已設定；正式網站既有路徑未改。

1. 開啟首頁，確認登入頁是新設計，帳密可輸入、顯示密碼可切換。登入後仍能新增習慣、打卡及查看活動。
2. 從「小夥伴」選貓或狗，取名字並領養，重新整理確認仍存在。若有舊版寵物，先測試手動匯入且舊資料仍保留。
3. 切換三種表情與三階段外觀，確認頭、耳、尾與腳掌完整；預覽其他階段會標明外觀預覽。
4. 摸摸貓狗，確認反應不同。點展示餵食，確認先靠近再低頭；碗固定，連點只計一次展示飼料與經驗。可在「展示工具」補充展示飼料或測試升級。
5. 開另一分頁登出，原寵物頁應清空並返回登入。換乙帳號不會自動顯示甲的寵物；甲再次登入仍可讀回自己的本機展示寵物。
6. 手機、電腦各試一次，確認登入、領養與餵食控制項可操作；按暫停動畫後操作仍能完成。

## 已執行的自動驗證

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

各瀏覽器腳本預設使用 5173，依序執行。若使用已建置的靜態測試站，可設定 `QA_BASE_URL`。Linux 環境若使用系統 Chromium，可另設 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium`。

同步 main `5ffe8a9` 後，67 項 Node 測試、語法檢查、建置與四組瀏覽器驗證均通過，包含 D 的個人資料讀寫與日記 service 測試。瀏覽器使用實際 SDK 及受控 Auth／REST HTTP fixtures，寵物使用真實本機儲存；覆蓋帳號隔離、舊資料匯入、表情、貓狗動作、階段、連點、取消與 320–1440px 排版。沒有建立真實帳號、寄送驗證信或寫入正式資料庫；此結果不能代替 SMTP、正式寵物交易或 RLS 線上驗收。
