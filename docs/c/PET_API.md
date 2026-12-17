# C｜寵物、飼料、好友餵食與連續達標 API（12/07–12/20）

SQL：`supabase/migrations/202612090001_c_pet_feeding.sql`（2026-12-09 已套用）。
前端包裝：`frontend/src/services/c-pet-api.js`。錯誤格式與 [API.md](API.md) 相同：`message` 可直接顯示，`hint` 是 `HabitError.code`，`details` 是欄位。

## 掛載方式（給 B 的寵物頁）

```js
import { createPetApi } from "./services/c-pet-api.js";

const petApi = createPetApi(sharedClient);
const { foodBalance, rules, pets, petTypes } = await petApi.getOverview();
```

B 的 `pet-select-page.js` 目前把寵物存在 localStorage，經驗也在前端計算。改成雲端時：

| 目前（本機） | 改成 |
| --- | --- |
| `loadPet()` | `getOverview()` 的 `pets[0]` |
| 領養表單 `savePet()` | `adoptPet({ typeCode, name }, { requestId })` |
| `getLevel()`、`getStage()` | 直接用回傳的 `level`、`stage` |
| `EXP_PER_LEVEL`、經驗條 | `experienceInLevel` / `experiencePerLevel` |
| 「＋25 EXP」測試按鈕 | `feedPet(pet.id, { requestId })` |
| 好友頁看好友的寵物（12/14 新增） | `listFriendPets()`，餵食一樣用 `feedPet(pet.id, { requestId })` |

`typeCode` 就是 B 的 `speciesId`（`cat`、`dog`），`stage` 就是 B 的 `baby`、`young`、`adult`，圖片可沿用 `PET_IMAGES[typeCode][stage][mood]`。心情（mood）目前只在前端，沒有存資料庫。

## 規則（存在 `public.pet_rules`，可直接調整）

| 欄位 | 目前值 | 意思 |
| --- | --- | --- |
| `reward_food` | 10 | 每個排程日首次達標發的飼料 |
| `feed_cost` | 20 | 每次餵食扣的飼料 |
| `feed_experience` | 15 | 每次餵食加的經驗 |
| `experience_per_level` | 100 | 每幾點經驗升一級：等級 = 經驗 ÷ 100 + 1 |
| `young_level` | 3 | 這級起為成長期（young） |
| `adult_level` | 5 | 這級起為成年期（adult） |

照目前數值：每天完成 2 個習慣可以餵 1 次；約 7 次升一級；約 27 次（400 經驗）長成成年期。組內決定新數值後，在 SQL Editor 執行即可，不用改程式：

```sql
update public.pet_rules set reward_food = 10, feed_cost = 20, feed_experience = 15, updated_at = now();
```

## 達標發飼料（自動）

不需要前端呼叫。`recordActivity` 寫入打卡後，資料庫觸發器 `habit_checkins_award_food` 判斷：

- 該習慣日是啟用習慣的排程日。
- 當日有效打卡累計首次達到目標（判斷方式與 `listDailyProgress` 相同）。
- 這個習慣日還沒發過獎勵（資料庫唯一索引保證最多一筆）。

符合就發 `reward_food` 給習慣主人，記錄來源 `habit_id`、`habit_date`。記錄活動後重新呼叫 `getOverview()` 就能拿到新的飼料餘額。

## `getOverview` → `get_pet_overview`

```json
{
  "foodBalance": 30,
  "rules": { "rewardFood": 10, "feedCost": 20, "feedExperience": 15,
             "experiencePerLevel": 100, "youngLevel": 3, "adultLevel": 5 },
  "pets": [{ "id": "5", "name": "麻糬", "typeCode": "cat", "typeName": "小貓咪",
             "imagePath": "assets/pets/cat/baby-normal.png", "experience": 265, "level": 3,
             "stage": "young", "experienceInLevel": 65, "experiencePerLevel": 100,
             "adoptedAt": "2026-12-08T01:00:00+00:00" }],
  "petTypes": [{ "code": "cat", "name": "小貓咪", "description": "…", "imagePath": "assets/pets/cat/baby-normal.png" },
               { "code": "dog", "name": "小狗狗", "description": "…", "imagePath": "assets/pets/dog/baby-normal.png" }]
}
```

## `adoptPet` → `adopt_pet`

```json
// 輸入
{ "p_type_code": "cat", "p_name": "麻糬", "p_request_id": "9f1c…" }
// 回傳：上面 pets 的一筆（level 1、stage baby、experience 0）
```

- 名字去除前後空白後 1–20 字（與 B 的檢查相同），否則 `INVALID_PET_NAME`（欄位 `name`）。
- 種類不存在回 `INVALID_PET_TYPE`（欄位 `typeCode`）。
- 同一 `requestId` 重送回傳原寵物；內容不同回 `REQUEST_CONFLICT`。
- 需求規格沒有限制每人寵物數，伺服器不擋；B 的畫面目前只顯示一隻。

## `feedPet` → `feed_pet`

```json
// 輸入
{ "p_pet_id": "5", "p_request_id": "c0ff…" }
// 回傳
{ "pet": { …同上… }, "foodBalance": 9, "experienceGained": 250,
  "levelBefore": 1, "levelAfter": 3, "levelsGained": 2,
  "stageBefore": "baby", "stageAfter": "young", "stageChanged": true,
  "friendFeed": false, "feedDate": null }
```

自己的寵物與已接受好友的寵物都用這個函式，飼料一律從**餵食者自己**扣，經驗加在寵物上，升級規則相同。

