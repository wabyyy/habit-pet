import test from "node:test";
import assert from "node:assert/strict";
import { startAccountWorkspace } from "../src/account-workspace.js";

test("signing out during asynchronous cloud setup disposes its late result without restoring the workspace", async () => {
  const old = {
    window: globalThis.window,
    document: globalThis.document,
    location: globalThis.location,
  };
  globalThis.window = new EventTarget();
  globalThis.document = { title: "" };
  globalThis.location = { hash: "", search: "" };
  const root = new EventTarget();
  root.replaceChildren = () => {};
  root.contains = () => true;
  let callback,
    resolveService,
    mounted = 0,
    disposed = 0,
    route;
  let started;
  const serviceStarted = new Promise((resolve) => {
    started = resolve;
  });
  try {
    const start = startAccountWorkspace(root, {
      auth: {
        getUser: async () => ({ id: "user-a" }),
        onAuthStateChange(fn) {
          callback = fn;
          return { data: { subscription: { unsubscribe() {} } } };
        },
      },
      createService: () => {
        started();
        return new Promise((resolve) => {
          resolveService = resolve;
        });
      },
      mount: () => {
        mounted++;
        return () => {};
      },
      navigate: (url) => {
        route = url;
      },
    });
    await serviceStarted;
    callback("SIGNED_OUT");
    resolveService({
      timezone: "UTC",
      dispose() {
        disposed++;
      },
    });
    const cleanup = await start;
    assert.equal(mounted, 0);
    assert.equal(disposed, 1);
    assert.equal(route, "./auth-preview.html#login");
    cleanup();
  } finally {
    for (const [key, value] of Object.entries(old)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});
