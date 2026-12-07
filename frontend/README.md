# 慢慢日常｜A＋C 雲端習慣整合

此分支已整合 A 的 #5 與 B 的 #6，詳細流程、帳號本機資料範圍及驗證信設定請看 [整合說明](../docs/integration/AB_PREVIEW.md)。沿用核可的奶油白、鼠尾草綠與手繪風格，保留手機版貓咪上方文字的位置。

本分支的入口、資料範圍、組員測試步驟與 D 待對接事項，以 [雲端習慣測試說明](../docs/integration/CLOUD_HABITS.md) 為準。下方保留既有交接背景。

## 目前狀態

- 今日清單、新增／編輯、早中晚、內建圖示、兩種目標與重複日已完成。
- 本分支公開入口已接 C 的雲端習慣與活動，其他裝置重新整理可讀取；舊本機資料保留。
- Supabase 專案與 13 張表已確認，包含 D 新增的 user_consents；雲端 service adapter 已準備。
- 正式資料庫 SQL 已經使用者明確同意後套用，並以交易回滾驗證本人儲存、重送去重、版本衝突、跨帳號隔離及匿名拒絕。請閱讀 `../supabase/CHANGE_REVIEW.md`，勿重複執行該 migration。
- 本分支已接通 A／B 登入與畫面流程，使用同一個 Supabase client；C 的雲端習慣與活動已接入；正式 profiles 寫入、user_consents 與日記仍待 D 整合。
- Vercel 專案已建立，由 A 的帳號管理；部署網址為 https://slow-days-companion.vercel.app 。發布與更新方式見 `../docs/a/DEPLOYMENT.md`。驗證信與密碼重設回跳路徑仍待 B／D 確認。

## D 好友 Service 串接

從 `src/services/friendship-service.js` 匯入 `getFriendshipService`。它沿用畫面的登入 session，支援綁定帳號及畫面生命週期。

```js
const friends = getFriendshipService({
  expectedUserId: signedInUser.id,
  rpcContract: verifiedFriendshipRpcContract,
  signal: controller.signal,
});
const { userId } = await friends.searchUserByFriendCode(code);
await friends.sendFriendRequest(userId);
const { incoming, outgoing } = await friends.listFriendRequests();
const accepted = await friends.listFriends();
// 由畫面按鈕使用選中的關係 ID。
const reply = (id, decision) => friends.respondFriendRequest(id, decision);
const remove = (id) => friends.removeFriend(id);
```

- `FriendshipRpcContract` 在 `src/services/contracts.d.ts`。三支既有 RPC 的命名參數、查找結果欄位及回覆值要用唯讀盤點結果填入。目前 Repo 只有各函式的參數型別，測試使用合成契約。缺少對應契約時會回傳 `RPC_CONTRACT_REQUIRED`。
- 送邀請只寫 `requester_id`、`recipient_id`。待處理與好友清單依登入者篩選，支援 `{ offset, limit }`，預設每頁 50 筆。關係 ID 用字串保留 bigint 精度。
- 好友清單回傳 `counterpartId`；查找 RPC 只映射 `userId` 與可選暱稱，不從 `profiles` 查其他人的資料。若清單需要對方暱稱，應先確認既有查詢入口能按關係與登入者回傳必要欄位，確有缺口再審查專用 RPC。
- 登出、換帳號或卸載畫面時中止舊的 controller，丟棄舊結果並為新帳號建立 service。收到 `FriendshipError` 可依 `code` 顯示錯誤；衝突、操作結果不明或成功後先重讀清單。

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
