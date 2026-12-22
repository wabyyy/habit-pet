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
  | "moon"
  | "tooth"
  | "soap"
  | "pills"
  | "tidy"
  | "bed"
  | "fruit"
  | "salad"
  | "pan"
  | "shoe"
  | "bike"
  | "study"
  | "work"
  | "paint"
  | "music"
  | "camera"
  | "tea"
  | "petcare"
  | "talk"
  | "lotus"
  | "save";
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
  /** A uses the current database unit to read completion history. */
  progressUnitId?: string;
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
  /** Read-only all-scheduled-habits summary; separate from per-habit C stats. */
  getDailyCompletion?(): Promise<DailyCompletionSummary>;
  /** Existing server-issued award only; null means none, errors mean unknown. */
  getHabitReward?(habitId: string, habitDate: string): Promise<number | null>;
  /** Account workspace disposes in-flight requests on logout/account switch. */
  dispose?(): void;
  /** 僅本機測試服務提供，不得接到雲端資料刪除。 */
  resetDemoData?(): Promise<void>;
  listActivities(options?: { date?: string }): Promise<Activity[]>;
  recordActivity(
    input: ActivityInput,
    options?: {
      requestId?: string;
      expectedRevision?: number;
      includeCompletionSnapshot?: boolean;
    },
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
  /** Optional A-side metadata; never sent to record_activity. */
  completionBefore?: CompletionStatus;
}
export interface CompletionStatus {
  date: string;
  total: number;
  completed: number;
  known: boolean;
  allCompleted: boolean;
}
export interface DailyCompletionSummary extends CompletionStatus {
  previousStreak: number;
  streak: number;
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

/** Optional operation overrides for compatibility tests or alternate deployments. */
export interface FriendshipRpcContract {
  search?: {
    codeParam: string;
    userIdField: string;
    nicknameField?: string;
  };
  respond?: {
    idParam: string;
    decisionParam: string;
    accept: string;
    reject: string;
    rejectedStatus?: string;
  };
  remove?: { idParam: string };
}

export interface FriendshipServiceOptions {
  expectedUserId?: string;
  signal?: AbortSignal;
  /** Omitted operations use the established Production parameter names and values. */
  rpcContract?: FriendshipRpcContract;
}

export interface Friendship {
  id: string;
  requesterId: string;
  recipientId: string;
  counterpartId: string;
  status: string;
  requestedAt: string;
  respondedAt: string | null;
}

export interface FriendshipPage {
  offset?: number;
  limit?: number;
}

export interface FriendshipService {
  searchUserByFriendCode(
    code: string,
  ): Promise<{ userId: string; nickname: string | null }>;
  sendFriendRequest(recipientId: string): Promise<Friendship>;
  listFriendRequests(page?: FriendshipPage): Promise<{
    incoming: Friendship[];
    outgoing: Friendship[];
  }>;
  listFriends(page?: FriendshipPage): Promise<Friendship[]>;
  listFriendDisplayNames(): Promise<
    Array<{ userId: string; nickname: string | null }>
  >;
  respondFriendRequest(
    id: string,
    decision: "accept" | "reject",
  ): Promise<Friendship | null>;
  removeFriend(id: string): Promise<true>;
}

export interface FriendVisitServiceOptions {
  expectedUserId?: string;
  signal?: AbortSignal;
}

export interface PetFeedingHistoryEntry {
  /** The bigint interaction ID serialized as text. */
  id: string;
  /** The current nickname, or null when the profile or nickname is unavailable. */
  feederNickname: string | null;
  /** Timestamp with time zone from the stored interaction. */
  occurredAt: string;
}

export interface FriendVisitService {
  listPetFeedingHistory(petId: string): Promise<PetFeedingHistoryEntry[]>;
}
