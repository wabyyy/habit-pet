# 小組同步現況（2026-12-02）

- 共用程式碼：https://github.com/wabyyy/habit-pet 。Google Drive 不再更新。
- 正式網址：https://slow-days-companion.vercel.app 。Vercel 已連接 GitHub；main 合併後由部署狀態確認是否更新，不能只看 PR 已合併。
- A 這次的工作在 feat/a-week3-checkins，交付活動輸入、兩種目標打卡、每日狀態與活動時間軸。PR 合併前，正式網址仍是原 main 版本，請用分支預覽驗收。
- A 入口使用本機資料；新活動與設定不會跨瀏覽器／跨裝置同步。
- C 尚未提供活動提交、每日狀態與活動查詢 API。本週留下明確的 ActivityApi 注入介面，詳見 [串接文件](WEEK3_INTEGRATION.md)。
- B 的登入前端尚未在 main 合併；B/D 之後將同一個登入 client 與 profiles 時區傳給 A。切換帳號時需解除舊模組後重新掛載。
- D 的日記工作在另一個 PR，這次不修改或合併。
- Supabase：habit-pet，ref hpfyjnxjkjjpkcwcdyrq，13 張表。本週沒有新增 migration、改 RLS 或 Auth。
- 先前習慣設定 migration 已套用，請勿重跑。activity_logs／habit_checkins 雖已存在，但尚無本次所需的普通帳號讀寫政策與提交 RPC；不是只填 key 就已完成雲端串接。
- 本機開發：frontend/ 執行 npm ci、npm run dev，預設 http://localhost:5173 。需要該電腦的開發伺服器持續執行。
- 舊 Sites 網址與 Vercel 是不同來源，本機資料不會自行搬移。小組以 GitHub／Vercel 為共同版本。
