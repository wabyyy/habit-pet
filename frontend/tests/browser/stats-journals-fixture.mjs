// UI/SDK contract fixture; it does not replace C/D's live SQL and RLS tests.
export function createNotebookBackend() {
  return {
    stats: new Map(),
    journals: new Map(),
    calls: [],
    nextId: 7000,
    failStats: false,
    failRead: false,
    failWrite: false,
    dropWrite: false,
    writeGate: null,
  };
}
export function ownerJournals(backend, owner) {
  if (!backend.journals.has(owner)) backend.journals.set(owner, []);
  return backend.journals.get(owner);
}
export async function installNotebookApi(context, backend) {
  await context.route(
    "https://hpfyjnxjkjjpkcwcdyrq.supabase.co/rest/v1/**",
    async (route) => {
      const request = route.request(),
        url = new URL(request.url()),
        path = url.pathname;
      if (
        !path.endsWith("/journals") &&
        !path.endsWith("/rpc/list_habit_stats")
      )
        return route.fallback();
      const send = (data, status = 200) =>
        route.fulfill({
          status,
          contentType: "application/json",
          body: JSON.stringify(data),
        });
      if (request.method() === "OPTIONS") return send({});
      const token = request.headers().authorization || "";
      const id = JSON.parse(
        Buffer.from(token.split(".")[1], "base64url").toString(),
      ).sub;
      const payload = ["POST", "PATCH"].includes(request.method())
        ? request.postDataJSON()
        : null;
      backend.calls.push({
        id,
        path,
        method: request.method(),
        payload,
        params: Object.fromEntries(url.searchParams),
      });
      if (path.endsWith("/rpc/list_habit_stats")) {
        if (backend.failStats)
          return send(
            { code: "PGRST000", message: "fixture stats unavailable" },
            503,
          );
        return send(
          backend.stats.get(id) || {
            today: "2026-12-10",
            completedDays: 0,
            habits: [],
          },
        );
      }
      const entries = ownerJournals(backend, id);
      if (request.method() === "GET") {
        if (backend.failRead)
          return send({ message: "fixture journal read unavailable" }, 503);
        if (url.searchParams.get("user_id") !== `eq.${id}`)
          return send({ code: "42501" }, 403);
        let rows = entries.filter((entry) =>
          url.searchParams
            .getAll("entry_date")
            .every((filter) =>
              filter.startsWith("gte.")
                ? entry.entry_date >= filter.slice(4)
                : filter.startsWith("lte.")
                  ? entry.entry_date <= filter.slice(4)
                  : true,
            ),
        );
        rows.sort(
          (a, b) =>
            b.entry_date.localeCompare(a.entry_date) ||
            Number(b.id) - Number(a.id),
        );
        const offset = Number(url.searchParams.get("offset") || 0),
          limit = Number(url.searchParams.get("limit") || 1000);
        return send(rows.slice(offset, offset + limit));
      }
      if (backend.failWrite)
        return send({ code: "42501", message: "fixture denied" }, 403);
      let row;
      if (request.method() === "POST") {
        if (
          payload.user_id !== id ||
          Object.keys(payload).sort().join(",") !==
            "content,entry_date,mood,user_id"
        )
          return send({ code: "42501" }, 403);
        row = { ...payload, id: String(backend.nextId++) };
        entries.push(row);
      } else if (request.method() === "PATCH") {
        if (
          url.searchParams.get("user_id") !== `eq.${id}` ||
          Object.keys(payload).sort().join(",") !== "content,entry_date,mood"
        )
          return send({ code: "42501" }, 403);
        row = entries.find(
          (entry) => `eq.${entry.id}` === url.searchParams.get("id"),
        );
        if (row) Object.assign(row, payload);
      } else throw Error("Unexpected journal method " + request.method());
      await backend.writeGate;
      if (request.failure()) return;
      if (backend.dropWrite) {
        backend.dropWrite = false;
        return route.abort("failed");
      }
      return send(
        request.headers().accept?.includes("vnd.pgrst.object")
          ? row || null
          : row
            ? [row]
            : [],
      );
    },
  );
}
