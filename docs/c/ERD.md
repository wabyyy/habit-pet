# Habit Pet 資料庫 ERD 與關聯綱目

依 2026-12-16 線上 Supabase（`public` schema）實際欄位、主鍵、外鍵與唯一限制整理，包含 `202612210001` migration（12/16 套用）。
共 14 張表，加上 Supabase 內建的 `auth.users`。負責人：A＝習慣設定，C＝活動、打卡、飼料、寵物，D＝帳號、個資、日記、好友。
**D 負責的表（`profiles`、`friendships`、`journals`、`user_consents`）由 C 依線上狀態代為整理，請 D 核對。**

## ERD

GitHub 會把下面的 Mermaid 畫成圖。`PK`＝主鍵，`FK`＝外鍵，`UK`＝唯一。

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "1 帳號 1 份個資"
  PROFILES ||--o{ HABITS : "建立"
  PROFILES ||--o{ ACTIVITY_LOGS : "記錄"
  PROFILES ||--o{ JOURNALS : "寫"
  PROFILES ||--o{ USER_CONSENTS : "同意"
  PROFILES ||--o{ FRIENDSHIPS : "邀請（requester）"
  PROFILES ||--o{ FRIENDSHIPS : "被邀請（recipient）"
  PROFILES ||--o{ PETS : "領養"
  PROFILES ||--o{ PET_INTERACTIONS : "餵食（主人或好友）"
  PROFILES ||--o{ FOOD_TRANSACTIONS : "擁有飼料"
  UNITS ||--o{ HABITS : "計量單位"
  UNITS ||--o{ ACTIVITY_LOGS : "計量單位"
  HABITS ||--|{ HABIT_SCHEDULES : "每週排程"
  HABITS ||--o{ HABIT_CHECKINS : "打卡"
  ACTIVITY_LOGS ||--o{ HABIT_CHECKINS : "計入"
  HABITS |o--o{ FOOD_TRANSACTIONS : "達標獎勵來源"
  PET_TYPES ||--o{ PETS : "種類"
  PETS ||--o{ PET_INTERACTIONS : "被餵"
  PET_INTERACTIONS |o--o| FOOD_TRANSACTIONS : "餵食扣款"

  AUTH_USERS {
    uuid id PK
  }
  PROFILES {
    uuid id PK, FK "auth.users"
    text nickname
    text friend_code UK
    text timezone
    text avatar_path
    text bio
  }
  USER_CONSENTS {
    bigint id PK
    uuid user_id FK
    text terms_version
    text privacy_version
    timestamptz accepted_at
  }
  FRIENDSHIPS {
    bigint id PK
    uuid requester_id FK
    uuid recipient_id FK
    text status "pending/accepted/declined"
    timestamptz requested_at
    timestamptz responded_at
  }
  JOURNALS {
    bigint id PK
    uuid user_id FK
    date entry_date
    text mood
    text content
  }
  UNITS {
    bigint id PK
    text code UK "min/page/count"
    text name
  }
  HABITS {
    bigint id PK
    uuid user_id FK
    bigint unit_id FK
    text name
    text icon
    text time_slot "morning/noon/evening"
    text goal_type "check/quantity"
    numeric target_amount
    boolean is_active
    timestamptz deactivated_at
    integer revision
    timestamptz created_at
    timestamptz updated_at
    uuid request_id
  }
  HABIT_SCHEDULES {
    bigint habit_id PK, FK
    smallint weekday PK "1-7"
  }
  ACTIVITY_LOGS {
    bigint id PK
    uuid user_id FK
    bigint unit_id FK
    text content
    numeric quantity
    timestamptz occurred_at
    timestamptz submitted_at
    text notes
    uuid request_id
  }
  HABIT_CHECKINS {
    bigint habit_id PK, FK
    bigint activity_id PK, FK
    date habit_date
    text habit_name "打卡當時快照"
    text habit_icon
    text goal_type
  }
  PET_RULES {
    boolean id PK "只有一列"
    integer reward_food
    integer feed_cost
    integer feed_experience
    integer experience_per_level
    integer young_level
    integer adult_level
    timestamptz updated_at
  }
  PET_TYPES {
    bigint id PK
    text code UK "cat/dog"
    text name
    text description
    text image_path
    timestamptz created_at
  }
  PETS {
    bigint id PK
    uuid owner_id FK
    bigint pet_type_id FK
    text name
    integer experience
    timestamptz adopted_at
    uuid request_id
  }
  PET_INTERACTIONS {
    bigint id PK
    uuid actor_id FK "餵食者"
    bigint pet_id FK
    text interaction_type "feed/pat"
    integer experience_delta
    timestamptz occurred_at
    date friend_feed_date "好友餵食才有"
    uuid request_id
  }
  FOOD_TRANSACTIONS {
    bigint id PK
    uuid user_id FK
    integer amount_delta
    text reason "habit_reward/feed"
    bigint habit_id FK "獎勵來源"
    date habit_date "獎勵來源"
    bigint pet_interaction_id FK "UK，扣款來源"
    timestamptz created_at
  }
```

`PET_RULES` 不連其他表：它是一列全域數值，由函式讀取。

`food_transactions` 的 `habit_id`、`pet_interaction_id` 可為空值（獎勵沒有餵食、扣款沒有習慣），所以這兩條線靠 `food_transactions` 那一端是「0 或 1」（`|o`）。

## 關聯綱目

<u>底線</u>為主鍵，`→` 為外鍵，`?` 表示可為空值。

| 負責 | 關聯 |
| --- | --- |
| D | profiles(<u>id</u> → auth.users, nickname, friend_code UK, timezone, avatar_path?, bio?) |
| D | user_consents(<u>id</u>, user_id → profiles, terms_version, privacy_version, accepted_at)，UK(user_id, terms_version, privacy_version) |
| D | friendships(<u>id</u>, requester_id → profiles, recipient_id → profiles, status, requested_at, responded_at?)，UK(least(requester_id, recipient_id), greatest(requester_id, recipient_id)) |
| D | journals(<u>id</u>, user_id → profiles, entry_date, mood, content)，UK(user_id, entry_date) |
| A／C | units(<u>id</u>, code UK, name) |
| A／C | habits(<u>id</u>, user_id → profiles, unit_id → units, name, icon?, time_slot, goal_type, target_amount, is_active, deactivated_at?, revision, created_at, updated_at, request_id?)，UK(user_id, request_id) |
| A／C | habit_schedules(<u>habit_id</u> → habits, <u>weekday</u>) |
| C | activity_logs(<u>id</u>, user_id → profiles, unit_id → units, content, quantity, occurred_at, submitted_at, notes?, request_id?)，UK(user_id, request_id) |
| C | habit_checkins(<u>habit_id</u> → habits, <u>activity_id</u> → activity_logs, habit_date, habit_name?, habit_icon?, goal_type?)，勾選型 UK(habit_id, habit_date) |
| C | pet_rules(<u>id</u>, reward_food, feed_cost, feed_experience, experience_per_level, young_level, adult_level, updated_at) |
| C | pet_types(<u>id</u>, code UK, name, description?, image_path?, created_at) |
| C | pets(<u>id</u>, owner_id → profiles, pet_type_id → pet_types, name, experience, adopted_at, request_id?)，UK(owner_id, request_id) |
| C | pet_interactions(<u>id</u>, actor_id → profiles, pet_id → pets, interaction_type, experience_delta, occurred_at, friend_feed_date?, request_id?)，UK(actor_id, pet_id, friend_feed_date)、UK(actor_id, request_id) |
| C | food_transactions(<u>id</u>, user_id → profiles, amount_delta, reason, habit_id? → habits, habit_date?, pet_interaction_id? → pet_interactions UK, created_at)，達標獎勵 UK(habit_id, habit_date) |

部分唯一索引（`where request_id is not null`、`where goal_type = 'check'`、`where reason = 'habit_reward'`）只對符合條件的列生效。

## 概念 ERD（給老師看的版本）

報告用的最新版（2026-12-24，可用 draw.io 編輯）：[圖檔](report/HabitPet_ERD.png)、[draw.io 原始檔](report/HabitPet_ERD.drawio)、[期末簡報](report/期末專題報告_慢慢日常HabitPet.pptx)。下圖是較早的中文版。

![Habit Pet 概念 ERD](erd/erd-concept.png)

圖檔：[PNG](erd/erd-concept.png)、[SVG](erd/erd-concept.svg)。要改圖就改 `erd/layout.py` 的座標，再執行 `python3 chen.py layout.py erd-concept.svg`，用瀏覽器開 SVG 截圖或用 Edge headless 轉 PNG。

上面的 Mermaid 圖是實體資料表。畫給老師的概念 ERD（Chen 表示法）時，14 張表不是 14 個實體，而是：**11 個實體（其中 3 個弱實體）＋ 2 個多對多關係 ＋ 1 張參數表**。`auth.users` 是 Supabase 內建的登入表，概念上和 `profiles` 合併成「使用者」。

**強實體（8 個）**

| 實體 | 資料表 | 主鍵 |
| --- | --- | --- |
| 使用者 | profiles | 使用者 ID |
| 習慣 | habits | 習慣 ID |
| 計量單位 | units | 單位 ID |
| 活動紀錄 | activity_logs | 活動 ID |
| 寵物種類 | pet_types | 種類 ID |
| 寵物 | pets | 寵物 ID |
| 寵物互動紀錄 | pet_interactions | 互動 ID |
| 飼料交易紀錄 | food_transactions | 交易 ID |

**弱實體（3 個，雙框；識別關係用雙菱形，部分鍵畫虛線底線）**

| 弱實體 | 擁有者 | 識別關係 | 部分鍵 | 說明 |
| --- | --- | --- | --- | --- |
| 習慣排程 | 習慣 | 安排於 | 星期 | 沒有自己的 ID，主鍵就是 (habit_id, weekday)；習慣刪掉排程就沒意義。也可以畫成習慣的多值屬性 {執行星期}，轉成表格結果一樣。 |
| 日記 | 使用者 | 撰寫 | 日期 | 一人一天一篇，UK(user_id, entry_date)。資料表另外加了流水號 id 當代理鍵。 |
| 同意紀錄 | 使用者 | 簽署 | 條款版本＋隱私版本 | UK(user_id, terms_version, privacy_version)。同樣有代理鍵 id。 |

日記和同意紀錄在資料表上有自己的 id，畫成強實體也說得通；判斷依據是「不靠使用者就無法識別」，所以概念圖建議畫成弱實體。若老師只認「沒有自己主鍵」才算弱實體，就只有習慣排程一個。

**有屬性的多對多關係（菱形，屬性掛在菱形上）**

| 關係 | 連接 | 基數 | 關係屬性 | 資料表 |
| --- | --- | --- | --- | --- |
| 打卡（計入） | 習慣 — 活動紀錄 | M : N | 歸屬日期、習慣名稱／圖示／目標型別快照 | habit_checkins |
| 好友 | 使用者 — 使用者（遞迴，角色：邀請者／受邀者） | M : N | 狀態、邀請時間、回覆時間 | friendships |

**一對多／一對一關係**（左邊是 1）

| 關係 | 基數 | 參與 |
| --- | --- | --- |
| 使用者 建立 習慣 | 1 : N | 習慣全部參與 |
| 使用者 記錄 活動紀錄 | 1 : N | 活動全部參與 |
| 使用者 領養 寵物 | 1 : N | 寵物全部參與 |
| 使用者 執行 寵物互動 | 1 : N | 互動全部參與（主人或好友） |
| 使用者 擁有 飼料交易 | 1 : N | 交易全部參與 |
| 計量單位 衡量 習慣／活動紀錄 | 1 : N | 習慣、活動全部參與 |
| 寵物種類 分類 寵物 | 1 : N | 寵物全部參與 |
| 寵物 接受 寵物互動 | 1 : N | 互動全部參與 |
| 習慣 產生 獎勵交易 | 1 : N | 兩邊都部分參與（扣款交易沒有習慣） |
| 寵物互動 產生 扣款交易 | 1 : 1 | 兩邊都部分參與（摸摸沒有扣款、獎勵沒有互動） |

**不畫進 ERD：** `pet_rules` 是只有一列的系統參數（每次發幾份飼料、升一級要多少經驗），不是實體。報告裡可以在 ERD 旁邊註明。

**衍生屬性（畫虛線橢圓）：** 寵物的等級、成長階段，使用者的飼料餘額，習慣的連續天數、累積達標天數。這些都不存，由函式計算。

## 正規化

**1NF。** 每個欄位都是單一值。習慣的執行星期沒有存成陣列，而是拆到 `habit_schedules` 一天一列。

**2NF。** 有組合主鍵的只有 `habit_schedules`（沒有非鍵屬性）和 `habit_checkins`。`habit_checkins.habit_date` 其實只由活動決定（活動時間換算成當時時區的日期），是刻意保留的部分相依，原因見下方。

**3NF／BCNF。** 其他表都用代理鍵，非鍵屬性只依賴主鍵；`units.code`、`pet_types.code`、`profiles.friend_code` 是候選鍵。可以算出來的值（等級、階段、飼料餘額、連續天數）都不存，避免更新異常。

**刻意保留的重複資料**（都有約束、觸發器或驗證腳本保證一致）：

| 欄位 | 為什麼不去掉 | 如何保持一致 |
| --- | --- | --- |
| `habit_checkins.habit_date` | 使用者之後改時區，舊紀錄的日期不能跟著變；而且「勾選型一天一次」的唯一索引需要這個欄位 | 只在打卡時寫入一次 |
| `habit_checkins.habit_name／habit_icon／goal_type` | 歷史要顯示打卡當時的名稱和型別 | 打卡時的快照，不更新 |
| `pet_interactions.friend_feed_date` | 「好友每天只能餵一次」需要唯一索引；主人改時區後舊紀錄不能變 | `pet_interactions_validate` 觸發器檢查是主人時區的當天 |
| `pets.experience` | 寵物頁每次都要讀，不想每次加總全部互動 | 和互動在同一交易更新；驗證腳本檢查等於 `experience_delta` 總和 |
| 扣款交易的 `food_transactions.user_id` | 餘額直接用 `user_id` 加總 | `food_transactions_validate` 檢查等於餵食者 |

## 設計重點

**多對多：活動 × 習慣。** `habit_checkins` 是 `activity_logs` 與 `habits` 的關聯表。一筆活動可計入多個同單位的習慣，主鍵 (habit_id, activity_id) 防止同一筆計入同一習慣兩次。`habit_date` 是使用者時區下的活動日期，寫入後不因改時區而變。

**快照欄位。** `habit_checkins.habit_name／habit_icon／goal_type` 保存打卡當時的設定，改名或改型別不會改寫歷史；每日達標只計入和目前型別、單位相同的打卡。

**飼料是帳本，不存餘額。** 餘額＝`food_transactions.amount_delta` 的總和。CHECK `food_transactions_source` 保證每筆恰有一個來源：
- 獎勵：`reason = 'habit_reward'`，帶 (habit_id, habit_date)，金額為正，每個習慣日最多一筆；
- 扣款：`reason = 'feed'`，帶 pet_interaction_id，金額為負，一次餵食恰一筆。

觸發器另外檢查獎勵屬於習慣主人、扣款屬於餵食者。

**等級與階段不存。** `pets.experience` 是唯一事實；等級＝experience ÷ experience_per_level ＋ 1，階段由 young_level、adult_level 判斷，都由函式依 `pet_rules` 即時計算。

**好友餵食。** 非主人的 `pet_interactions` 必須是餵食、雙方有 accepted 的好友關係，且 `friend_feed_date` 是寵物主人時區的當天；UK(actor_id, pet_id, friend_feed_date) 保證每天一次。好友關係只用雙方 id 判斷，不用 `friendships.id`。

**重送防護。** `habits`、`activity_logs`、`pets`、`pet_interactions` 都有 (使用者, request_id) 的部分唯一索引，網路重送拿回原結果。

**權限。** 所有表開啟 RLS。C 的表前端只能讀本人資料（`pet_interactions` 寵物主人也能讀好友的餵食），寫入一律透過 SECURITY DEFINER 函式；anon 沒有任何權限。

## 函式一覽（C）

| 前端可呼叫 | 用途 |
| --- | --- |
| `record_activity`、`list_daily_progress`、`list_activities`、`set_habit_active` | 活動、打卡、每日達標、停用（[API.md](API.md)） |
| `adopt_pet`、`feed_pet`、`get_pet_overview`、`list_habit_stats`、`list_friend_pets` | 領養、餵食（含好友）、寵物頁、統計、好友寵物（[PET_API.md](PET_API.md)） |

內部（不開放）：`c_activity_json`、`c_pet_level`、`c_pet_stage`、`c_food_balance`、`c_pet_json`、`c_feed_result`、`c_are_friends`、`c_local_date`、`c_user_timezone`。

觸發器：
- `habit_checkins_validate`：同一使用者、同單位；
- `habit_checkins_award_food`：達標發飼料；
- `food_transactions_validate`：獎勵與扣款的歸屬；
- `pet_interactions_validate`：好友餵食規則。
