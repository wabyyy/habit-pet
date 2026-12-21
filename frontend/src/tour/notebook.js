import { mountHabitApp } from "../habit-app.js";
import { createPetCloudService } from "../services/pet-cloud-service.js";
import { mountPractice } from "./practice.js";
import { mountChoice } from "./choice.js";

// Keep the account guard mounted across selection, practice and live workspace.
export function mountNotebook(root, options) {
  const { account } = options;
  const pets = createPetCloudService(account);
  const key = "slow-days:first-steps:v1:" + account.id;
  let dispose,
    seen = false;
  try {
    seen = localStorage.getItem(key) === "done";
  } catch {}
  const companions = {
    async read() {
      const value = await pets.getOverview();
      let preferred;
      try {
        preferred = JSON.parse(
          localStorage.getItem(pets.preferencesKey),
        )?.petId;
      } catch {}
      return {
        ...value,
        pet: value.pets.find((p) => p.id === preferred) || value.pets[0],
      };
    },
    shouldStart(value, habits) {
      return (
        !seen &&
        value &&
        !value.pet &&
        !habits.length &&
        !value.foodBalance &&
        value.petTypes.some((t) => ["cat", "dog"].includes(t.code))
      );
    },
    start(value, units) {
      const practice = (pet) => {
        dispose();
        window.scrollTo(0, 0);
        dispose = mountPractice(root, {
          ...options,
          pet,
          units,
          rules: value.rules,
          finish,
        });
      };
      if (value.pet) return practice(value.pet);
      dispose();
      window.scrollTo(0, 0);
      dispose = mountChoice(root, {
        pets,
        types: value.petTypes,
        practice,
        skip: () => finish(),
      });
    },
  };
  function finish(prefill) {
    dispose();
    seen = true;
    try {
      localStorage.setItem(key, "done");
    } catch {}
    window.scrollTo(0, 0);
    dispose = mountHabitApp(root, {
      ...options,
      companions,
      startToday: true,
      prefill,
    });
  }
  dispose = mountHabitApp(root, { ...options, companions });
  return () => {
    dispose();
    pets.dispose();
  };
}
