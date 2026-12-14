import test from "node:test";
import assert from "node:assert/strict";
import { createPetApi } from "../src/services/c-pet-api.js";
import { HabitError } from "../src/domain/habits.js";

const petRow = {
  id: 5,
  name: "麻糬",
  typeCode: "cat",
  typeName: "小貓咪",
  imagePath: "assets/pets/cat/baby-normal.png",
  experience: 265,
  level: 3,
  stage: "young",
  experienceInLevel: 65,
  experiencePerLevel: 100,
  adoptedAt: "2026-12-08T01:00:00+00:00",
};

function fakeClient(responses = {}) {
  const calls = [];
  return {
    calls,
    async rpc(name, args) {
      calls.push({ name, args });
      const response = responses[name];
      if (typeof response === "function") return response(args);
      return response ?? { data: null, error: null };
    },
  };
}

test("getOverview maps balance, rules, pets and pet types", async () => {
  const client = fakeClient({
    get_pet_overview: {
      data: {
        foodBalance: 30,
        rules: {
          rewardFood: 10,
          feedCost: 20,
          feedExperience: 15,
          experiencePerLevel: 100,
          youngLevel: 3,
          adultLevel: 5,
        },
        pets: [petRow],
        petTypes: [
          { code: "cat", name: "小貓咪", description: "d", imagePath: "assets/pets/cat/baby-normal.png" },
          { code: "dog", name: "小狗狗", description: "d", imagePath: "assets/pets/dog/baby-normal.png" },
        ],
      },
      error: null,
    },
  });
  const overview = await createPetApi(client).getOverview();
  assert.equal(overview.foodBalance, 30);
  assert.equal(overview.rules.feedCost, 20);
  assert.equal(overview.pets[0].id, "5");
  assert.equal(overview.pets[0].stage, "young");
  assert.deepEqual(overview.petTypes.map((t) => t.code), ["cat", "dog"]);
});

test("adoptPet trims the name and sends the request id", async () => {
  const client = fakeClient({ adopt_pet: { data: { ...petRow, experience: 0, level: 1, stage: "baby", experienceInLevel: 0 }, error: null } });
  const pet = await createPetApi(client).adoptPet({ typeCode: "cat", name: "  麻糬 " }, { requestId: "r1" });
  assert.deepEqual(client.calls[0], {
    name: "adopt_pet",
    args: { p_type_code: "cat", p_name: "麻糬", p_request_id: "r1" },
  });
  assert.equal(pet.level, 1);
  assert.equal(pet.stage, "baby");
});

test("adoptPet rejects empty or too long names before calling the server", async () => {
  const client = fakeClient();
  const api = createPetApi(client);
  await assert.rejects(api.adoptPet({ typeCode: "cat", name: "   " }, { requestId: "r" }), (e) => e.code === "INVALID_PET_NAME" && e.field === "name");
  await assert.rejects(api.adoptPet({ typeCode: "cat", name: "喵".repeat(21) }, { requestId: "r" }), (e) => e.code === "INVALID_PET_NAME");
  await assert.rejects(api.adoptPet({ typeCode: "", name: "麻糬" }, { requestId: "r" }), (e) => e.code === "INVALID_PET_TYPE");
  await assert.rejects(api.adoptPet({ typeCode: "cat", name: "麻糬" }, {}), (e) => e.code === "REQUEST_CONFLICT");
  assert.equal(client.calls.length, 0);
});

test("feedPet maps level-up and stage change", async () => {
  const client = fakeClient({
    feed_pet: {
      data: {
        pet: petRow,
        foodBalance: 9,
        experienceGained: 250,
        levelBefore: 1,
        levelAfter: 3,
        levelsGained: 2,
        stageBefore: "baby",
        stageAfter: "young",
        stageChanged: true,
      },
      error: null,
    },
  });
  const result = await createPetApi(client).feedPet("5", { requestId: "f1" });
  assert.deepEqual(client.calls[0].args, { p_pet_id: "5", p_request_id: "f1" });
  assert.equal(result.levelsGained, 2);
  assert.equal(result.stageChanged, true);
  assert.equal(result.pet.level, 3);
  assert.equal(result.foodBalance, 9);
});

test("feedPet turns server errors into HabitError codes", async () => {
  const client = fakeClient({
    feed_pet: {
      data: null,
      error: { code: "22023", message: "飼料不夠：餵一次需要 20，目前有 5。", hint: "INSUFFICIENT_FOOD", details: null },
    },
  });
  await assert.rejects(createPetApi(client).feedPet(5, { requestId: "f" }), (e) => {
    assert.ok(e instanceof HabitError);
    assert.equal(e.code, "INSUFFICIENT_FOOD");
    assert.match(e.message, /飼料不夠/);
    return true;
  });

  const notMine = fakeClient({
    feed_pet: { data: null, error: { code: "42501", message: "找不到這隻寵物，請重新整理。", hint: "NOT_FOUND", details: "petId" } },
  });
  await assert.rejects(createPetApi(notMine).feedPet(6, { requestId: "f" }), (e) => e.code === "NOT_FOUND" && e.field === "petId");

  const missing = fakeClient({ feed_pet: { data: null, error: { code: "PGRST202", message: "Could not find the function" } } });
  await assert.rejects(createPetApi(missing).feedPet(6, { requestId: "f" }), (e) => e.code === "CLOUD_SETUP_PENDING");
});

