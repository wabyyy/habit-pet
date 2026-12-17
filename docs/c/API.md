# C｜習慣與打卡 API（11/23–12/06）

SQL：`supabase/migrations/202612030001_c_activity_checkins.sql`（2026-12-03 已套用）。
前端包裝：`frontend/src/services/c-activity-api.js`，實作 A 在 `docs/a/WEEK3_INTEGRATION.md` 定義的 ActivityApi。

寵物、飼料與連續達標（12/07–12/13）請見 [PET_API.md](PET_API.md)。

## 掛載方式

```js
import { createSupabaseHabitService } from "./services/supabase-habit-service.js";
import { createActivityApi } from "./services/c-activity-api.js";

const service = createSupabaseHabitService(sharedClient, {
  timezone: profile.timezone,
  activityApi: createActivityApi(sharedClient),
});
```

所有 RPC 只有已登入帳號可執行，伺服器用 `auth.uid()` 判斷本人。前端不送 `user_id`、`submitted_at`、`habit_date` 或達標結果。

## 錯誤格式

RPC 失敗時，Supabase 回傳的 error 會帶：

| 欄位 | 內容 |
| --- | --- |
| `message` | 可直接顯示的繁中說明 |
| `hint` | 前端 `HabitError.code`：`UNAUTHENTICATED`、`NOT_FOUND`、`CONFLICT`、`REQUEST_CONFLICT`、`INVALID_TIME`、`FUTURE_ACTIVITY`、`NOT_SCHEDULED`、`INVALID_QUANTITY`、`INVALID_NOTES`、`ACTIVITY_OVERLAP` |
| `details` | 欄位名稱：`habitId`、`quantity`、`occurredAt`、`notes` |

`c-activity-api.js` 會轉成 `HabitError(code, message, field)`；其他錯誤一律顯示一般雲端失敗，不外露內部訊息。

## 習慣（A 的 save_habit_settings ＋ C 的停用）

### 計量單位清單

```js
await client.from("units").select("id,code,name").order("id");
// 三筆：code 為 min／page／count（id 以資料庫實際值為準）
// [{ "id": …, "code": "min", "name": "分鐘" }, …]
```

### 建立／修改：`save_habit_settings`（A 已套用）

```json
// 輸入：讀書 60 分鐘，每天晚上
{
  "p_habit_id": null, "p_name": "讀一點喜歡的書", "p_time_slot": "evening", "p_icon": "book",
  "p_goal_type": "quantity", "p_target_amount": 60, "p_unit_code": "min",
  "p_weekdays": [1,2,3,4,5,6,7], "p_expected_revision": null, "p_request_id": "5b1c…"
}
// 回傳：habits 一列＋排程＋單位
{ "id": "7", "name": "讀一點喜歡的書", "goal_type": "quantity", "target_amount": 60, "revision": 1,
  "is_active": true, "habit_schedules": [{ "weekday": 1 }, …], "units": { "code": "min", "name": "分鐘" } }
```

勾選型送 `p_goal_type: "check"`，伺服器固定目標 1、單位 `count`。

### 停用／重新啟用：`set_habit_active`

```json
// 輸入
{ "p_habit_id": "7", "p_is_active": false, "p_expected_revision": 1 }
// 回傳：與 save_habit_settings 相同格式，revision + 1，is_active=false，deactivated_at 為停用時間
```

停用的習慣不出現在每日進度，也不能再記錄活動；過去的活動保留。

## 活動與打卡

### `recordActivity` → `record_activity`

```json
// 輸入（前端 ActivityInput ＋ 選項）
{ "p_habit_id": "7", "p_quantity": 35, "p_occurred_at": "2026-12-02T12:00:00.000Z",
  "p_notes": "讀完喜歡的一章", "p_request_id": "c0ff…", "p_expected_revision": 1 }
// 回傳：Activity
{ "id": "101", "habitId": "7", "name": "讀一點喜歡的書", "iconId": "book", "goalType": "quantity",
  "quantity": 35, "unitId": "min", "unitLabel": "分鐘", "habitDate": "2026-12-02",
  "occurredAt": "2026-12-02T12:00:00.000Z", "submittedAt": "2026-12-02T13:10:00.000Z", "notes": "讀完喜歡的一章" }
```

