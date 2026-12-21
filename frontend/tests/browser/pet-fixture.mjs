// UI/SDK contract fixture only. C's SQL suite verifies real transactions/RLS.
// These handlers prevent all pet requests from reaching the real project.
export function createPetBackend() {
  return {
    rules: {
      rewardFood: 10,
      feedCost: 20,
      feedExperience: 15,
      experiencePerLevel: 100,
      youngLevel: 3,
      adultLevel: 5,
    },
    accounts: new Map(),
    calls: [],
    nextId: 9000,
    failOverview: false,
    rejectFeed: false,
    dropFeedResponse: false,
    dropAdoptResponse: false,
    feedGate: null,
    adoptionGate: null,
  };
}
export function petAccount(backend, id) {
  if (!backend.accounts.has(id))
    backend.accounts.set(id, {
      foodBalance: 0,
      pets: [],
      adoptions: new Map(),
      feedings: new Map(),
    });
  return backend.accounts.get(id);
}
export function petRow(backend, pet) {
  const rules = backend.rules;
  const level = Math.floor(pet.experience / rules.experiencePerLevel) + 1;
  return {
    ...pet,
    typeName: pet.typeCode === "dog" ? "小狗狗" : "小貓咪",
    imagePath: "",
    level,
    stage:
      level >= rules.adultLevel
        ? "adult"
        : level >= rules.youngLevel
          ? "young"
          : "baby",
    experienceInLevel: pet.experience % rules.experiencePerLevel,
    experiencePerLevel: rules.experiencePerLevel,
  };
}
export async function installPetApi(context, backend) {
  await context.route(
    "https://hpfyjnxjkjjpkcwcdyrq.supabase.co/rest/v1/rpc/*",
    async (route) => {
      const request = route.request(),
        name = new URL(request.url()).pathname.split("/").pop();
      if (
        ![
          "get_pet_overview",
          "adopt_pet",
          "feed_pet",
          "list_pet_feeding_history",
        ].includes(name)
      )
        return route.fallback();
      if (request.method() === "OPTIONS")
        return route.fulfill({
          status: 204,
          headers: { "access-control-allow-origin": "*" },
        });
      const payload = JSON.parse(
        Buffer.from(
          request.headers().authorization.split(".")[1],
          "base64url",
        ).toString(),
      );
      const id = payload.sub,
        account = petAccount(backend, id),
        args = request.postDataJSON();
      backend.calls.push({ id, name, args });
      const send = (data, status = 200) =>
        route.fulfill({
          status,
          contentType: "application/json",
          body: JSON.stringify(data),
        });
      if (name === "list_pet_feeding_history") return send([]);
      if (name === "get_pet_overview") {
        if (backend.failOverview)
          return send({ message: "fixture outage" }, 503);
        return send({
          foodBalance: account.foodBalance,
          rules: backend.rules,
          pets: account.pets.map((p) => petRow(backend, p)),
          petTypes: [
            { code: "cat", name: "小貓咪" },
            { code: "dog", name: "小狗狗" },
          ],
        });
      }
      if (name === "adopt_pet") {
        await backend.adoptionGate;
        let pet = account.adoptions.get(args.p_request_id);
        if (!pet) {
          pet = {
            id: String(backend.nextId++),
            name: args.p_name,
            typeCode: args.p_type_code,
            experience: 0,
            adoptedAt: "2026-12-09T00:00:00Z",
          };
          account.pets.push(pet);
          account.adoptions.set(args.p_request_id, pet);
        }
        if (backend.dropAdoptResponse) {
          backend.dropAdoptResponse = false;
          return route.abort("failed");
        }
        return send(petRow(backend, pet));
      }
      await backend.feedGate;
      if (request.failure()) return;
      const pet = account.pets.find((p) => p.id === args.p_pet_id);
      if (!pet)
        return send(
          { hint: "NOT_FOUND", details: "petId", message: "找不到這隻寵物。" },
          403,
        );
      const previous = account.feedings.get(args.p_request_id);
      if (previous) return send(previous);
      if (backend.rejectFeed || account.foodBalance < backend.rules.feedCost) {
        return send(
          {
            hint: "INSUFFICIENT_FOOD",
            message: "飼料不夠，請先完成今天的習慣。",
          },
          400,
        );
      }
      const before = petRow(backend, pet);
      account.foodBalance -= backend.rules.feedCost;
      pet.experience += backend.rules.feedExperience;
      const after = petRow(backend, pet);
      const result = {
        pet: after,
        foodBalance: account.foodBalance,
        experienceGained: backend.rules.feedExperience,
        levelBefore: before.level,
        levelAfter: after.level,
        levelsGained: after.level - before.level,
        stageBefore: before.stage,
        stageAfter: after.stage,
        stageChanged: before.stage !== after.stage,
      };
      account.feedings.set(args.p_request_id, result);
      if (backend.dropFeedResponse) {
        backend.dropFeedResponse = false;
        return route.abort("failed");
      }
      return send(result);
    },
  );
}
