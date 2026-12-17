# Habit Pet 🐾

習慣養成 × 寵物成長，四人共同開發的資料庫課程專案。

> 登入後可使用 C API 的雲端習慣、打卡及活動時間軸，既有本機草稿仍保留。D 的個人資料同步與日記 API 共用登入 session。本分支也接入已確認的登入與貓狗小夥伴設計，保留 B 的領養流程與寵物互動設計。操作與驗收方式見 [雲端習慣測試說明](docs/integration/CLOUD_HABITS.md)、[D 日記 API](docs/d/JOURNALS.md)及 [登入與寵物介面整合](docs/integration/COZY_UI.md)。

本週 A 已串接每個習慣的連續／累積達標與活動量，加入活動習慣篩選，並完成心情日記新增、查看及修改。操作與分類見 [A 本週串接說明](docs/a/WEEK4_STATS_JOURNALS.md)。

A 已補齊歷史補登、三種統計與跨日畫面邊界；休息日不增加也不切斷依排程計算的連續紀錄。驗收與唯讀測試見 [歷史及跨日說明](docs/a/HISTORY_BOUNDARIES.md)。

今天全部排程習慣達標後，會播放手繪圓球與淡光暈的成就動畫，顯示真實連續天數及完成度。規則、程式分類與驗收見 [每日全數達標動畫](docs/a/DAILY_COMPLETION.md)。

B 好友頁與習慣達標飼料提示已整合，保留統計、日記、跨日與原成就動畫。操作及兩帳號驗收見 [好友與飼料提示整合](docs/integration/B_FRIENDS_REWARDS.md)。

## 技術與目標

- 前端：原生 HTML、CSS、JavaScript。
- 資料庫與登入：Supabase。
- 網站部署：Vercel，現有展示 https://slow-days-companion.vercel.app 。Git 自動部署的設定與驗收見 [部署說明](docs/a/DEPLOYMENT.md)。
- 目標交付：2026/12/31。

## 功能範圍

- 習慣設定、活動紀錄、每日打卡與累積達標天數。
- 完成目標取得飼料、餵食寵物與寵物逐步成長。
- 日記、個人資料與好友互動。
- 各功能細節與成長規則由組內確認後實作。

## 四人分工

A–D 為工作代號，對應的 GitHub 帳號待組內填入。共用檔案修改前先告知其他人。

| 代號 | 主要工作     | 負責內容                                   | GitHub 帳號 |
| ---- | ------------ | ------------------------------------------ | ----------- |
| A    | 前端         | 首頁、習慣、活動紀錄、打卡、日記頁面、畫面整合、版本與部署管理       | wabyyy      |
| B    | 前端         | 登入、個人資料、寵物、餵食、好友頁面       | jlin0330        |
| C    | 後端／資料庫 | 習慣、活動、達標、飼料獎勵、寵物與餵食交易 | akaihaaco        |
| D    | 後端／資料庫 | 登入、個人資料、日記、好友關係與資料權限   | Sean        |

## 第一次開始

1. 接受本專案的協作者邀請。
2. 用 GitHub Desktop 的 **File → Clone repository** 複製專案；也可使用下方指令。
3. 從最新的 `main` 建立自己的功能分支。
4. 進入 `frontend/`，依下方方式安裝並執行。

```bash
git clone https://github.com/wabyyy/habit-pet.git
cd habit-pet
git switch -c feat/your-name-habits
```

## 資料夾與本機執行

