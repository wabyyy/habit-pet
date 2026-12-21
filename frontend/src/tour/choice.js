import {
  sprite,
  pencil,
  portrait,
  flight,
  underline,
  margins,
  wing,
} from "./art.js";
import { icon } from "../components/companion-art.js";

const names = { cat: "麻糬", dog: "布丁" };
export function mountChoice(root, { pets, types, practice, skip }) {
  const choices = Object.keys(names).filter((code) =>
    types.some((t) => t.code === code),
  );
  let selected = choices[0],
    pending = false,
    attempt,
    disposed = false;
  const events = new AbortController();
  const options = { signal: events.signal };
  root.innerHTML = `<div class="welcome">${pencil}<header>
 <div class="brand"><img src="assets/brand-mark.svg" alt="">慢慢日常</div>
 <button class="skip">跳過教學 <i>Skip</i> ${icon("arrow")}</button></header>
 <main class="choose"><div class="invite">${wing}<h1>選一位小夥伴${underline}</h1>${wing}</div>
 <p class="intro">從今天起，牠會陪你一起養成好習慣。</p>
 <div class="pair">${flight}${choices
   .map(
     (
       k,
     ) => `<button type="button" class="print ${k}" data-pick="${k}" aria-pressed="${k === selected}">
 <div class="photo">${portrait(k)}${sprite(k, "idle", "animal")}${sprite(k, "petted", "happy")}</div>
 <div class="caption"><div><strong>${k === "cat" ? "小貓咪" : "小狗狗"}</strong><p>${k === "cat" ? "慢熟，喜歡窩在你身邊" : "活潑，最愛和你散步"}</p></div>
 <span class="tick">${k === selected ? icon("check") : ""}</span></div></button>`,
   )
   .join("")}</div>
 ${
   selected
     ? `<form id="choose"><label class="naming">幫牠取個名字<span><input name="petName" maxlength="20" autocomplete="off" value="${names[selected]}" required>${icon("edit")}</span></label>
 <p class="consent">領養會存入帳號，教學練習不會留下紀錄。</p><p role="alert"></p>
 <button type="submit" class="primary begin">領養並開始 ${icon("arrow")}</button></form>`
     : "<p>暫時沒有能領養的小夥伴，請先跳過教學。</p>"
 }
 </main>${margins()}</div>`;
  const form = root.querySelector("#choose"),
    input = form?.elements.petName;
  const picks = root.querySelectorAll("[data-pick]");
  const exit = () => {
    if (!pending && !disposed) skip();
  };
  root.querySelector(".skip").addEventListener("click", exit, options);
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape") exit();
    },
    options,
  );
  for (const b of picks)
    b.addEventListener(
      "click",
      () => {
        if (attempt || pending) return;
        const custom =
          input.value.trim() !== names[selected] && input.value.trim();
        selected = b.dataset.pick;
        if (!custom) input.value = names[selected];
        for (const p of picks) {
          p.setAttribute("aria-pressed", String(p === b));
          p.querySelector(".tick").innerHTML = p === b ? icon("check") : "";
        }
      },
      options,
    );
  form?.addEventListener(
    "submit",
    async (e) => {
      e.preventDefault();
      if (pending || disposed) return;
      const name = input.value.trim(),
        error = form.querySelector("[role=alert]");
      if (!name) {
        error.textContent = "幫牠取個名字吧。";
        input.focus();
        return;
      }
      error.textContent = "";
      const submit = form.querySelector("button");
      pending = true;
      for (const b of root.querySelectorAll("button,input")) b.disabled = true;
      submit.textContent = "正在迎接小夥伴…";
      attempt ||= {
        input: { name, typeCode: selected },
        requestId: crypto.randomUUID(),
      };
      let pet;
      try {
        // A previous tab may have completed adoption while this screen was open.
        const current = await pets.getOverview();
        if (disposed) return;
        pet =
          current.pets[0] ||
          (await pets.adoptPet(attempt.input, {
            requestId: attempt.requestId,
          }));
      } catch (err) {
        if (disposed) return;
        pending = false;
        if (err.code !== "CLOUD_ERROR") attempt = null;
        for (const b of root.querySelectorAll("button,input"))
          b.disabled = false;
        for (const b of picks) b.disabled = !!attempt;
        input.readOnly = !!attempt;
        error.textContent = attempt
          ? "連線中斷，再按一次即可確認同一筆領養。"
          : err.message || "領養未完成，請再試一次。";
        submit.textContent = attempt ? "重試確認這次領養" : "領養並開始";
        return;
      }
      if (disposed) return;
      try {
        localStorage.setItem(pets.refreshKey, crypto.randomUUID());
      } catch {}
      practice(pet);
    },
    options,
  );
  return () => {
    disposed = true;
    events.abort();
    root.replaceChildren();
  };
}
