# 登入與小夥伴介面整合

這次將已確認的奶油白、鼠尾草綠、嫩芽腳印 Logo、睡貓登入場景與貓狗寵物畫面接入實際網站。從首頁的「小夥伴」可進入寵物頁，並可返回今日習慣與個人資料。

> 最新資料串接以 [小夥伴雲端串接](CLOUD_PETS.md) 為準：已接 C #13，舊展示資料保留。下列視覺與動畫設計沿用。

## 功能與資料範圍

- 登入頁仍使用 B 的表單 ID、欄位名稱與既有 `auth.js`。註冊、信箱驗證、密碼重設、條款與隱私權流程沿用既有 Auth service，本次沒有更改回跳網址邏輯或 Supabase 設定。
- 習慣及活動仍走 A＋C 已整合的雲端 API，本次沒有修改 API、SQL、RLS、資料表或 ERD。
- 保留 B 的貓狗選擇、領養時 1–20 字命名、三種手動表情與三階段預覽。雲端領養、飼料、餵食與成長現已使用 C #13 的 API；成長門檻由伺服器回傳。
- 保留摸摸、餵食與獨立的狗狗反應。貓會瞇眼蹭蹭，狗會開心抬前腳。餵食先保持原姿勢靠近固定的側邊飯碗，停下後才低頭，再抬頭返回。狗另外使用站立靠近及吃飽開心的姿勢。
- 表情仍可手動選擇「開心／平常／想睡覺」，互動完成會回到所選表情；平常狀態會間歇張望、伸展、打盹。這是前端呈現，不是飢餓或疲勞計算。
- 餵食先呼叫 C API，成功後才播放動畫，再顯示伺服器的飼料與成長結果；已移除展示用加經驗、補飼料及清除工具。
- 已同步 main 中合併的 D PR #4（main `5ffe8a9`），保留個人資料的 `profiles` 同步與日記 API，並沿用 D 的登入生命週期與測試。`user_consents` 仍待串接；本次只整合既有程式，未執行資料庫變更。

## 登入與舊展示資料

寵物入口 `/pet-preview.html` 現在沿用既有 `startAccountWorkspace` 驗證登入。未登入先到登入頁；跨分頁登出或換帳號會卸載寵物頁與動畫。

寵物現已改為雲端儲存。舊的全域及依帳號區隔展示鍵均原樣保留，不自動上傳或換成真實經驗。表情與選中寵物仍為裝置顯示偏好。多隻雲端寵物可切換；改名／刪除需後端另補 API。詳見 [小夥伴雲端串接](CLOUD_PETS.md)。

## 程式碼分類與後續串接

| 路徑 | 用途 |
| --- | --- |
| `frontend/src/pages/login-page.js` | 已確認的新登入視覺；保留原本表單合約 |
| `frontend/src/components/brand-ui.js` | Logo、頁首、登入插畫場景 |
| `frontend/src/components/motion-settings.js` | 動畫暫停、裝置減少動態設定、密碼顯示切換 |
| `frontend/src/pages/pet-select-page.js` | 雲端讀取、領養、餵食、重試與畫面生命週期 |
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

## 組員驗收與驗證

最新操作步驟、80 項 Node 測試及四組瀏覽器檢查的範圍與限制，見 [小夥伴雲端串接](CLOUD_PETS.md)。HTTP fixtures 不代替真實資料庫交易、RLS 或實機手機驗收。
