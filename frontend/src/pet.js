import { startAccountWorkspace } from "./account-workspace.js";
import { initPetSelection } from "./pages/pet-select-page.js";
import { createPetCloudService } from "./services/pet-cloud-service.js";

// Keep the existing Auth guard; C's RPCs own adoption, balance and growth.
void startAccountWorkspace(document.getElementById("pet-app"), {
  title: "慢慢日常｜我的小夥伴",
  createService: createPetCloudService,
  mount: (root, { service }) => initPetSelection(root, { service }),
});
