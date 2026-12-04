import { createCloudBackend, installCloudApi } from "./cloud-fixture.mjs";

// Fake HTTP Auth and REST: no requests reach the real project.
export const fixtureUsers = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    email: "a@example.test",
    nickname: "小葉",
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    email: "b@example.test",
    nickname: "小芽",
  },
];
export function userData(index = 0) {
  const u = fixtureUsers[index];
  return {
    id: u.id,
    email: u.email,
    aud: "authenticated",
    role: "authenticated",
    email_confirmed_at: "2026-01-01T00:00:00Z",
    created_at: "2026-01-01T00:00:00Z",
    app_metadata: { provider: "email" },
    user_metadata: { nickname: `舊 Auth 暱稱 ${index}`, timezone: "UTC" },
  };
}
export function fixtureSession(index = 0) {
  const user = userData(index),
    exp = 4102444800;
  const enc = (value) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  return {
    access_token: `${enc({ alg: "HS256", typ: "JWT" })}.${enc({ sub: user.id, aud: "authenticated", exp, session_id: "33333333-3333-4333-8333-333333333333" })}.fixture`,
    token_type: "bearer",
    refresh_token: `fixture-refresh-${index}`,
    expires_in: 3600,
    expires_at: exp,
    user,
  };
}
export async function mockAuth(
  context,
  { signedIn = false, backend = createCloudBackend() } = {},
) {
  for (const [index, user] of fixtureUsers.entries()) {
    if (!backend.profiles.has(user.id)) {
      backend.profiles.set(user.id, {
        id: user.id,
        nickname: user.nickname,
        timezone: "Asia/Taipei",
        friend_code: index ? "HP-BBBBBBBB" : "HP-AAAAAAAA",
      });
    }
  }
  const state = {
    index: 0,
    mailRateLimited: false,
    rejectLogin: false,
    failedUser: false,
    failedProfileRead: false,
    failedProfileWrite: false,
    requested: [],
    backend,
  };
  if (signedIn)
    await context.addInitScript((session) => {
      if (!localStorage.getItem("habit-pet-auth"))
        localStorage.setItem("habit-pet-auth", JSON.stringify(session));
    }, fixtureSession());
  await context.route(
    "https://hpfyjnxjkjjpkcwcdyrq.supabase.co/**",
    async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      state.requested.push({
        path: url.pathname,
        method: req.method(),
        redirectTo: url.searchParams.get("redirect_to"),
      });
      const send = (body, status = 200) =>
        route.fulfill({
          status,
          contentType: "application/json",
          body: JSON.stringify(body),
          headers: { "access-control-allow-origin": "*" },
        });
      if (req.method() === "OPTIONS") return send({});
      if (url.pathname.endsWith("/token")) {
        if (state.rejectLogin)
          return send(
            { code: "invalid_credentials", msg: "Invalid login credentials" },
            400,
          );
        state.index =
          req.postDataJSON().email === fixtureUsers[1].email ? 1 : 0;
        return send(fixtureSession(state.index));
      }
      if (url.pathname.endsWith("/user")) {
        if (state.failedUser)
          return send({ message: "temporarily unavailable" }, 503);
        const token = req.headers().authorization?.replace("Bearer ", "");
        const payload = JSON.parse(
          Buffer.from(token?.split(".")[1] || "", "base64url").toString() ||
            "{}",
        );
        const index = payload.sub === fixtureUsers[1].id ? 1 : 0;
        return send(userData(index));
      }
      if (url.pathname.endsWith("/logout")) return send({});
      if (
        url.pathname.endsWith("/signup") ||
        url.pathname.endsWith("/recover")
      ) {
        if (state.mailRateLimited)
          return send(
            {
              code: "over_email_send_rate_limit",
              msg: "email rate limit exceeded",
            },
            429,
          );
        return send(
          url.pathname.endsWith("/signup")
            ? { ...userData(), identities: [] }
            : {},
        );
      }
      throw Error(`Unexpected auth request: ${req.method()} ${url.pathname}`);
    },
  );
  await installCloudApi(context, backend, state);
  return state;
}
