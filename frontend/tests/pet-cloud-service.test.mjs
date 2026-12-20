import assert from "node:assert/strict";
import test from "node:test";
import { createPetCloudService } from "../src/services/pet-cloud-service.js";

const owner = { id: "11111111-1111-4111-8111-111111111111" };
const other = { id: "22222222-2222-4222-8222-222222222222" };
const rules = {
  rewardFood: 12,
  feedCost: 17,
  feedExperience: 23,
  experiencePerLevel: 80,
  youngLevel: 4,
  adultLevel: 7,
};
const pet = {
  id: "5",
  name: "雲朵",
  typeCode: "dog",
  typeName: "小狗狗",
  experience: 265,
  level: 4,
  stage: "young",
  experienceInLevel: 25,
  experiencePerLevel: 80,
};
const overview = {
  foodBalance: 31,
  rules,
  pets: [pet],
  petTypes: [{ code: "dog", name: "小狗狗" }],
};
function setup() {
  let user = owner,
    fail = false,
    getUser;
  const calls = [];
  const client = {
    auth: {
      getUser: async () =>
        getUser ? getUser() : { data: { user }, error: null },
    },
    rpc(name, input) {
      calls.push({ name, input });
      const data =
        name === "get_pet_overview"
          ? structuredClone(overview)
          : name === "adopt_pet"
            ? structuredClone(pet)
            : {
                pet: { ...pet, experience: 288, experienceInLevel: 48 },
                foodBalance: 14,
                experienceGained: 23,
                levelBefore: 4,
                levelAfter: 4,
                levelsGained: 0,
                stageBefore: "young",
                stageAfter: "young",
                stageChanged: false,
              };
      return {
        abortSignal: async (signal) => ({
          data: signal.aborted ? null : data,
          error: fail ? { code: "503", message: "private internals" } : null,
        }),
      };
    },
  };
  return {
    client,
    calls,
    setUser: (value) => (user = value),
    setFail: () => (fail = true),
    setGetUser: (value) => (getUser = value),
  };
}
test("cloud pets use the shared account RPC contract and authoritative custom game rules", async () => {
  const fixture = setup(),
    service = createPetCloudService(owner, fixture);
  assert.deepEqual((await service.getOverview()).rules, rules);
  assert.equal(
    (
      await service.adoptPet(
        { typeCode: "dog", name: "雲朵" },
        { requestId: "adopt-fixture" },
      )
    ).id,
    "5",
  );
  const result = await service.feedPet("5", { requestId: "feed-fixture" });
  assert.equal(result.foodBalance, 14);
  assert.equal(result.pet.experience, 288);
  assert.equal(result.experienceGained, 23);
  assert.deepEqual(
    fixture.calls.map((c) => c.name),
    ["get_pet_overview", "adopt_pet", "feed_pet"],
  );
  assert.deepEqual(fixture.calls[2].input, {
    p_pet_id: "5",
    p_request_id: "feed-fixture",
  });
  service.dispose();
});
test("account changes are rejected before a read or mutation; no local fallback", async () => {
  const fixture = setup(),
    service = createPetCloudService(owner, fixture);
  fixture.setUser(other);
  await assert.rejects(
    service.getOverview(),
    (e) => e.code === "UNAUTHENTICATED",
  );
  await assert.rejects(
    service.feedPet("5", { requestId: "f" }),
    (e) => e.code === "UNAUTHENTICATED",
  );
  assert.equal(fixture.calls.length, 0);
  service.dispose();
});
test("logout during pending Auth verification prevents a late adoption write", async () => {
  const fixture = setup(),
    service = createPetCloudService(owner, fixture);
  let resolve;
  fixture.setGetUser(() => new Promise((r) => (resolve = r)));
  const pending = service.adoptPet(
    { typeCode: "cat", name: "雲朵" },
    { requestId: "a" },
  );
  service.dispose();
  resolve({ data: { user: owner }, error: null });
  await assert.rejects(pending, (e) => e.code === "UNAUTHENTICATED");
  assert.equal(fixture.calls.length, 0);
});
test("RPC failures do not produce pets, zero balances or successful local writes", async () => {
  const fixture = setup(),
    service = createPetCloudService(owner, fixture);
  fixture.setFail();
  await assert.rejects(
    service.getOverview(),
    (e) => e.code === "CLOUD_ERROR" && !e.message.includes("private internals"),
  );
  await assert.rejects(
    service.feedPet("5", { requestId: "f" }),
    (e) => e.code === "CLOUD_ERROR",
  );
  service.dispose();
});
test("malformed game rules never reach progress calculations", async () => {
  const fixture = setup(),
    service = createPetCloudService(owner, fixture);
  fixture.client.rpc = () => ({
    abortSignal: async () => ({
      data: { ...overview, rules: { ...rules, feedCost: 0 } },
      error: null,
    }),
  });
  await assert.rejects(service.getOverview(), (e) => e.code === "CLOUD_ERROR");
  service.dispose();
});

test("an invalid balance never becomes a misleading meal count, but zero is valid", async () => {
  const fixture = setup();
  let foodBalance;
  fixture.client.rpc = () => ({
    abortSignal: async () => ({
      data: { ...overview, foodBalance },
      error: null,
    }),
  });
  const service = createPetCloudService(owner, fixture);
  for (foodBalance of [null, undefined, false, "", " ", -1, 2.5, "oops"]) {
    await assert.rejects(
      service.getOverview(),
      (e) => e.code === "CLOUD_ERROR",
    );
  }
  foodBalance = 0;
  assert.equal((await service.getOverview()).foodBalance, 0);
  service.dispose();
});
