import { getSharedSupabaseClient } from "./supabase-client.js";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function getJournalService() {
  return createSupabaseJournalService(getSharedSupabaseClient());
}

export class JournalError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "JournalError";
    this.code = code;
  }
}

function validDate(value) {
  if (!DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function normalizeJournal(input) {
  const entryDate = String(input?.entryDate || "");
  const mood = typeof input?.mood === "string" ? input.mood.trim() : "";
  const content =
    typeof input?.content === "string" ? input.content.trim() : "";
  if (!validDate(entryDate))
    throw new JournalError("VALIDATION_ERROR", "請選擇有效的日記日期。");
  if (!mood || [...mood].length > 32)
    throw new JournalError("VALIDATION_ERROR", "心情需要 1～32 個字元。");
  if (!content || [...content].length > 5000)
    throw new JournalError("VALIDATION_ERROR", "日記內容需要 1～5000 個字元。");
  return { entryDate, mood, content };
}

export function mapDatabaseJournal(row) {
  return {
    id: String(row.id),
    entryDate: row.entry_date,
    mood: row.mood,
    content: row.content,
  };
}

function failure(error) {
  if (["23502", "23514", "22007", "22008"].includes(error?.code))
    return new JournalError(
      "VALIDATION_ERROR",
      "日記的日期、心情或內容不符合規則。",
    );
  if (error?.code === "42501")
    return new JournalError("FORBIDDEN", "目前沒有操作這篇日記的權限。");
  if (["42703", "PGRST204"].includes(error?.code))
    return new JournalError(
      "CLOUD_SETUP_PENDING",
      "雲端日記功能尚未完成設定，請稍後再試。",
    );
  return new JournalError("CLOUD_ERROR", "雲端操作未完成，請確認網路後再試。");
}

export function createSupabaseJournalService(client) {
  if (!client?.auth || !client?.from)
    throw new TypeError("A shared Supabase client is required");

  async function currentUser() {
    const { data, error } = await client.auth.getUser();
    if (error || !data?.user)
      throw new JournalError("UNAUTHENTICATED", "請先登入，才能使用雲端日記。");
    return data.user;
  }

  return {
    mode: "supabase",

    async listJournals({ from, to } = {}) {
      const user = await currentUser();
      if (from !== undefined && !validDate(String(from)))
        throw new JournalError("VALIDATION_ERROR", "開始日期無效。");
      if (to !== undefined && !validDate(String(to)))
        throw new JournalError("VALIDATION_ERROR", "結束日期無效。");
      if (from && to && from > to)
        throw new JournalError(
          "VALIDATION_ERROR",
          "開始日期不可晚於結束日期。",
        );

      let query = client
        .from("journals")
        .select("id,entry_date,mood,content")
        .eq("user_id", user.id);
      if (from) query = query.gte("entry_date", from);
      if (to) query = query.lte("entry_date", to);
      const { data, error } = await query
        .order("entry_date", { ascending: false })
        .order("id", { ascending: false });
      if (error) throw failure(error);
      return (data || []).map(mapDatabaseJournal);
    },

    async createJournal(input) {
      const user = await currentUser();
      const safe = normalizeJournal(input);
      const { data, error } = await client
        .from("journals")
        .insert({
          user_id: user.id,
          entry_date: safe.entryDate,
          mood: safe.mood,
          content: safe.content,
        })
        .select("id,entry_date,mood,content")
        .single();
      if (error) throw failure(error);
      return mapDatabaseJournal(data);
    },

    async updateJournal(id, input) {
      if (!/^\d+$/.test(String(id)))
        throw new JournalError("NOT_FOUND", "日記編號無效。");
      const user = await currentUser();
      const safe = normalizeJournal(input);
      const { data, error } = await client
        .from("journals")
        .update({
          entry_date: safe.entryDate,
          mood: safe.mood,
          content: safe.content,
        })
        .eq("id", String(id))
        .eq("user_id", user.id)
        .select("id,entry_date,mood,content")
        .maybeSingle();
      if (error) throw failure(error);
      if (!data)
        throw new JournalError("NOT_FOUND", "日記不存在或沒有操作權限。");
      return mapDatabaseJournal(data);
    },
  };
}
