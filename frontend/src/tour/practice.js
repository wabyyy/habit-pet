import { mountHabitApp } from "../habit-app.js";
import { escapeHTML as e } from "../utils/html.js";
import { coach } from "./coach.js";
import { sprite, bowl, field, pencil, sparkle } from "./art.js";
import { icon } from "../components/companion-art.js";
import {
  dateInZone,
  weekday,
  targetLabel,
  HabitError,
} from "../domain/habits.js";

// The normal editors and progress views run against two disposable rows. There
// is no client, storage or RPC in this service. Only the draft can leave it.
export function practiceService(units, timezone, companion) {
  const date = dateInZone(new Date(), timezone);
  const reading = {
    name: "讀幾頁喜歡的書",
    iconId: "book",
    period: "evening",
    goal: {
      type: "quantity",
      target: 10,
      unitId: (units.find((u) => u.label === "分鐘") || units[0]).id,
    },
  };
  const water = {
    name: "喝一杯水",
    iconId: "cup",
    period: "morning",
    goal: { type: "check" },
  };
  const asRow = (h, id) => ({
    ...h,
    id,
    createdOn: date,
    weekdays: [1, 2, 3, 4, 5, 6, 7],
    todayProgress: { date, value: 0, isCompleted: false },
  });
  let habits = [asRow(reading, "sample")];
  const service = {
    activityReady: true,
    preset: { ...water, weekdays: [1, 2, 3, 4, 5, 6, 7] },
    listUnits: async () => units,
    listHabits: async () => habits,
    listActivities: async () => [],
    async createHabit(input) {
      service.draft = structuredClone(input);
      // Simulate a scheduled day even if today is a rest day in the saved draft.
      const custom = asRow(input, "mine");
      habits =
        input.goal.type === "quantity"
          ? [asRow(water, "sample"), custom]
          : [custom, asRow(reading, "sample")];
    },
    async recordActivity({ habitId, quantity }) {
      const h = habits.find((row) => row.id === habitId);
      if (!h || h.todayProgress.isCompleted)
        throw new HabitError("INVALID_HABIT", "請選尚未完成的練習。");
      const count = h.goal.type === "quantity" ? quantity : 1;
      if (!(
        count > 0 &&
        count <= 100000 &&
        Math.round(count * 100) / 100 === count
      ))
        throw new HabitError(
          "INVALID_QUANTITY",
          "請填大於 0、最多兩位小數的數量。",
          "quantity",
        );
      const value = Math.round((h.todayProgress.value + count) * 100) / 100;
      const isCompleted = value >= (h.goal.target || 1);
      h.todayProgress = { date, value, isCompleted };
      if (isCompleted) companion.foodBalance += companion.rules.rewardFood;
      return { habitDate: date };
    },
    async listHabitStats() {
      return {
        today: date,
        completedDays: 1,
        habits: habits.map((h) => ({
          habitId: h.id,
          currentStreak: 1,
          longestStreak: 1,
          completedDays: 1,
          totalQuantity: h.todayProgress.value,
          unitLabel: units.find((u) => u.id === h.goal.unitId)?.label || "次",
        })),
      };
    },
  };
  return service;
}

