# 慢慢日常｜習慣、登入與小夥伴整合

此分支已整合 A 的 #5 與 B 的 #6，詳細流程、帳號本機資料範圍及驗證信設定請看 [整合說明](../docs/integration/AB_PREVIEW.md)。沿用核可的奶油白、鼠尾草綠與手繪風格，保留手機版貓咪上方文字的位置。

本分支的入口、資料範圍、組員測試步驟與 D 待對接事項，以 [雲端習慣測試說明](../docs/integration/CLOUD_HABITS.md) 為準。下方保留既有交接背景。

最新小夥伴已串接 C #13 的雲端領養、飼料與餵食 API；資料範圍及組員驗收步驟見 [小夥伴雲端串接](../docs/integration/CLOUD_PETS.md)。原有登入與貓狗視覺說明見 [介面整合說明](../docs/integration/COZY_UI.md)。

本週新增「習慣統計」與「心情日記」入口；活動時間軸可依習慣篩選。日期、心情、內容與統計均使用帳號雲端資料，完整資料範圍與驗收見 [A 本週串接說明](../docs/a/WEEK4_STATS_JOURNALS.md)。

今日最後一項習慣達標後會顯示手繪圓球成就動畫，依真實紀錄顯示連續天數與完成度；可從「查看今天的成就」重播。詳見 [每日全數達標動畫](../docs/a/DAILY_COMPLETION.md)。

登入頁使用「歡迎回家」門口場景，貓狗沿用小夥伴頁面的幼年素材，會眨眼、擺尾與輕輕抬爪。登入成功後先播放約一秒的歡迎動畫，再進入首頁。按「暫停動畫」或裝置開啟減少動態效果時，直接進入首頁。登入失敗維持原本的錯誤提示，可以重新嘗試。

`npm run test:welcome` 會以打包後的網頁檢查素材載入、手機與電腦排版、暫停動畫、減少動態效果、登入成功與失敗，以及動畫期間防止重複送出。測試使用模擬帳號與攔截的 HTTP 回應，不會操作正式帳號。

## 目前狀態

- 今日清單、新增／編輯、早中晚、內建圖示、兩種目標與重複日已完成。
- 本分支公開入口已接 C 的雲端習慣與活動，其他裝置重新整理可讀取；舊本機資料保留。
- Supabase 資料表與既有套用記錄見 `../supabase/CHANGE_REVIEW.md`；本次只使用既有 API，不調整 schema。
- 正式資料庫 SQL 已經使用者明確同意後套用，並以交易回滾驗證本人儲存、重送去重、版本衝突、跨帳號隔離及匿名拒絕。請閱讀 `../supabase/CHANGE_REVIEW.md`，勿重複執行該 migration。
- A／B 登入、C 雲端習慣與活動、D 個人資料與日記共用一個 Supabase client。暱稱與時區寫回本人 `public.profiles`，好友碼唯讀，Email 從 Auth 取得。user_consents 仍待串接。
- 小夥伴入口為 `pet-preview.html`，沿用共用登入 session，讀取帳號的雲端寵物；舊展示資料保留且不自動轉換為雲端進度。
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
const displayName = ({ counterpartId }) =>
  byId.get(counterpartId) ?? counterpartId;
// incoming、outgoing、accepted 均可使用 displayName(row)。
```

## 好友拜訪與主人餵食紀錄

拜訪畫面使用 C 的 `createPetApi(sharedClient).listFriendPets()`。用 `friend.counterpartId` 在 `friends` 中找 `userId` 相符的項目。找不到時提示目前無法拜訪；找到但 `pets` 為空時顯示尚未領養。使用回傳的 `pet.id`（字串）、`level`、`stage` 與 `fedToday`。餵食沿用 C 的 `feedPet(pet.id, { requestId })`，成功後重讀好友寵物清單。[C API 契約](../docs/c/PET_API.md)

在主人自己的寵物頁查詢餵食歷史，沿用共用登入 session。離開頁面或切換帳號時中止該頁面的 `AbortController`。

```js
import { getFriendVisitService } from "./services/friend-visit-service.js";

const controller = new AbortController();
const service = getFriendVisitService({
  expectedUserId: signedInUser.id,
  signal: controller.signal,
});
const history = await service.listPetFeedingHistory(ownPet.id);
const labels = history.map(({ feederNickname }) => feederNickname ?? "好友");
```

紀錄包含最近 20 筆成功的好友餵食，即使之後移除好友也能查閱。部署依賴 C 的 `202612140001_c_friend_feeding.sql` 與 `pet_interactions.friend_feed_date` 欄位。主人頁上線前需先套用 [餵食紀錄 Migration](../supabase/migrations/202612140002_d_pet_feeding_history.sql)。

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