| 路徑                                               | 用途                                                |
| -------------------------------------------------- | --------------------------------------------------- |
| `frontend/src/pages/`                              | A 的今日、設定與活動頁，B 加入登入、寵物、好友頁面 |
| `frontend/src/components/`、`frontend/src/styles/` | 共用畫面元件、插畫與響應式樣式                      |
| `frontend/src/services/`                           | 本機資料服務與 Supabase 串接介面                    |
| `frontend/scripts/`、`frontend/tests/`             | 開發、建置與測試                                    |
| `docs/a/`                                          | A 的串接、同步、部署與安全檢查狀態                  |
| `supabase/migrations/`                             | 已確認的資料庫變更紀錄，由 C／D 接續維護            |
| `docs/d/JOURNALS.md`                               | D 組日記 API、RLS 盤點與整合測試說明                |
| `docs/c/`                                         | C 的 API、[ERD 與關聯綱目](docs/c/ERD.md)、[資料庫啟動說明](docs/c/SETUP.md)、[測試清單](docs/c/TESTS.md) |

使用 Node.js 22 或以上的支援版本：

```bash
cd frontend
npm ci
npm run dev
```

瀏覽器開啟 `http://localhost:5173`。此網址需要該台電腦的開發伺服器正在執行。

```bash
npm run check
npm test
npm run build
```

打包結果在 `frontend/dist/`，不提交產物與 node_modules。Vercel 的 Root Directory 應設定為 `frontend`。

A／B 已共用登入 client；首頁、登入、個人資料與寵物頁可在同站導覽。A 習慣與活動透過 C API 使用登入帳號的雲端資料，D 個人資料讀寫 `public.profiles`，日記 API 沿用同一個 Supabase client。小夥伴已接 C 的雲端領養、飼料與餵食 API；飼料、經驗、等級與成長階段以伺服器為準，跨裝置重新整理可讀取。操作見 [小夥伴雲端串接](docs/integration/CLOUD_PETS.md)。資料庫已套用的變更請參閱 [C 變更紀錄](supabase/CHANGE_REVIEW.md)及 [D 變更紀錄](supabase/CHANGE_REVIEW_D.md)，請勿重複執行。前端設定僅含可公開的 publishable key。

## 每次協作流程

1. 開工前先更新 `main`，再從它建立新分支。
2. 分支依功能命名，例如 `feat/amy-login`、`feat/ben-pet`、`fix/checkin-date`。
3. 完成一小段可驗收的工作就 commit 並 push。
4. 到 GitHub 開 Pull Request，選擇合併至 `main`，填寫修改與測試方式。
5. 請一位組員檢查；處理衝突、確認可運作後再合併。
6. 合併後，其他組員更新自己的本機 `main`。

```bash
# 開始一項新功能前，先提交或妥善保存手上的修改
git switch main
git pull --ff-only origin main
git switch -c feat/your-name-feature

# 修改檔案後
git status
git add <這次要提交的檔案路徑>
git commit -m "feat: 新增習慣打卡"
git push -u origin feat/your-name-feature
```

上面的分支名稱與檔案路徑需換成自己的內容。GitHub Desktop 也可完成同樣操作。

## 共用檔案與資料庫

- `main` 作為整合版本；日常功能透過分支與 Pull Request 合併。這是協作約定，目前未設定強制分支保護。
- 改共用 CSS、導覽、Supabase client 或資料表欄位前，先在組內確認。
- Supabase 結構與 RLS 變更請保留版本化 SQL，建議放在 `supabase/migrations/`，並在 Pull Request 註明執行順序與影響。
- 已存在的 Supabase 資料表先確認現況，再修改；不要直接重建整個資料庫。
- 機密設定放在本機環境設定或部署平台中。不要提交資料庫密碼、service role／secret key、存取 token 或真實個資。
- 前端使用 Supabase publishable／anon key 時，資料存取由 RLS 政策限制；service role／secret key 僅可留在伺服器端。
- `.gitignore` 只會忽略尚未被追蹤的檔案。已提交的機密需移除並更換相關憑證。

## 待辦

- [x] 匯入 A 的本週程式碼；B／C／D 功能依後續 PR 加入。
- [x] 補上本機執行方式與不含機密值的設定範例。
- [ ] 確認 Supabase 既有結構並保存後續 SQL 變更。
- [ ] 建立各項功能的 Issue 與驗收條件。
- [ ] 串接 Vercel 並完成整合測試。
