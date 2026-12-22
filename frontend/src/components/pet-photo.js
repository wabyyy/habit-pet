import { portrait, sprite, field } from "../tour/art.js";
import { escapeHTML } from "../utils/html.js";

export const supportedPet = (pet) =>
  pet &&
  ["cat", "dog"].includes(pet.typeCode) &&
  ["baby", "young", "adult"].includes(pet.stage);
export function photo(pet) {
  if (!supportedPet(pet)) return `<div class="snapshot">${field()}</div>`;
  return `<div class="snapshot">${portrait(pet.typeCode)}${sprite(pet.typeCode, "idle", "snapshot-pet", pet.stage)}</div>
   <span class="photo-caption">${escapeHTML(pet.name)} · Lv. ${pet.level}</span>`;
}
