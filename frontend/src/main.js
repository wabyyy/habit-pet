import { startAccountWorkspace } from "./account-workspace.js";
import { mountNotebook } from "./tour/notebook.js";
void startAccountWorkspace(document.getElementById("habit-app"), {
  mount: mountNotebook,
});
