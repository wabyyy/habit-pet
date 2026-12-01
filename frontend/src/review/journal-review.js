import { createSupabaseJournalService } from "../services/journal-service.js";
export const REVIEW_HEAD = "d59b18f943c0dab81ca439d6193e0e8c82ab56b6";
export const CASES = [
  ["create-A", "甲：新增測試日記"],
  ["read-A", "甲：查閱剛新增的日記"],
  ["update-A", "甲：修改並重新讀取"],
  ["create-B", "乙：新增測試日記"],
  ["read-B", "乙：查閱剛新增的日記"],
  ["update-B", "乙：修改並重新讀取"],
  ["cross-read-A", "甲：讀不到乙的測試日記"],
  ["cross-read-B", "乙：讀不到甲的測試日記"],
  ["cross-update-A", "甲：改不到乙的測試日記"],
  ["cross-update-B", "乙：改不到甲的測試日記"],
  ["anonymous", "未登入：讀不到兩篇測試日記"],
];
export class ReviewError extends Error {
  constructor(message, status = "blocked") {
    super(message);
    this.status = status;
  }
}
export function publicError(error) {
  if (error instanceof ReviewError || error?.name === "JournalError")
    return error.message;
  if (error?.code === "23505")
    return "測試日期已有日記，請重新新增以選擇其他日期。";
  return "操作未完成，請確認網路、帳號與資料庫設定後再試一次。";
}
export function createJournalReview({
  makeClient,
  now = () => new Date(),
  runId = globalThis.crypto.randomUUID().slice(0, 8),
}) {
  const slots = Object.fromEntries(
    ["A", "B"].map((alias) => {
      const client = makeClient(alias);
      return [
        alias,
        {
          alias,
          client,
          service: createSupabaseJournalService(client),
          user: null,
          fixture: null,
        },
      ];
    }),
  );
  const anon = makeClient("anonymous");
  const marker = `[PR4-${runId}] `;
  const results = new Map();
  const createdIds = [];
  let busy = false;
  const label = (alias) => (alias === "A" ? "甲" : "乙");
  const record = (id, status, detail) =>
    results.set(id, { id, status, detail, at: now().toISOString() });
  const requireSlot = (alias) => {
    const s = slots[alias];
    if (!s?.user) throw new ReviewError(`請先登入${label(alias)}帳號。`);
    return s;
  };
  const requireFixture = (alias) => {
    const s = requireSlot(alias);
    if (!s.fixture)
      throw new ReviewError(`請先用${label(alias)}帳號新增一篇測試日記。`);
    return s;
  };
  async function action(fn) {
    if (busy) throw new ReviewError("上一個測試還在執行，請稍候。");
    busy = true;
    try {
      return await fn();
    } finally {
      busy = false;
    }
  }
  async function witness(s) {
    const { data: auth, error: authError } = await s.client.auth.getUser();
    if (authError || auth?.user?.id !== s.user.id)
      throw new ReviewError("登入狀態已變更，請重新登入兩個測試帳號。");
    const { data, error } = await s.client
      .from("journals")
      .select("id,user_id,entry_date,mood,content")
      .eq("id", s.fixture.id)
      .single();
    if (
      error ||
      !data ||
      data.user_id !== s.user.id ||
      !data.content.startsWith(marker)
    )
      throw new ReviewError(
        "無法確認本人建立的測試日記仍存在；權限測試尚未開始。",
      );
    return data;
  }
  function invalidateSecurity() {
    for (const [id] of CASES)
      if (id.startsWith("cross-") || id === "anonymous") results.delete(id);
  }
  async function expectHidden(id, request) {
    try {
      const { data, error } = await request();
      if (error && error.code !== "42501") throw error;
      if (!error && !Array.isArray(data))
        throw new ReviewError("回應格式不正確。");
      if (!error && data.length > 0) {
        record(
          id,
          "fail",
          "取得了另一個帳號的測試資料或成功更新了它，請交由 D 修正。",
        );
      } else
        record(
          id,
          "pass",
          error ? "資料庫拒絕存取。" : "未取得任何測試資料，也未更新資料。",
        );
    } catch {
      record(
        id,
        "blocked",
        "請求未完成；不能當作權限隔離通過，請重試或交由 D 檢查。",
      );
    }
  }
  return {
    snapshot() {
      return {
        busy,
        runId,
        slots: Object.values(slots).map((s) => ({
          alias: s.alias,
          loggedIn: !!s.user,
          userSuffix: s.user?.id.slice(-6),
          fixture: s.fixture ? structuredClone(s.fixture) : null,
        })),
        results: CASES.map(([id, title]) => ({
          id,
          title,
          ...(results.get(id) || { status: "pending", detail: "尚未測試" }),
        })),
      };
    },
    async login(alias, email, password) {
      return action(async () => {
        const s = slots[alias];
        if (!s) throw new ReviewError("帳號代號無效。");
        const { error } = await s.client.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error)
          throw new ReviewError(
            "登入未成功，請確認帳密、信箱驗證狀態與測試帳號是否可用。",
          );
        const { data, error: verifyError } = await s.client.auth.getUser();
        if (verifyError || !data?.user)
          throw new ReviewError("未能確認登入身分，請再試一次。");
        const other = slots[alias === "A" ? "B" : "A"];
        if (other.user?.id === data.user.id) {
          await s.client.auth.signOut({ scope: "local" });
          throw new ReviewError("甲、乙必須使用兩個不同的測試帳號。");
        }
        s.user = { id: data.user.id };
        s.fixture = null;
        for (const prefix of ["create", "read", "update"])
          results.delete(`${prefix}-${alias}`);
        invalidateSecurity();
      });
    },
    async logout(alias) {
      return action(async () => {
        const s = slots[alias];
        try {
          await s.client.auth.signOut({ scope: "local" });
        } finally {
          s.user = null;
          s.fixture = null;
          for (const prefix of ["create", "read", "update"])
            results.delete(`${prefix}-${alias}`);
          invalidateSecurity();
        }
      });
    },
    async create(alias) {
      return action(async () => {
        const s = requireSlot(alias);
        if (s.fixture)
          throw new ReviewError("這個帳號已有本次測試日記，請接著查閱與修改。");
        try {
          const used = new Set(
            (
              await s.service.listJournals({
                from: "2099-01-01",
                to: "2099-12-31",
              })
            ).map((j) => j.entryDate),
          );
          let date;
          for (let day = 0; day < 365; day++) {
            const value = new Date(Date.UTC(2099, 0, day + 1))
              .toISOString()
              .slice(0, 10);
            if (!used.has(value)) {
              date = value;
              break;
            }
          }
          if (!date)
            throw new ReviewError(
              "2099 年的測試日期已用完，請聯絡 D 整理測試資料。",
            );
          const input = {
            entryDate: date,
            mood: "平靜",
            content: marker + label(alias) + "帳號新增的測試日記。",
          };
          const row = await s.service.createJournal(input);
          if (
            !row?.id ||
            row.content !== input.content ||
            row.entryDate !== date
          )
            throw new ReviewError("新增回傳內容不完整，尚未確認成功。", "fail");
          s.fixture = { ...row, text: label(alias) + "帳號新增的測試日記。" };
          createdIds.push({ alias, id: row.id, entryDate: date });
          record(
            `create-${alias}`,
            "pass",
            `已新增專用測試日記，編號 ${row.id}。`,
          );
          invalidateSecurity();
        } catch (error) {
          record(
            `create-${alias}`,
            error.status || "blocked",
            publicError(error),
          );
          throw error;
        }
      });
    },
    async read(alias) {
      return action(async () => {
        const s = requireFixture(alias);
        try {
          const rows = await s.service.listJournals({
            from: s.fixture.entryDate,
            to: s.fixture.entryDate,
          });
          const row = rows.find((j) => j.id === s.fixture.id);
          if (
            !row ||
            row.content !== s.fixture.content ||
            row.mood !== s.fixture.mood
          )
            throw new ReviewError(
              "未讀到剛才儲存的相同內容，請交由 D 確認。",
              "fail",
            );
          record(
            `read-${alias}`,
            "pass",
            "從資料庫重新讀到本人日記，日期、心情與內容一致。",
          );
          return row;
        } catch (error) {
          record(
            `read-${alias}`,
            error.status || "blocked",
            publicError(error),
          );
          throw error;
        }
      });
    },
    async update(alias, { mood, text }) {
      return action(async () => {
        const s = requireFixture(alias);
        try {
          await witness(s);
          const trimmed = typeof text === "string" ? text.trim() : "";
          if (!trimmed) throw new ReviewError("請填寫修改後的測試內容。");
          const input = {
            entryDate: s.fixture.entryDate,
            mood,
            content: marker + trimmed,
          };
          const updated = await s.service.updateJournal(s.fixture.id, input);
          const rows = await s.service.listJournals({
            from: input.entryDate,
            to: input.entryDate,
          });
          const saved = rows.find((j) => j.id === updated.id);
          if (
            !saved ||
            saved.content !== input.content ||
            saved.mood !== mood.trim()
          )
            throw new ReviewError(
              "修改後重讀的內容不一致，尚未確認成功。",
              "fail",
            );
          s.fixture = { ...saved, text: trimmed };
          record(
            `update-${alias}`,
            "pass",
            "修改已儲存，重新查閱後心情與內容一致。",
          );
          invalidateSecurity();
        } catch (error) {
          record(
            `update-${alias}`,
            error.status || "blocked",
            publicError(error),
          );
          throw error;
        }
      });
    },
    async checkIsolation() {
      return action(async () => {
        invalidateSecurity();
        const a = requireFixture("A"),
          b = requireFixture("B");
        const witnesses = await Promise.all([witness(a), witness(b)]);
        for (const [actor, other, index] of [
          [a, b, 1],
          [b, a, 0],
        ]) {
          await expectHidden(`cross-read-${actor.alias}`, () =>
            actor.client
              .from("journals")
              .select("id")
              .eq("id", other.fixture.id),
          );
          // 只原樣更新本頁新建的測試日記；刻意不加 user_id 篩選，才能驗證真正 RLS。
          await expectHidden(`cross-update-${actor.alias}`, () =>
            actor.client
              .from("journals")
              .update({ content: witnesses[index].content })
              .eq("id", other.fixture.id)
              .select("id"),
          );
        }
        await expectHidden("anonymous", () =>
          anon
            .from("journals")
            .select("id")
            .in("id", [a.fixture.id, b.fixture.id]),
        );
      });
    },
    report() {
      return {
        pr: 4,
        reviewedHead: REVIEW_HEAD,
        runId,
        capturedAt: now().toISOString(),
        scope: "日記 API 與本頁建立資料的 journals 權限檢查",
        results: CASES.map(([id, title]) => ({
          id,
          title,
          ...(results.get(id) || { status: "pending", detail: "尚未測試" }),
        })),
        testRows: structuredClone(createdIds),
        notVerified: [
          "PR4 migration 套用與正式權限盤點",
          "habits／activity_logs 的實體測試資料隔離",
          "B 登入及 A 日記正式畫面整合",
        ],
        cleanup:
          "測試日記留在資料庫；請 D 依 testRows 確認後清理。本頁不新增刪除權限。",
      };
    },
  };
}