test("feedPet rejects an invalid pet id without calling the server", async () => {
  const client = fakeClient();
  await assert.rejects(createPetApi(client).feedPet("abc", { requestId: "f" }), (e) => e.code === "NOT_FOUND");
  assert.equal(client.calls.length, 0);
});

test("listHabitStats maps streaks and totals", async () => {
  const client = fakeClient({
    list_habit_stats: {
      data: {
        today: "2026-12-09",
        completedDays: 12,
        habits: [
          { habitId: 7, currentStreak: 3, longestStreak: 5, completedDays: 10, totalQuantity: 610, unitId: "min", unitLabel: "分鐘" },
        ],
      },
      error: null,
    },
  });
  const stats = await createPetApi(client).listHabitStats();
  assert.equal(stats.completedDays, 12);
  assert.deepEqual(stats.habits[0], {
    habitId: "7",
    currentStreak: 3,
    longestStreak: 5,
    completedDays: 10,
    totalQuantity: 610,
    unitId: "min",
    unitLabel: "分鐘",
  });
});

test("invalid server payloads become CLOUD_ERROR", async () => {
  const client = fakeClient({ get_pet_overview: { data: { foodBalance: 1, pets: [{ id: 1, stage: "giant" }], petTypes: [] }, error: null } });
  await assert.rejects(createPetApi(client).getOverview(), (e) => e.code === "CLOUD_ERROR");
});

test("listFriendPets maps friends, pets and fedToday", async () => {
  const client = fakeClient({
    list_friend_pets: {
      data: {
        foodBalance: 25,
        feedCost: 20,
        feedExperience: 15,
        friends: [
          {
            userId: "00000000-0000-0000-0000-000000000002",
            nickname: "小明",
            today: "2026-12-14",
            pets: [{ ...petRow, fedToday: true }, { ...petRow, id: 6, fedToday: false }],
          },
          { userId: "00000000-0000-0000-0000-000000000003", nickname: "阿華", today: "2026-12-13", pets: [] },
        ],
      },
      error: null,
    },
  });
  const result = await createPetApi(client).listFriendPets();
  assert.equal(client.calls[0].name, "list_friend_pets");
  assert.equal(result.foodBalance, 25);
  assert.equal(result.feedCost, 20);
  assert.equal(result.friends.length, 2);
  assert.equal(result.friends[0].nickname, "小明");
  assert.equal(result.friends[0].today, "2026-12-14");
  assert.deepEqual(result.friends[0].pets.map((p) => [p.id, p.fedToday]), [["5", true], ["6", false]]);
  assert.deepEqual(result.friends[1].pets, []);
});

test("feedPet on a friend's pet returns friendFeed and the owner's date", async () => {
  const client = fakeClient({
    feed_pet: {
      data: {
        pet: petRow,
        foodBalance: 5,
        experienceGained: 15,
        levelBefore: 3,
        levelAfter: 3,
        levelsGained: 0,
        stageBefore: "young",
        stageAfter: "young",
        stageChanged: false,
        friendFeed: true,
        feedDate: "2026-12-14",
      },
      error: null,
    },
  });
  const result = await createPetApi(client).feedPet("5", { requestId: "req-1" });
  assert.equal(result.friendFeed, true);
  assert.equal(result.feedDate, "2026-12-14");
});

test("feedPet maps ALREADY_FED_TODAY to a HabitError on petId", async () => {
  const client = fakeClient({
    feed_pet: {
      data: null,
      error: {
        code: "22023",
        hint: "ALREADY_FED_TODAY",
        details: "petId",
        message: "今天已經餵過這隻寵物了，明天再來吧。",
      },
    },
  });
  await assert.rejects(
    createPetApi(client).feedPet("5", { requestId: "req-2" }),
    (error) =>
      error instanceof HabitError &&
      error.code === "ALREADY_FED_TODAY" &&
      error.field === "petId" &&
      error.message.includes("今天已經餵過"),
  );
});

test("listFriendPets rejects a payload without friends", async () => {
  const client = fakeClient({ list_friend_pets: { data: { foodBalance: 1 }, error: null } });
  await assert.rejects(
    createPetApi(client).listFriendPets(),
    (error) => error instanceof HabitError && error.code === "CLOUD_ERROR",
  );
});
