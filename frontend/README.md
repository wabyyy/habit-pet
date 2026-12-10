# 慢慢日常｜習慣、登入與小夥伴整合

此分支已整合 A 的 #5 與 B 的 #6，詳細流程、帳號本機資料範圍及驗證信設定請看 [整合說明](../docs/integration/AB_PREVIEW.md)。沿用核可的奶油白、鼠尾草綠與手繪風格，保留手機版貓咪上方文字的位置。

本分支的入口、資料範圍、組員測試步驟與 D 待對接事項，以 [雲端習慣測試說明](../docs/integration/CLOUD_HABITS.md) 為準。下方保留既有交接背景。

最新小夥伴已串接 C #13 的雲端領養、飼料與餵食 API；資料範圍及組員驗收步驟見 [小夥伴雲端串接](../docs/integration/CLOUD_PETS.md)。原有登入與貓狗視覺說明見 [介面整合說明](../docs/integration/COZY_UI.md)。

本週新增「習慣統計」與「心情日記」入口；活動時間軸可依習慣篩選。日期、心情、內容與統計均使用帳號雲端資料，完整資料範圍與驗收見 [A 本週串接說明](../docs/a/WEEK4_STATS_JOURNALS.md)。

今日最後一項習慣達標後會顯示手繪圓球成就動畫，依真實紀錄顯示連續天數與完成度；可從「查看今天的成就」重播。詳見 [每日全數達標動畫](../docs/a/DAILY_COMPLETION.md)。

## 目前狀態

- 今日清單、新增／編輯、早中晚、內建圖示、兩種目標與重複日已完成。
- 本分支公開入口已接 C 的雲端習慣與活動，其他裝置重新整理可讀取；舊本機資料保留。
- Supabase 資料表與既有套用記錄見 `../supabase/CHANGE_REVIEW.md`；本次只使用既有 API，不調整 schema。
- 正式資料庫 SQL 已經使用者明確同意後套用，並以交易回滾驗證本人儲存、重送去重、版本衝突、跨帳號隔離及匿名拒絕。請閱讀 `../supabase/CHANGE_REVIEW.md`，勿重複執行該 migration。
- A／B 登入、C 雲端習慣與活動、D 個人資料與日記共用一個 Supabase client。暱稱與時區寫回本人 `public.profiles`，好友碼唯讀，Email 從 Auth 取得。user_consents 仍待串接。
- 小夥伴入口為 `pet-preview.html`，沿用共用登入 session，讀取帳號的雲端寵物；舊展示資料保留且不自動轉換為雲端進度。
- Vercel 專案已建立，由 A 的帳號管理；部署網址為 https://slow-days-companion.vercel.app 。發布與更新方式見 `../docs/a/DEPLOYMENT.md`。驗證信與密碼重設回跳路徑仍待 B／D 確認。

## 資料夾分類

| 路徑              | 內容／負責人                                               |
| ----------------- | ---------------------------------------------------------- |
| `src/pages/`      | 今日與習慣設定畫面，A                                      |
| `src/components/` | 習慣列、設定表單、共用插畫，A／B 可共用                    |
| `src/styles/`     | 基礎、版面、今日、設定、表單、手機版分開保存               |
| `src/assets/`     | 原創睡貓 PNG、網站標記                                     |
| `src/domain/`     | 習慣資料格式、目標與日期驗證                               |
| `src/services/`   | 本機儲存、Supabase adapter、client 與型別介面；C／D 串接點 |
| `src/config/`     | 專案 API URL、可公開的 publishable key；沒有管理金鑰       |
| `src/utils/`      | 共用文字轉義與顯示工具                                     |
| `../supabase/`    | 已套用 SQL 與影響範圍，供 C／D 串接                        |
| `../docs/a/`      | 串接說明、目前同步狀態、前端網址對齊事項                   |
| `tests/`          | 本機邏輯、adapter 與畫面輸出合約測試                       |
| `scripts/`        | 開發、檢查與打包工具                                       |

`src/habit-app.js` 只處理畫面掛載、事件與狀態；各畫面的 HTML 與表單已拆到 pages／components。

## 在自己的電腦執行

使用目前支援的 Node.js 版本後：

```sh
npm ci
npm run dev
```

預設網址：`http://localhost:5173`。每位組員的 localhost 都是自己的電腦。

```sh
npm run check
npm test
npm run build
```

`dist/` 是自動產生的網站發布檔，直接修改 src，再重新 build。`npm run format` 可整理排版。

## 與其他組員合併

請先共用一份程式庫、頁面導覽及 B／D 的登入狀態，再把 A 模組掛進容器。範例在 `../docs/a/INTEGRATION.md`；不要把 A、B 各自部署的網站當成已合併完成。

小組程式碼統一放在 https://github.com/wabyyy/habit-pet ，Google Drive 不再更新。依主 README 的分支與 PR 流程合併；網站使用者資料仍需透過登入與 Supabase 服務串接。
