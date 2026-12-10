export type Period = "morning" | "noon" | "evening";
export type IconId =
  | "cup"
  | "book"
  | "dumbbell"
  | "leaf"
  | "pen"
  | "sun"
  | "headphones"
  | "plant"
  | "moon";
export type HabitGoal =
  { type: "check" } | { type: "quantity"; target: number; unitId: string };
export interface HabitInput {
  name: string;
  period: Period;
  iconId: IconId;
  weekdays: number[];
  goal: HabitGoal;
}
export interface Habit extends HabitInput {
  id: string;
  revision: number;
  createdOn: string;
  createdAt: string;
  updatedAt: string;
  todayProgress?: { date: string; value: number; isCompleted: boolean } | null;
}
export interface HabitService {
  mode?: "local" | "supabase";
  storageKey?: string;
  timezone?: string;
  accountNickname?: string;
  activityReady?: boolean;
  activityNotesMaxLength?: number;
  journals?: JournalService;
  listHabitStats?(): Promise<HabitStats>;
  /** Account workspace disposes in-flight requests on logout/account switch. */
  dispose?(): void;
  /** 僅本機測試服務提供，不得接到雲端資料刪除。 */
  resetDemoData?(): Promise<void>;
  listActivities(options?: { date?: string }): Promise<Activity[]>;
  recordActivity(
    input: ActivityInput,
    options?: { requestId?: string; expectedRevision?: number },
  ): Promise<Activity>;
  listUnits(): Promise<Array<{ id: string; label: string }>>;
  listHabits(options?: {
    date?: string;
    scheduledOnly?: boolean;
    includeProgress?: boolean;
  }): Promise<Habit[]>;
  createHabit(
    input: HabitInput,
    options?: { requestId?: string },
  ): Promise<Habit>;
  updateHabit(
    id: string,
    input: HabitInput,
    options?: { expectedRevision?: number },
  ): Promise<Habit>;
}
export interface JournalInput {
  entryDate: string;
  mood: string;
  content: string;
}
export interface Journal extends JournalInput {
  id: string;
}
export interface JournalService {
  mode: "supabase";
  listJournals(options?: {
    from?: string;
    to?: string;
    offset?: number;
    limit?: number;
  }): Promise<Journal[]>;
  createJournal(input: JournalInput): Promise<Journal>;
  updateJournal(id: string, input: JournalInput): Promise<Journal>;
}
export interface MountOptions {
  service?: HabitService;
  timezone?: string;
}
export interface HabitStats {
  today: string;
  completedDays: number;
  habits: Array<{
    habitId: string;
    currentStreak: number;
    longestStreak: number;
    completedDays: number;
    totalQuantity: number;
    unitId: string;
    unitLabel: string;
  }>;
}

/** ISO 8601 timestamp 必須含 Z 或 offset；畫面 datetime-local 先依帳號時區轉換。 */
export interface ActivityInput {
  habitId: string;
  quantity: number;
  /** 活動實際完成時刻；分鐘型以此減 quantity 推算開始。 */
  occurredAt: string;
  notes?: string;
}
export interface Activity extends ActivityInput {
  id: string;
  name: string;
  iconId: string;
  goalType: "check" | "quantity";
  unitId: string;
  unitLabel: string;
  habitDate: string;
  submittedAt: string;
}
/** C 提供登入帳號範圍內的 API；完整契約見 docs/a/WEEK3_INTEGRATION.md。 */
export interface ActivityApi {
  listDailyProgress(options: {
    date: string;
  }): Promise<Array<{ habitId: string; value: number; isCompleted: boolean }>>;
  listActivities(options?: { date?: string }): Promise<Activity[]>;
  recordActivity(
    input: ActivityInput,
    options: { requestId: string; expectedRevision: number },
  ): Promise<Activity>;
}
