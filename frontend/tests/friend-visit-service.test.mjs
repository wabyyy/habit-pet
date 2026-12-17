import assert from "node:assert/strict";
import test from "node:test";
import { createFriendVisitService } from "../src/services/friend-visit-service.js";

const actor = "11111111-1111-4111-8111-111111111111";
const friend = "22222222-2222-4222-8222-222222222222";
const petId = "9007199254740993";
const feed = {
  id: "9007199254740997",
  feederNickname: "小芽",
  occurredAt: "2026-12-14T01:30:00+00:00",
};

function mockClient(response, { readUser = () => actor } = {}) {
  const calls = [];
  const client = {
    auth: { getUser: async () => ({ data: { user: { id: readUser() } } }) },
    rpc(name, args) {
      calls.push({ name, args });
      return response;
    },
  };
  return { client, calls };
}

test("pet feeding history preserves string IDs and returns only display fields", async () => {
  const { client, calls } = mockClient({
    data: [
      {
        ...feed,
        feederNickname: " 小芽 ",
        email: "fixture@example.test",
        actor_id: friend,
      },
      { ...feed, id: "9007199254740996", feederNickname: null },
      { ...feed, id: "9007199254740995", feederNickname: " \t " },
    ],
  });
  const service = createFriendVisitService(client, { expectedUserId: actor });
  assert.deepEqual(await service.listPetFeedingHistory(petId), [
    feed,
    { ...feed, id: "9007199254740996", feederNickname: null },
    { ...feed, id: "9007199254740995", feederNickname: null },
  ]);
  assert.deepEqual(calls, [
    { name: "list_pet_feeding_history", args: { p_pet_id: petId } },
  ]);
  assert.deepEqual(
    await createFriendVisitService(
      mockClient({ data: [] }).client,
    ).listPetFeedingHistory(petId),
    [],
  );
});

test("feeding history keeps forbidden results distinct from empty history and rejects lossy IDs", async () => {
  const denied = mockClient({
    status: 403,
    error: { code: "42501", message: "private database detail" },
  });
  const service = createFriendVisitService(denied.client);
  for (const id of [Number(petId), "0", "9223372036854775808"]) {
    await assert.rejects(service.listPetFeedingHistory(id), {
      code: "INVALID_PET_ID",
    });
  }
  assert.equal(denied.calls.length, 0);
  await assert.rejects(
    service.listPetFeedingHistory(petId),
    (error) =>
      error.code === "FORBIDDEN" &&
      !error.message.includes("private database detail"),
  );
  const badTime = createFriendVisitService(
    mockClient({ data: [{ ...feed, occurredAt: null }] }).client,
  );
  await assert.rejects(badTime.listPetFeedingHistory(petId), {
    code: "INVALID_RESPONSE",
  });
});

test("feeding history reads require a session and discard results after a switch or abort", async () => {
  let activeUser;
  const { client, calls } = mockClient(
    { data: [feed] },
    { readUser: () => activeUser },
  );
  const service = createFriendVisitService(client);
  await assert.rejects(service.listPetFeedingHistory(petId), {
    code: "UNAUTHENTICATED",
  });
  await assert.rejects(service.listPetFeedingHistory("wrong"), {
    code: "INVALID_PET_ID",
  });
  assert.equal(calls.length, 0);

  activeUser = friend;
  const bound = createFriendVisitService(client, { expectedUserId: actor });
  await assert.rejects(bound.listPetFeedingHistory(petId), {
    code: "SESSION_CHANGED",
  });
  assert.equal(calls.length, 0);

  const switching = mockClient(
    Promise.resolve().then(() => ({ data: [feed] })),
    {
      readUser: (() => {
        const users = [actor, friend];
        return () => users.shift();
      })(),
    },
  );
  await assert.rejects(
    createFriendVisitService(switching.client).listPetFeedingHistory(petId),
    { code: "SESSION_CHANGED" },
  );

  const controller = new AbortController();
  activeUser = actor;
  client.rpc = () => ({
    abortSignal(signal) {
      assert.equal(signal, controller.signal);
      controller.abort();
      return Promise.resolve({ data: [feed] });
    },
  });
  await assert.rejects(
    createFriendVisitService(client, {
      signal: controller.signal,
    }).listPetFeedingHistory(petId),
    { code: "SESSION_CHANGED" },
  );
});
