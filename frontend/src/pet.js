import { startAccountWorkspace } from "./account-workspace.js";
import { initPetSelection } from "./pages/pet-select-page.js";

// Reuse the established Auth guard and sign-out lifecycle. Pet data remains
// B's local demo, with separate namespaces so accounts do not inherit pets.
void startAccountWorkspace(document.getElementById("pet-app"), {
  title: "慢慢日常｜我的小夥伴",
  createService: async (user) => {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        user.id,
      )
    )
      throw new Error("無法確認使用者。");
    return {
      timezone: "UTC",
      storageKey: `habit-pet-b-pet-demo-v1:user:${user.id}`,
    };
  },
  mount: (root, { service }) =>
    initPetSelection(root, { storageKey: service.storageKey }),
});
