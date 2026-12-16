# Habit Pet 資料庫 ERD 與關聯綱目

依 2026-12-16 線上 Supabase（`public` schema）實際欄位、主鍵、外鍵與唯一限制整理，包含 12/21 的 migration。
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
  HABITS ||--o{ FOOD_TRANSACTIONS : "達標獎勵來源"
  PET_TYPES ||--o{ PETS : "種類"
  PETS ||--o{ PET_INTERACTIONS : "被餵"
  PET_INTERACTIONS ||--o| FOOD_TRANSACTIONS : "餵食扣款"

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