export function mountPractice(
  root,
  { timezone, account, pet, units, rules, finish },
) {
  const companion = { pet, rules, foodBalance: 0 };
  const service = practiceService(units, timezone, companion);
  const guide = document.createElement("div");
  guide.className = "lesson";
  document.body.append(guide);
  const events = new AbortController();
  const { signal } = events;
  let release,
    awarded = false,
    disposeApp;
  const skip = () => {
    if (!signal.aborted) finish();
  };
  const show = (target, step, text) => {
    release?.();
    if (!target) {
      skip();
      return;
    }
    release = coach(guide, target, { pet, step, text, skip });
  };
  const $ = (s) => root.querySelector(s);
  function draw(state) {
    release?.();
    release = null;
    if (state.error || state.statsError) {
      skip();
      return;
    }
    const dialog = $(".habit-dialog");
    if (state.modal?.kind === "habit") {
      show(
        dialog,
        2,
        "取名、選圖示和時段，再往下選目標與星期。這次先練習，最後可帶回設定。",
      );
      return;
    }
    const check = state.habits.find((h) => h.goal.type === "check");
    const quantity = state.habits.find((h) => h.goal.type === "quantity");
    if (state.modal?.kind === "activity") {
      const form = $("#activity-form");
      form.elements.habitId.disabled = true;
      form.elements.occurredAt.readOnly = true;
      const first = state.modal.draft.habitId === check.id;
      show(
        dialog,
        first ? 3 : 4,
        first
          ? "實際完成時間和送出時間可以不同。練習時直接按「完成並打勾」。"
          : "我填好了剩下的量，按「記下這次努力」。也可以分次累積。",
      );
      return;
    }
    if (state.view === "stats") {
      const card = $(`[data-habit-stat-id="${quantity.id}"]`);
      const next = card.querySelector("button");
      next.removeAttribute("data-action");
      next.textContent = "我看懂了 →";
      show(
        card,
        7,
        "依序是連續天數、累積天數和累積活動量。休息日不會中斷連續紀錄。",
      );
      next.onclick = () => {
        window.scrollTo(0, 0);
        const link = $("nav [data-companion]");
        link.removeAttribute("href");
        link.setAttribute("role", "button");
        link.tabIndex = 0;
        link.onkeydown = (ev) => {
          if (["Enter", " "].includes(ev.key)) {
            ev.preventDefault();
            link.click();
          }
        };
        link.onclick = meal;
        show(
          link,
          8,
          "日後可以從「足跡」查看這些數字。現在點「小夥伴」，一起去吃飯吧！",
        );
      };
      return;
    }
    if (!service.draft) {
      show(
        $(".new-habit"),
        1,
        `我是${pet.name}！先點「新增習慣」。練習不會改動打卡、飼料或經驗值。`,
      );
      return;
    }
    const mark = (h) => $(`.completion-mark[data-id="${h.id}"]`);
    if (!check.todayProgress.isCompleted) {
      const rest = !service.draft.weekdays.includes(weekday(state.date));
      show(
        mark(check),
        3,
        (rest ? "先模擬有排程的一天。" : "") +
          "我補了另一種目標。先點圓圈，練習「完成即可勾選」。",
      );
    } else if (!quantity.todayProgress.isCompleted) {
      show(
        mark(quantity),
        4,
        (quantity.todayProgress.value
          ? "還沒達標，再記一次吧！"
          : `拿到 ${rules.rewardFood} 份練習飼料！`) +
          `點「＋」累積到 ${targetLabel(quantity, units)}。`,
      );
    } else if (!awarded) {
      $(".modal-layer").innerHTML =
        `<div class="dialog-backdrop"><div class="habit-dialog lesson-award" role="dialog" aria-label="練習達標"><div class="lesson-seal">${sparkle}<b>1</b> 天</div>
     <h2>今天的小約定，都完成了！</h2><p>連續達標 1 天　·　今天完成 2 / 2</p><span class="track"><span style="width:100%"></span></span>
     <p>這次 ＋${rules.rewardFood} 份，共 ${companion.foodBalance} 份練習飼料。</p><button class="button primary">收下今天的成就</button></div></div>`;
      show(
        $(".lesson-award"),
        5,
        "兩種目標都達標了！同一習慣在同一天只會獎勵一次。",
      );
      $(".lesson-award button").onclick = () => {
        awarded = true;
        $(".modal-layer").replaceChildren();
        draw(state);
      };
    } else {
      show(
        $(".hero .progress"),
        6,
        "這裡顯示當天完成了幾件。點進去，看看累積的天數和活動量。",
      );
    }
  }
  function meal() {
    release();
    disposeApp();
    disposeApp = null;
    window.scrollTo(0, 0);
    const extra = Math.max(0, rules.feedCost - companion.foodBalance);
    root.innerHTML = `<main class="lesson-meal">${pencil}<h1>${e(pet.name)}</h1>
     <div class="yard">${field()}<div class="mat"></div>${bowl}<div class="actor"></div></div>
     <p role="status">餵食練習 · ${companion.foodBalance + extra} 份練習飼料${extra ? "（含教學補充 " + extra + " 份）" : ""}</p>
     <button id="feed-pet" class="button primary">${icon("bowl")}餵牠吃飯</button>
     <p>每餐用 ${rules.feedCost} 份飼料，增加 ${rules.feedExperience} EXP。</p></main>`;
    const actor = $(".actor");
    const pose = (p) =>
      (actor.innerHTML = sprite(pet.typeCode, p, "", pet.stage));
    pose("idle");
    const feed = $("#feed-pet");
    show(
      feed,
      9,
      `點「餵牠吃飯」。正式餵食要有 ${rules.feedCost} 份飼料，這次不扣你的飼料。`,
    );
    feed.onclick = async () => {
      release();
      feed.disabled = true;
      guide.innerHTML =
        '<button class="skip skipfixed">跳過教學 Skip →</button>';
      guide.querySelector("button").onclick = skip;
      const wait = (ms) =>
        new Promise((resolve) =>
          setTimeout(
            resolve,
            matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ms,
          ),
        );
      feed.textContent = "正在吃飯…";
      if (pet.typeCode === "dog") pose("walking");
      actor.classList.add("near");
      await wait(760);
      if (signal.aborted) return;
      pose("eating");
      actor.classList.add("eating");
      await wait(1400);
      if (signal.aborted) return;
      actor.classList.remove("eating");
      pose("petted");
      await wait(350);
      if (signal.aborted) return;
      actor.classList.remove("near");
      await wait(750);
      if (signal.aborted) return;
      guide.replaceChildren();
      $(".lesson-meal").innerHTML =
        `<div class="lesson-end">${sprite(pet.typeCode, "petted", "", pet.stage)}
     <h1>謝謝你，我吃飽了！</h1><p>練習結束了，打卡和餵食不會計入帳號。</p>
     <p>想留下「${e(service.draft.name)}」嗎？<br>帶回設定後，按「儲存習慣」才會正式新增。</p>
     <button class="button primary">帶回習慣設定</button>
     <button class="button ghost">直接回到今天</button></div>`;
      $(".lesson-end .primary").onclick = () => finish(service.draft);
      $(".lesson-end .ghost").onclick = skip;
      $(".lesson-end .primary").focus();
    };
  }
  disposeApp = mountHabitApp(root, {
    service,
    timezone,
    account,
    lesson: { draw, companion, preset: service.preset },
  });
  return () => {
    events.abort();
    release?.();
    guide.remove();
    disposeApp?.();
    root.replaceChildren();
  };
}