伺服器在同一筆交易內依序處理：

1. 鎖住該習慣，確認是本人的習慣。
2. 同一 `requestId` 重試：內容相同回傳原活動；內容不同回 `REQUEST_CONFLICT`。
3. 版本不符回 `CONFLICT`；已停用回 `NOT_FOUND`。
4. 未來時間回 `FUTURE_ACTIVITY`。
5. `habitDate` = `profiles.timezone` 下的實際活動日期（時區空白或無法辨識時用 Asia/Taipei，12/21 起）；習慣建立前或非排程日回 `NOT_SCHEDULED`。
6. 數量：勾選型固定 1；數量型需大於 0、最多兩位小數、上限 100,000。小記最多 300 字。
7. 勾選型同一天已有勾選紀錄 → 回傳原本那筆，不新增（12/21 起只看勾選型的紀錄：計量改成勾選後，當天仍可打勾）。
8. 分鐘型：同一習慣的 `[occurredAt − 分鐘, occurredAt)` 與既有紀錄重疊回 `ACTIVITY_OVERLAP`；首尾相接允許，跨日也檢查。
9. 寫入 `activity_logs`（`submitted_at` 由伺服器產生）與 `habit_checkins`（保存當時的習慣名稱、圖示、目標型別）。

達標時的飼料獎勵由資料庫自動發放，見 [PET_API.md](PET_API.md)。

### `listDailyProgress` → `list_daily_progress`

```json
// 輸入
{ "p_date": "2026-12-02" }
// 回傳：所有啟用習慣，含未排程或尚未記錄的習慣
[
  { "habitId": "7", "value": 60, "isCompleted": true },
  { "habitId": "8", "value": 0, "isCompleted": false }
]
```

- 數量型：當日打卡量加總 ≥ 目前目標量即達標。
- 勾選型：當日有一筆打卡即達標。
- 只加總與目前目標型別、單位相同的打卡；分鐘不會被算成頁數。

### `listActivities` → `list_activities`

```json
{ "p_date": "2026-12-02" }   // 或 { "p_date": null } 取全部
```

回傳 Activity 陣列，依 `occurredAt` 新到舊，再依 `submittedAt`、`id`。日期篩選依 `habit_date`。一筆活動關聯多個習慣時只回傳一列，不重複。

### 直接查表（選用）

RLS 只開放本人讀取，可以直接查詢：

```js
await client.from("activity_logs")
  .select("id,content,quantity,occurred_at,submitted_at,notes,units(code,name),habit_checkins(habit_id,habit_date)")
  .order("occurred_at", { ascending: false });
```

`activity_logs` 與 `habit_checkins` 不開放直接新增、修改、刪除，只能透過 `record_activity` 寫入。

## 套用與驗收（需在組內同意後執行）

1. 在 PR 說明此 migration 的影響，請 A、D 確認。
2. Supabase SQL Editor 執行 `supabase/migrations/202612030001_c_activity_checkins.sql`。只能執行一次。
3. 執行 `supabase/tests/c_activity_checkins_test.sql`，最後應顯示「C 活動與打卡測試全部通過」。測試全程在交易內，結束時回滾，不留下資料。
4. 執行後在 `supabase/CHANGE_REVIEW.md` 記錄套用日期。

測試涵蓋：25＋35 分鐘達標、勾選型同日去重、重試去重與內容變更拒絕、分鐘時段重疊與首尾相接、未來時間、排程外日期、版本衝突、兩位小數、時間軸排序、直接寫表拒絕、停用、跨帳號隔離、匿名拒絕、單位不符的觸發器。
