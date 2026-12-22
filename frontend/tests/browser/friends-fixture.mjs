// D's documented HTTP contract. These rows never reach the real Supabase project.
export function createFriendsBackend() {
  return { rows: [], nextId: 8000, calls: [], fail: false, searchGate: null };
}
export async function installFriendsApi(context, friends, cloud) {
  await context.route("**/rest/v1/**", async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    const name = url.pathname.split("/").at(-1);
    if (
      ![
        "friendships",
        "search_user_by_friend_code",
        "send_friend_request",
        "respond_friend_request",
        "remove_friend",
        "get_friend_display_names",
        "list_friend_pets",
      ].includes(name)
    )
      return route.fallback();
    const send = (data, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(data),
      });
    if (request.method() === "OPTIONS") return send({});
    const owner = JSON.parse(
      Buffer.from(
        request.headers().authorization.split(".")[1],
        "base64url",
      ).toString(),
    ).sub;
    const payload = request.method() === "POST" ? request.postDataJSON() : null;
    friends.calls.push({
      owner,
      name,
      payload,
      params: Object.fromEntries(url.searchParams),
    });
    if (friends.fail) return send({ code: "PGRST000" }, 503);
    const related = (row) =>
      [row.requester_id, row.recipient_id].includes(owner);
    if (name === "list_friend_pets") {
      return send({
        foodBalance: 40,
        feedCost: 20,
        feedExperience: 15,
        friends: friends.rows
          .filter((r) => related(r) && r.status === "accepted")
          .map((r) => {
            const userId =
              r.requester_id === owner ? r.recipient_id : r.requester_id;
            return {
              userId,
              nickname: cloud.profiles.get(userId)?.nickname,
              pets: ["dog", "cat"].map((typeCode, i) => ({
                id: String(101 + i),
                name: i ? "麻糬" : "布丁",
                typeCode,
                typeName: i ? "貓咪" : "狗狗",
                stage: i ? "adult" : "young",
                level: i ? 5 : 3,
                experience: i ? 400 : 200,
                experienceInLevel: 0,
                experiencePerLevel: 100,
                fedToday: !!i,
              })),
            };
          }),
      });
    }
    if (name === "friendships") {
      if (!url.searchParams.get("or")?.includes(owner))
        return send({ code: "42501" }, 403);
      let rows = friends.rows.filter(related);
      for (const field of ["status", "id"]) {
        const value = url.searchParams.get(field);
        if (value) rows = rows.filter((row) => `eq.${row[field]}` === value);
      }
      rows.sort((a, b) => Number(b.id) - Number(a.id));
      const offset = Number(url.searchParams.get("offset") || 0),
        limit = Number(url.searchParams.get("limit") || 50);
      return send(rows.slice(offset, offset + limit));
    }
    if (name === "get_friend_display_names") {
      const ids = new Set(
        friends.rows
          .filter((r) => related(r) && r.status !== "declined")
          .map((r) =>
            r.requester_id === owner ? r.recipient_id : r.requester_id,
          ),
      );
      return send(
        [...ids].map((id) => ({
          user_id: id,
          nickname: cloud.profiles.get(id)?.nickname || null,
        })),
      );
    }
    if (name === "search_user_by_friend_code") {
      await (typeof friends.searchGate === "function"
        ? friends.searchGate(payload.p_friend_code)
        : friends.searchGate);
      if (request.failure()) return;
      const profile = [...cloud.profiles.values()].find(
        (p) => p.friend_code === payload.p_friend_code,
      );
      return send(
        profile ? [{ user_id: profile.id, nickname: profile.nickname }] : [],
      );
    }
    if (name === "send_friend_request") {
      const target = payload.p_recipient_id;
      const prior = friends.rows.find(
        (r) =>
          [r.requester_id, r.recipient_id].includes(owner) &&
          [r.requester_id, r.recipient_id].includes(target),
      );
      if (prior && prior.status !== "declined")
        return send({ code: "23505" }, 409);
      if (prior) friends.rows = friends.rows.filter((r) => r !== prior);
      const row = {
        id: String(friends.nextId++),
        requester_id: owner,
        recipient_id: target,
        status: "pending",
        requested_at: "2026-12-10T09:00:00Z",
        responded_at: null,
      };
      friends.rows.push(row);
      return send([row]);
    }
    const row = friends.rows.find(
      (r) => r.id === payload.p_friendship_id && related(r),
    );
    if (!row) return send({ code: "42501" }, 403);
    if (name === "respond_friend_request") {
      if (row.recipient_id !== owner || row.status !== "pending")
        return send({ code: "40001" }, 409);
      row.status = payload.p_response;
      row.responded_at = "2026-12-10T09:01:00Z";
      return send(row.status);
    }
    friends.rows = friends.rows.filter((r) => r !== row);
    return send(true);
  });
}
