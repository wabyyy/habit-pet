import { getSharedSupabaseClient } from "./supabase-client.js";
import {
  JournalError,
  normalizeJournal,
  validJournalDate as validDate,
} from "../domain/journals.js";
export { JournalError, normalizeJournal } from "../domain/journals.js";

export function getJournalService() {
  return createSupabaseJournalService(getSharedSupabaseClient());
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

export function createSupabaseJournalService(
  client,
  { expectedUserId, signal } = {},
) {
  if (!client?.auth || !client?.from)
    throw new TypeError("A shared Supabase client is required");

  function assertLive() {
    if (signal?.aborted)
      throw new JournalError("UNAUTHENTICATED", "登入狀態已改變，請重新登入。");
  }
  function request(query) {
    assertLive();
    return signal ? query.abortSignal(signal) : query;
  }
  async function currentUser() {
    assertLive();
    const { data, error } = await client.auth.getUser();
    assertLive();
    if (
      error ||
      !data?.user ||
      (expectedUserId && data.user.id !== expectedUserId)
    )
      throw new JournalError("UNAUTHENTICATED", "請先登入，才能使用雲端日記。");
    return data.user;
  }

  return {
    mode: "supabase",

    async listJournals({ from, to, offset = 0, limit } = {}) {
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
      if (
        !Number.isSafeInteger(offset) ||
        offset < 0 ||
        (limit !== undefined &&
          (!Number.isSafeInteger(limit) || limit < 1 || limit > 100))
      )
        throw new JournalError("VALIDATION_ERROR", "日記分頁範圍無效。");

      let query = client
        .from("journals")
        .select("id,entry_date,mood,content")
        .eq("user_id", user.id);
      if (from) query = query.gte("entry_date", from);
      if (to) query = query.lte("entry_date", to);
      query = query
        .order("entry_date", { ascending: false })
        .order("id", { ascending: false });
      if (limit !== undefined) query = query.range(offset, offset + limit - 1);
      const { data, error } = await request(query);
      assertLive();
      if (error) throw failure(error);
      return (data || []).map(mapDatabaseJournal);
    },

    async createJournal(input) {
      const user = await currentUser();
      const safe = normalizeJournal(input);
      const { data, error } = await request(
        client
          .from("journals")
          .insert({
            user_id: user.id,
            entry_date: safe.entryDate,
            mood: safe.mood,
            content: safe.content,
          })
          .select("id,entry_date,mood,content")
          .single(),
      );
      assertLive();
      if (error) throw failure(error);
      return mapDatabaseJournal(data);
    },

    async updateJournal(id, input) {
      if (!/^\d+$/.test(String(id)))
        throw new JournalError("NOT_FOUND", "日記編號無效。");
      const user = await currentUser();
      const safe = normalizeJournal(input);
      const { data, error } = await request(
        client
          .from("journals")
          .update({
            entry_date: safe.entryDate,
            mood: safe.mood,
            content: safe.content,
          })
          .eq("id", String(id))
          .eq("user_id", user.id)
          .select("id,entry_date,mood,content")
          .maybeSingle(),
      );
      assertLive();
      if (error) throw failure(error);
      if (!data)
        throw new JournalError("NOT_FOUND", "日記不存在或沒有操作權限。");
      return mapDatabaseJournal(data);
    },
  };
}
