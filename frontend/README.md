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

以下範例可放在 `src/` 下的頁面入口。Service 沿用共用 Supabase client 和登入 session，預設使用已確認的 Production RPC 契約。

```js
import { getAuthService } from "./services/auth-service.js";
import { getFriendshipService } from "./services/friendship-service.js";

const signedInUser = await getAuthService().getUser();
if (!signedInUser) throw new Error("請先登入");
const controller = new AbortController();
const friends = getFriendshipService({
  expectedUserId: signedInUser.id,
  signal: controller.signal,
});

const lookup = (code) => friends.searchUserByFriendCode(code);
const invite = (candidate) => friends.sendFriendRequest(candidate.userId);
const loadRequests = () => friends.listFriendRequests(); // { incoming, outgoing }
const loadFriends = () => friends.listFriends();
const accept = (id) => friends.respondFriendRequest(id, "accept");
const decline = (id) => friends.respondFriendRequest(id, "reject");
const remove = (id) => friends.removeFriend(id);
const dispose = () => controller.abort(); // 登出、切換帳號或離開畫面
```

- `search_user_by_friend_code` 傳 `p_friend_code`，回傳的資料列會映射為 `{ userId, nickname }`。空結果回報 `FRIEND_CODE_NOT_FOUND`。
- `respond_friend_request` 傳 `p_friendship_id` 和 `p_response`，UI 的 `accept`／`reject` 轉成 `accepted`／`declined`。`remove_friend` 傳 `p_friendship_id`，成功回傳 `true`。兩個操作都會讀回關係狀態驗證。
- `FriendshipServiceOptions` 與選用的 `FriendshipRpcContract` 定義在 `src/services/contracts.d.ts`。B 組使用預設契約即可；替代環境可按操作覆寫。
- `sendFriendRequest(recipientId)` 呼叫 `send_friend_request(p_recipient_id)`，邀請者由登入 session 決定。若成對紀錄已拒絕，RPC 依本次發送方向重設為 `pending`、清空回覆時間並配發新 ID。待處理或已接受的關係會回報 `DUPLICATE_REQUEST`。部署前端前先套用 `supabase/migrations/202612120001_d_send_friend_request.sql`；缺少 RPC 的環境會回報 `RPC_CONTRACT_REQUIRED`。
- 待處理與好友清單依登入者篩選，支援 `{ offset, limit }`，預設每頁 50 筆。關係 ID 用字串保留 bigint 精度。回覆時傳入使用者在目前清單中選取的邀請 `row.id`。收到 `FORBIDDEN` 或 `CONFLICT` 時重新讀取清單，由使用者重新選擇邀請。
- 清單維持 `counterpartId`，可用 `listFriendDisplayNames()` 批次取得顯示名稱。它呼叫無參數的 `get_friend_display_names()`，只回傳本人收到／送出的 pending 邀請及 accepted 好友對方的 `user_id`、`nickname`。Service 映射成 `{ userId, nickname }`，NULL 或空白暱稱會映射成 `null`。
- 新 RPC 需要另外審核並套用 `supabase/migrations/202612100001_d_friend_display_names.sql`。在未部署的環境可先用 UUID 顯示；原有清單與 Profiles RLS 維持原樣。
- 登出、換帳號或卸載畫面時中止舊的 controller，丟棄舊結果並為新帳號建立 service。收到 `FriendshipError` 可依 `code` 顯示錯誤；衝突、操作結果不明或成功後先重讀清單。

```js
const [{ incoming, outgoing }, accepted, names] = await Promise.all([
  friends.listFriendRequests(),
  friends.listFriends(),
  friends.listFriendDisplayNames().catch((error) => {
    if (error.code === "RPC_CONTRACT_REQUIRED") return []; // 新 RPC 尚未部署
    throw error;
  }),
]);
const byId = new Map(names.map(({ userId, nickname }) => [userId, nickname]));
const displayName = ({ counterpartId }) => byId.get(counterpartId) ?? counterpartId;
// incoming、outgoing、accepted 均可使用 displayName(row)。
```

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