同一筆交易內：鎖住本人的帳號列（同帳號的扣款依序處理）→ 鎖住寵物 →（好友）檢查好友關係與今天是否餵過 → 檢查餘額 → 新增餵食互動 → 新增一筆負數扣款 → 寵物經驗增加。可一次跨多級，`levelsGained`、`stageChanged` 可用來顯示升級或長大的動畫。

| 錯誤 | 情況 |
| --- | --- |
| `INSUFFICIENT_FOOD` | 餘額少於 `feed_cost`，訊息含需要量與目前餘額；不會留下任何紀錄 |
| `NOT_FOUND`（欄位 `petId`） | 寵物不存在，或主人不是自己也不是已接受的好友（不透露寵物是否存在） |
| `ALREADY_FED_TODAY`（欄位 `petId`） | 今天（寵物主人的時區）已經餵過這隻好友的寵物；不會扣款 |
| `REQUEST_CONFLICT` | 同一 `requestId` 換了寵物 |

同一 `requestId` 重送不會重複扣款，回傳目前狀態；之後即使解除好友，重送也拿得回原結果。

好友餵食的規則（12/14 新增）：

- 只有 `friendships.status = 'accepted'` 的好友可以餵，誰先邀請都可以；等待中、已拒絕、解除後都不行。
- 每位好友每天對同一隻寵物只能餵一次，「每天」以**寵物主人**的 `profiles.timezone` 計算；不同寵物各算一次。
- 回傳的 `friendFeed: true` 與 `feedDate`（主人時區的日期）可用來顯示「今天已幫小明餵過」。主人自己餵沒有每日次數限制，`feedDate` 為 `null`。
- 主人與好友同時餵同一隻時會依序處理，經驗不會少算。

## `listFriendPets` → `list_friend_pets`

```json
{
  "foodBalance": 25, "feedCost": 20, "feedExperience": 15,
  "friends": [{
    "userId": "…uuid…", "nickname": "小明", "today": "2026-12-14",
    "pets": [{ …同 getOverview 的寵物…, "fedToday": true }]
  }]
}
```

- 只列出已接受的好友（含沒有寵物的好友，`pets` 為空陣列），依暱稱排序。
- `today` 是好友（寵物主人）時區的今天；`fedToday` 表示我今天是否已餵過這隻。
- 可餵的條件：`!pet.fedToday && foodBalance >= feedCost`；按鈕仍要處理 `ALREADY_FED_TODAY`、`INSUFFICIENT_FOOD`、`NOT_FOUND`（例如對方剛解除好友）後重新讀取清單。
- 好友名單本身（邀請、接受、移除）由 D 的 `friendship-service.js` 負責；這裡只負責寵物與餵食。

## `listHabitStats` → `list_habit_stats`

```json
{
  "today": "2026-12-09",
  "completedDays": 12,
  "habits": [{ "habitId": "7", "currentStreak": 3, "longestStreak": 5, "completedDays": 10,
               "totalQuantity": 610, "unitId": "min", "unitLabel": "分鐘" }]
}
```

- `currentStreak`：只看排程日、略過未排程日，從今天往回數連續達標的排程日；今天還沒達標不算中斷。
- `longestStreak`：歷史最長連續達標排程日數。
- `completedDays`（每個習慣）：達標的習慣日數；最外層的 `completedDays` 是至少一個習慣達標的日期數（依日期去重）。
- `totalQuantity`：所有有效打卡的總量，單位為該習慣的單位；勾選型是次數。
- 依目前的目標與排程計算（與每日進度一致）；停用的習慣不列出。

## 權限

- `pets`、`pet_interactions`、`food_transactions`：本人可讀（主人也看得到好友來餵的互動紀錄，但看不到好友的飼料）；`pet_types`、`pet_rules`：登入者可讀。好友的寵物只能透過 `list_friend_pets` 讀。
- 這五張表前端都不能直接新增、修改、刪除，只能透過上面的函式。
- 飼料交易一定有來源：獎勵必須有 `habit_id`＋`habit_date` 且屬於習慣主人；扣款必須連到一筆餵食互動且屬於餵食者。
- 互動紀錄的資料庫檢查（12/14）：主人自己的互動沒有 `friend_feed_date`；非主人的互動必須是餵食、有已接受的好友關係，且 `friend_feed_date` 等於主人時區的當天。

## 驗收

`supabase/tests/c_pet_feeding_test.sql`（交易回滾，不留資料），最後顯示「C 寵物與飼料測試全部通過」。涵蓋：種類與名字檢查、領養重送、25＋35 分鐘達標發一次飼料、勾選型同日重送不重複發、飼料不足拒絕且不留紀錄、餵食扣款與加經驗、餵食重送不重複扣款、一次跨兩級並進入成長期、經驗＝互動總和、每次餵食恰一筆扣款、連續天數（補登、今天未達標不中斷）、累積天數與累積量、跨帳號看不到也不能餵、前端不能直接寫表、未登入拒絕、資料庫層的來源檢查與每習慣日一筆獎勵。

`supabase/tests/c_friend_feeding_test.sql`（交易回滾），最後顯示「C 好友餵食測試全部通過」。涵蓋：反方向邀請的已接受好友看得到並可餵、等待中的邀請看不到也不能餵、好友餵食扣訪客飼料並加主人寵物經驗、重送不重複扣款、同一天第二次 `ALREADY_FED_TODAY` 且不留紀錄、另一隻仍可餵、訪客飼料不足、主人改時區後依主人日期換日、好友餵食一次跨兩級、主人看得到好友的互動但看不到好友的飼料、解除好友後不能餵但重送拿回原結果、前端不能直接寫表、未登入拒絕、資料庫層檢查（非好友、主人帶日期、好友缺日期、同日兩筆）。
