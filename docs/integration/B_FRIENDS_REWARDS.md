# B 好友與飼料提示：PR #17 整合驗收

## 整合內容

在 B 原分支合併最新 `main`（含 D #12、C #18/#19、A #20），人工整合首頁、HTML 樣式載入、帳號雲端服務與共用 CSS 的四個衝突。保留 A 的六個入口及功能，增加「好友」入口；手機七個入口分成兩列。

- 好友頁沿用 B 的內嵌介面與新增好友彈窗，使用 D `friendship-service.js` 的查碼、邀請、接受／拒絕、移除、暱稱查詢。好友頁不依賴 C 每日進度成功才可載入。
- D #12 已在 main，拒絕後重新邀請使用新的關係 ID；原 PR 的缺少 service 與拒絕後無法重邀問題，不再列為待整合。
- 暱稱保留 HTML 轉義；好友清單與查碼的延遲回應不覆蓋較新的查詢。離頁或登出取消好友查詢，關閉並移除彈窗。
- 飼料提示保留 B 原樣式，只在活動儲存前確認未領、儲存後讀到真實新獎勵時顯示。金額讀取本人 `food_transactions`，不硬寫獎勵數量，也不由瀏覽器新增交易。
- 飼料讀取失敗不能阻擋打卡，不能把未知當成 0，已存成功的活動也不能被提示成儲存失敗。同日追加活動或重複打卡不重播舊獎勵。
- 單一習慣獎勵先顯示，關閉後才播放 A 的全數達標圓球動畫。兩個 modal 不疊在一起；選擇前往小夥伴或登出後，不繼續開啟舊工作區的動畫。
- 補登獎勵提示顯示活動歸屬日期；原統計、日記草稿、休息日、跨日刷新、手繪貓狗素材與互動維持。

## 給使用者的 Preview 測試

請從 PR #17 的最新 **Vercel Preview** 進入主網站，以既有已驗證帳號登入，不需要重跑 SQL 或重新註冊。

1. **好友**：你與一位組員各用自己的帳號。進「好友」取得各自好友碼，新增對方；對方接受後，兩邊「更新清單」，確認都有對方暱稱。重新整理後再確認。
2. **拒絕及重邀**：測試帳號拒絕一次邀請，發送者更新清單，再邀請同一人，應能成功。也可接受後移除、再邀請；移除會真的改變測試帳號的好友關係。
3. **飼料提示**：建立一個今天有排程的新測試習慣，完成並打卡；應顯示這個習慣及實際拿到的飼料數量。若本日所有習慣也完成，收下飼料後才出現原本的全數達標動畫。不要用今天早已領過獎勵的習慣判斷提示有沒有成功。
4. **原功能**：查看統計、活動紀錄、新增／修改一篇測試日記，並開小夥伴，確認入口及操作仍正常。手機檢查七個入口、好友碼及彈窗沒有橫向溢出。

測試會依原有規則寫入自己帳號的好友、習慣、活動及日記，並由後端判斷飼料獎勵。這個 PR 的好友畫面目前管理好友與邀請；好友拜訪／餵食寵物畫面另依 B/D 後續工作串接，不會因 C API 檔案已合併就自動產生。

## 自動驗證

在 `frontend/`：

```sh
npm run check
npm test
npm run build
npm run test:friends
npm run test:integration
npm run test:cloud
npm run test:browser
npm run test:pets
npm run test:stats-journals
npm run test:celebration
npm run test:history-boundaries
```

116 項單元測試通過。新增好友瀏覽器測試使用實際 Supabase SDK、兩個獨立瀏覽器帳號與 HTTP fixtures：涵蓋查碼／邀請／接受／拒絕／移除／重新邀請、暱稱重新讀取與轉義、失敗重試、舊查碼結果、離頁與登出清理；另驗證伺服器回傳 13 份飼料、追加活動不重複提示、獎勵查詢失敗仍保留活動、兩個動畫不疊加，及 320／390／768／1440px。其餘七組既有瀏覽器回歸亦通過。

這些瀏覽器測試不使用真實帳號、不寄信、不寫入正式 Supabase，不代替 D/C 的資料庫交易及 RLS 測試；正式整合仍由上述兩帳號 Preview 驗收確認。這次沒有執行 migration、seed、改 Auth URL 或更動獎勵規則。

## 程式分類

| 檔案 | 用途 |
| --- | --- |
| `frontend/src/habit-app.js` | 保留 A 頁面生命週期，掛載好友頁及依序顯示兩種成就 |
| `frontend/src/pages/friend-panel.js` | B 內嵌好友畫面、彈窗及查詢取消 |
| `frontend/src/pages/friend-invite-page.js`、`friend-preview.html` | B 原獨立好友測試入口，仍可建置 |
| `frontend/src/services/account-cloud-service.js` | 讀取本人實際已入帳的習慣獎勵 |
| `frontend/src/components/habit-reward-dialog.js` | B 飼料提示、日期及關閉／卸載通知 |
| `frontend/src/styles/friend-panel.css`、`habit-reward.css` | B 好友及飼料提示樣式，手機七格導覽 |
| `frontend/tests/browser/friends-integration.e2e.mjs` | 主網站兩帳號好友與獎勵整合驗證 |
