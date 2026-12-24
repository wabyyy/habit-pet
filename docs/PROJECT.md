# 慢慢日常（Habit Pet）專案說明

> 整理日期：2026-12-24，依 `main` 分支 `eba7427` 的程式碼與各組文件彙整。
> 這份是總覽；各主題的完整細節見文末「原始文件」。

## 目錄

1. [專案簡介](#1-專案簡介)
2. [分工](#2-分工)
3. [功能說明](#3-功能說明)
4. [規則](#4-規則)
5. [系統架構](#5-系統架構)
6. [資料庫設計](#6-資料庫設計)
7. [後端函式](#7-後端函式)
8. [資料一致性與權限](#8-資料一致性與權限)
9. [測試](#9-測試)
10. [執行與部署](#10-執行與部署)
11. [協作方式](#11-協作方式)
12. [時程](#12-時程)
13. [已知限制與待確認事項](#13-已知限制與待確認事項)
14. [原始文件](#14-原始文件)

## 1. 專案簡介

「慢慢日常」是結合**習慣養成、寵物成長與好友互動**的網站，為四人合作的資料庫課程專題。

使用者建立自己的習慣並每天打卡，達標後拿到飼料，用飼料餵寵物，寵物累積經驗後升級、長大。使用者也可以寫心情日記、加好友，並幫好友的寵物餵食。

**主要流程：** 建立習慣 → 記錄活動 → 達標領飼料 → 餵寵物 → 升級與長大 → 拜訪好友並幫忙餵食

| 項目 | 內容 |
| --- | --- |
| 網站 | https://slow-days-companion.vercel.app |
| 程式碼 | https://github.com/wabyyy/habit-pet |
| 前端 | 原生 HTML、CSS、JavaScript（esbuild 打包） |
| 資料庫與登入 | Supabase（PostgreSQL、Auth、RLS） |
| 部署 | Vercel |
| 交付日期 | 2026/12/31 |

## 2. 分工

| 代號 | 角色 | 負責內容 | GitHub |
| --- | --- | --- | --- |
| A | 前端 | 首頁、習慣、活動紀錄、打卡、統計、日記畫面；畫面整合、版本與部署 | wabyyy |
| B | 前端 | 登入、個人資料、寵物、餵食、好友畫面 | jlin0330 |
| C | 後端／資料庫 | 習慣、活動、達標、飼料獎勵、寵物升級與成長、餵食交易 | akaihaaco |
| D | 後端／資料庫 | 登入、個人資料、日記、好友關係與資料權限 | Sean |

## 3. 功能說明

登入後的主要導覽有五項：今天、小夥伴、足跡、日記、好友。

### 帳號與個人資料

- 以電子郵件註冊，需完成信箱驗證；支援登入、登出、忘記密碼與重設密碼。
- 註冊時需勾選同意使用條款與隱私權政策，兩份內容都可在站內閱讀。
- 個人資料有暱稱、時區與好友碼。暱稱和時區可以修改，好友碼由系統產生、唯讀。
- 時區會影響「今天是哪一天」的判斷。

### 新手教學

- 首次使用會先領養寵物，再由寵物帶領九步練習：新增習慣、兩種打卡、看統計、餵食等。
- 領養會存入帳號；練習不會產生正式紀錄、飼料或經驗。教學可以跳過，之後也能從右上角「?」重看。

### 習慣

- 每個習慣可設定名稱、圖示（29 種內建圖示）、時段（早上、中午、晚上）、每週執行的星期。
- 目標有兩種：
  - **勾選型：** 完成即打勾，例如「喝一杯水」。
  - **計量型：** 累積到目標量才達標，例如「讀書 60 分鐘」。單位有分鐘、頁、次。
- 習慣可以修改、停用與重新啟用；停用後從打卡清單移除，過去的紀錄仍保留。

### 打卡與活動紀錄

- 計量型可以分次記錄，例如 25 分鐘加 35 分鐘，合計 60 分鐘達標。
- 每筆活動分開保存「實際完成時間」與「送出時間」，補登會標示出來。
- 活動時間軸由新到舊排列，可依日期與習慣篩選。
- 當天所有排定的習慣都達標時，播放成就動畫，顯示連續天數與完成度。

### 統計（足跡）

每個習慣分別顯示：

- 目前連續達標天數與最長連續天數；
- 累積達標天數；
- 累積活動量（不同單位分開計算）。

### 小夥伴（寵物）

- 可領養貓或狗並命名（1–20 字），可以領養多隻並切換。
- 有等級、經驗條，以及幼年期、成長期、成年期三個階段的外觀；外觀隨成長階段解鎖。
- 可以餵食、摸摸，並選擇表情（開心、平常、想睡覺）。表情只是畫面偏好，不存資料庫。
- 「好友來訪紀錄」列出最近 20 筆好友餵食，只有主人看得到。

### 心情日記

- 記錄日期、心情、內容（最多 5000 字），標題選填；可以新增、查看、修改。
- 只有本人看得到。

### 好友

- 用好友碼搜尋對方並送出邀請；對方可以接受或拒絕。被拒絕後可以重新邀請，好友也可以移除。
- 可以拜訪好友的寵物，查看名稱、種類、等級與成長階段，並幫忙餵食。
- 好友看不到彼此的電子郵件、習慣、活動與日記。

### 未納入本次範圍

共同任務、好友互相提醒、每週／每月圖表與檢討報告、飢餓與死亡、背景推播、手機號碼驗證。

## 4. 規則

### 日期與達標

- 活動屬於哪一天，依使用者**個人資料中的時區**換算；時區空白或無法辨識時使用 Asia/Taipei。
- 勾選型一天記一次就達標；計量型把當天同單位的數量加總，達到目標量才達標。
- 只能記錄排定的日子，不能記錄未來時間，也不能補登習慣建立之前的日期。
- 分鐘型活動的時段不能與同一習慣的其他紀錄重疊，首尾相接可以。
- 計量型每筆數量需大於 0、最多兩位小數、上限 100,000；備註最多 300 字。

### 連續天數

- 只看排定的日子：休息日不增加天數，也不會中斷。
- 今天還沒完成不算中斷；過去的排定日漏掉才會中斷，補登後可以接回。
- 統計頁的連續天數是**單一習慣**的；成就動畫的連續天數是**當天所有習慣都達標**的，兩者分開計算。

### 飼料與成長

數值存在 `pet_rules` 資料表，調整時不用改程式。

| 規則 | 目前數值 |
| --- | --- |
| 每個習慣每天首次達標 | +10 飼料 |
| 每次餵食 | −20 飼料、+15 經驗 |
| 升級 | 每 100 經驗升一級（等級＝經驗 ÷ 100 ＋ 1，取整數） |
| 成長階段 | Lv1–2 幼年期、Lv3–4 成長期、Lv5 起成年期 |

以此計算，每天完成 2 個習慣可以餵 1 次，約餵 27 次進入成年期。

### 好友餵食

- 只有「已接受」的好友可以餵。
- 每人每天對同一隻寵物只能餵一次，「一天」依**寵物主人**的時區計算。
- 扣餵食者自己的飼料，經驗加在好友的寵物上；升級規則與自己餵相同。
- 主人餵自己的寵物沒有每日次數限制。

### 修改或停用習慣後的獎勵

- 已發的獎勵不收回。
- 獎勵在打卡當下判斷；降低目標後，要等下一次打卡才依新目標判斷。
- 同一習慣同一天最多發一次獎勵。
- 每日進度與統計用**目前的**設定計算，所以修改目標會影響歷史統計的呈現。

## 5. 系統架構

```mermaid
flowchart LR
  U["使用者<br/>手機／電腦瀏覽器"] --> W["前端網站<br/>Vercel"]
  W -->|登入、驗證信| A["Supabase Auth"]
  W -->|讀取本人資料<br/>由 RLS 限制| D[("PostgreSQL")]
  W -->|呼叫函式 RPC| F["資料庫函式<br/>檢查規則與權限"]
  F --> D
  D --> T["觸發器<br/>達標發飼料、檢查來源"]
  T --> D
```

- 前端只送出「記錄了什麼」與「要餵哪一隻」；達標、獎勵、扣款、升級都由資料庫判斷。
- 前端只使用可公開的 publishable key，資料存取由登入身分與 RLS 限制。
- 所有頁面共用同一個 Supabase client 與登入狀態；登出或切換帳號時會取消未完成的請求。

### 資料夾

| 路徑 | 內容 |
| --- | --- |
| `frontend/src/pages/` | 各頁面 |
| `frontend/src/components/` | 共用元件、插畫與動畫 |
| `frontend/src/services/` | 與 Supabase 溝通的服務 |
| `frontend/src/domain/` | 資料格式與驗證規則 |
| `frontend/src/tour/` | 新手教學 |
| `frontend/src/styles/` | 樣式 |
| `frontend/tests/` | 單元測試與瀏覽器測試 |
| `supabase/migrations/` | 資料庫變更 SQL |
| `supabase/tests/` | 資料庫驗收測試 |
| `supabase/seed/` | 展示用測試資料 |
| `docs/` | 各組文件 |

## 6. 資料庫設計

資料庫共 14 張表。概念上是 **11 個實體（其中 3 個弱實體）、2 個多對多關係、1 張參數表**。登入用的 `auth.users` 是 Supabase 內建表，概念上與 `profiles` 合併為「使用者」。

### 概念 ERD（Chen 表示法）

![Habit Pet 概念 ERD](c/report/HabitPet_ERD.png)

圖檔：[PNG](c/report/HabitPet_ERD.png)、[draw.io 原始檔](c/report/HabitPet_ERD.drawio)（可直接編輯）。

**強實體（8 個）**

| 實體 | 資料表 | 主鍵 |
| --- | --- | --- |
| 使用者 USER | profiles | 使用者 ID |
| 習慣 HABIT | habits | 習慣 ID |
| 計量單位 UNIT | units | 單位 ID |
| 活動紀錄 ACTIVITY | activity_logs | 活動 ID |
| 寵物種類 PET_TYPE | pet_types | 種類 ID |
| 寵物 PET | pets | 寵物 ID |
| 寵物互動 PET_INTERACTION | pet_interactions | 互動 ID |
| 飼料交易 FOOD_TRANSACTION | food_transactions | 交易 ID |

**弱實體（3 個，雙框；識別關係用雙菱形，部分鍵畫虛線底線）**

| 弱實體 | 擁有者 | 識別關係 | 部分鍵 | 說明 |
| --- | --- | --- | --- | --- |
| 習慣排程 HABIT_SCHEDULE | 習慣 | 安排於 | 星期 | 沒有自己的 ID，主鍵就是 (habit_id, weekday)；習慣刪掉排程就沒意義。也可以畫成習慣的多值屬性 {執行星期}，轉成表格結果一樣。 |
| 日記 JOURNAL | 使用者 | 撰寫 | 日期 | 一人一天一篇，UK(user_id, entry_date)。資料表另外加了流水號 id 當代理鍵。 |
| 同意紀錄 USER_CONSENT | 使用者 | 簽署 | 條款版本＋隱私版本 | UK(user_id, terms_version, privacy_version)。同樣有代理鍵 id。 |

日記和同意紀錄在資料表上有自己的 id，畫成強實體也說得通；判斷依據是「不靠使用者就無法識別」，因此概念圖畫成弱實體。

日記的標題為選填，和內容一起存在 `content` 的第一行，沒有獨立欄位。

**多對多關係（菱形）**

| 關係 | 連接 | 基數 | 關係屬性 | 資料表 |
| --- | --- | --- | --- | --- |
| 打卡 | 習慣 — 活動紀錄 | M : N | 概念圖不畫 | habit_checkins |
| 好友 | 使用者 — 使用者（遞迴，角色：邀請者／受邀者） | M : N | 狀態、邀請時間、回覆時間 | friendships |

打卡的資料表另存歸屬日期，以及打卡當時的習慣名稱、圖示與達標方式。這些屬於實作細節，概念圖不畫，保留原因見「正規化」。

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
| 習慣 獎勵 飼料交易 | 1 : N | 兩邊都部分參與（扣款交易沒有習慣） |
| 寵物互動 扣款 飼料交易 | 1 : 1 | 兩邊都部分參與（摸摸沒有扣款、獎勵沒有互動） |

**不畫進 ERD：** `pet_rules` 是只有一列的系統參數（每次發幾份飼料、升一級要多少經驗），不是實體。

**衍生屬性（畫虛線橢圓）：** 寵物的等級、成長階段，使用者的飼料餘額，習慣的目前連續天數、最長連續天數、累積達標天數、累積活動量。這些都不存，由函式計算。

### 資料表 ERD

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

### 關聯綱目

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

### 正規化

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

## 7. 後端函式

前端透過 Supabase RPC 呼叫，全部需要登入；使用者身分由伺服器判斷，不由前端傳入。

| 函式 | 負責 | 用途 |
| --- | --- | --- |
| `save_habit_settings` | A | 新增或修改習慣與排程 |
| `set_habit_active` | C | 停用或重新啟用習慣 |
| `record_activity` | C | 記錄活動並打卡 |
| `list_daily_progress` | C | 某一天各習慣的累積量與是否達標 |
| `list_activities` | C | 活動時間軸 |
| `list_habit_stats` | C | 連續天數、累積達標天數、累積活動量 |
| `adopt_pet` | C | 領養寵物 |
| `get_pet_overview` | C | 寵物、等級、成長階段、飼料餘額與規則 |
| `feed_pet` | C | 餵自己或好友的寵物 |
| `list_friend_pets` | C | 好友的寵物，以及今天是否已餵過 |
| `search_user_by_friend_code` | D | 用好友碼搜尋使用者 |
| `send_friend_request` | D | 送出或重新送出好友邀請 |
| `respond_friend_request` | D | 接受或拒絕邀請 |
| `remove_friend` | D | 移除好友 |
| `get_friend_display_names` | D | 取得好友與邀請對象的暱稱 |
| `list_pet_feeding_history` | D | 主人查看最近 20 筆好友餵食 |

日記與個人資料由前端直接讀寫資料表，由 RLS 限制只能存取本人的資料。

**錯誤格式（A、C 的函式）：** 回傳可直接顯示的中文訊息與固定錯誤碼，例如 `INSUFFICIENT_FOOD`（飼料不足）、`ALREADY_FED_TODAY`（今天已餵過）、`NOT_SCHEDULED`（不是排定的日子）、`ACTIVITY_OVERLAP`（時段重疊）。

## 8. 資料一致性與權限

| 機制 | 用途 |
| --- | --- |
| 交易 | 餵食時寫互動、扣飼料、加經驗一起成功或一起失敗；打卡時寫活動、打卡、發獎勵也是 |
| 資料列鎖 | 避免同時餵食造成餘額或經驗算錯 |
| 唯一索引 | 防止重複發獎勵、勾選型同一天重複打卡、好友同一天重複餵食 |
| CHECK 約束 | 每筆飼料交易恰有一個來源，且正負號正確 |
| 觸發器 | 達標自動發飼料；檢查獎勵、扣款與好友餵食的歸屬 |
| request_id | 網路不穩重送時拿回原結果，不會重複寫入或扣款 |
| revision | 偵測習慣設定在其他裝置被修改過，避免互相覆蓋 |
| RLS | 每個人只能讀到自己的資料 |

習慣、活動、打卡、寵物、飼料等資料表都不開放前端直接寫入，只能透過函式修改；未登入者不能使用。

## 9. 測試

**資料庫：** C 的四份 SQL 驗收測試於 2026-12-16 在線上專案執行，全部通過。每份都在交易內執行並回滾，不留資料。

| 測試 | 涵蓋內容 |
| --- | --- |
| `c_activity_checkins_test.sql` | 打卡、達標、時段重疊、重送、跨帳號隔離 |
| `c_pet_feeding_test.sql` | 領養、發飼料、餵食、升級、統計 |
| `c_friend_feeding_test.sql` | 好友餵食、每日一次、非好友拒絕 |
| `c_edge_cases_test.sql` | 門檻邊界、跨多級、飼料不足、休息日、跨日、補登、交易失敗、修改後的獎勵 |

D 另有好友暱稱、餵食紀錄與雙帳號 RLS 測試；A 有統計計算的唯讀測試。

**前端：** `npm test` 執行單元測試；另有瀏覽器測試，涵蓋登入、打卡、統計與日記、寵物、好友、跨日、成就動畫與新手教學。瀏覽器測試使用模擬的登入與回應，不會寫入正式資料。

**展示資料：** 20 個測試帳號、60 天紀錄、47 組好友關係、260 次好友餵食，一致性檢查 17 項皆為 0 違規。測試帳號沒有密碼，不能登入。

**測試找到並修正的問題：**

1. 習慣從計量型改成勾選型後，當天無法打勾。
2. 使用者的時區無效時，好友清單與餵食會失敗；現在改用 Asia/Taipei。

## 10. 執行與部署

需要 Node.js 22 以上。

```bash
git clone https://github.com/wabyyy/habit-pet.git
cd habit-pet/frontend
npm ci
npm run dev
```

開啟 http://localhost:5173 。

```bash
npm run check
npm test
npm run build
```

- **部署：** Vercel 的 Root Directory 為 `frontend`，建置指令 `npm run build`，輸出資料夾 `dist`。
- **資料庫：** 四人共用同一個 Supabase 專案。已套用的 migration 不要重複執行；套用順序與重建方式見 [SETUP.md](c/SETUP.md)。
- **金鑰：** 資料庫密碼、service role／secret key 不可放進程式碼或前端。

## 11. 協作方式

1. 從最新的 `main` 建立自己的分支。
2. 完成一小段可驗收的工作就 commit 並 push。
3. 開 Pull Request，寫明修改內容與測試方式。
4. 請一位組員檢查，確認可運作後合併。
5. 資料庫變更一律新增 migration 檔，先在交易內試跑並回滾，再正式套用，並告知組員。

## 12. 時程

| 週次 | 主要內容 | 相關 PR |
| --- | --- | --- |
| 11/19–11/22 | 確認範圍、分工、ERD 與規則 | — |
| 11/23–11/29 | 習慣設定、登入與個人資料 | #1、#2、#3 |
| 11/30–12/06 | 打卡、每日達標、活動時間軸、登入整合 | #7、#8、#9、#10 |
| 12/07–12/13 | 領養、餵食、升級、統計、日記 | #4、#11、#13、#14、#15、#16 |
| 12/14–12/20 | 好友邀請、好友餵食後端、邊界測試 | #12、#17、#18、#19、#20 |
| 12/21–12/24 | 拜訪好友並餵食、新手教學、介面改版、ERD | #21、#22、#23、#25、#26、#27、#28、#29 |
| 12/27 | 完成整合驗收 | — |
| 12/28–12/31 | 修正、彩排（12/30）、交付（12/31） | — |

PR 依合併日期歸在各週。

## 13. 已知限制與待確認事項

**文件或程式不一致，需要組員確認：**

- **同一天能不能寫多篇日記（A、D）。** A 的文件寫「同一天可有多篇」，但 12/16 查到的資料表有「每人每天一篇」的唯一限制。若限制還在，同一天新增第二篇會失敗，畫面只會顯示「請確認網路後再試」。
- **條款同意紀錄（B、D）。** 資料庫有 `user_consents`，但前端程式沒有寫入；目前註冊時的勾選不會留下紀錄。
- **兩份 migration 的套用狀態（A、D）。** `202612140002_d_pet_feeding_history.sql` 與 `202612210002_a_habit_icons.sql` 已在 `main`，但文件沒有記錄是否已套用到線上。

**待組內決定：**

- 飼料與成長數值是否維持現狀。
- 降低目標時是否立即補發獎勵。
- 歷史統計是否改用當時的目標計算。

**已知限制：**

- 活動紀錄不能修改或刪除。
- 寵物沒有改名與刪除功能。
- `profiles.timezone` 沒有格式檢查，目前由函式改用 Asia/Taipei 處理。
- 兩台裝置同時送出的情況沒有實測，以資料列鎖與唯一索引防護。
- 日記沒有重送與版本檢查，兩台裝置同時修改時，後儲存的會覆蓋先儲存的。

## 14. 原始文件

| 主題 | 文件 |
| --- | --- |
| 專案入口 | [README](../README.md)、[前端 README](../frontend/README.md) |
| A 前端 | [部署](a/DEPLOYMENT.md)、[活動與打卡](a/WEEK3_INTEGRATION.md)、[統計與日記](a/WEEK4_STATS_JOURNALS.md)、[成就動畫](a/DAILY_COMPLETION.md)、[歷史與跨日](a/HISTORY_BOUNDARIES.md)、[安全檢查](a/SECURITY_STATUS.md) |
| 整合 | [登入整合](integration/AB_PREVIEW.md)、[雲端習慣](integration/CLOUD_HABITS.md)、[雲端寵物](integration/CLOUD_PETS.md)、[介面](integration/COZY_UI.md)、[好友與飼料提示](integration/B_FRIENDS_REWARDS.md) |
| C 後端 | [ERD](c/ERD.md)、[習慣 API](c/API.md)、[寵物 API](c/PET_API.md)、[資料庫啟動](c/SETUP.md)、[測試](c/TESTS.md)、[進度](c/STATUS.md) |
| D 後端 | [日記 API](d/JOURNALS.md)、[變更紀錄](../supabase/CHANGE_REVIEW_D.md) |
| 資料庫變更 | [變更紀錄](../supabase/CHANGE_REVIEW.md)、[測試資料](../supabase/seed/README.md) |
