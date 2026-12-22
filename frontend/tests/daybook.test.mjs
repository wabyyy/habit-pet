import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ICONS, normalizeHabit } from "../src/domain/habits.js";
import { illustration } from "../src/components/illustrations.js";
import {
  journalText,
  journalParts,
  normalizeJournal,
} from "../src/domain/journals.js";

test("習慣圖示可使用不同插圖，且前端及儲存函式的清單一致", () => {
  const ids = ICONS.map(({ id }) => id);
  assert.equal(ids.length, 29);
  assert.equal(new Set(ids.map((id) => illustration(id))).size, ids.length);
  for (const iconId of ids) {
    const habit = normalizeHabit({
      name: "小約定",
      period: "morning",
      goal: { type: "check" },
      weekdays: [1],
      iconId,
    });
    assert.equal(habit.iconId, iconId);
  }
  const sql = readFileSync(
    new URL(
      "../../supabase/migrations/202612210002_a_habit_icons.sql",
      import.meta.url,
    ),
    "utf8",
  );
  const allowed = sql.split("$new$")[1].matchAll(/'([a-z]+)'/g);
  assert.deepEqual(Array.from(allowed, (m) => m[1]).sort(), ids.sort());
});

test("日記的選填標題和長文換行可還原，沒有標題的舊日記保留原文", () => {
  const body = "在窗邊讀書。\n\n" + "第二段\n".repeat(450) + "晚安。";
  for (const title of ["", "在窗邊讀了幾頁書"]) {
    const content = journalText(title, body);
    if (!title) assert.equal(content, body);
    assert.deepEqual(journalParts(content), { title, body });
  }
  const note = {
    entryDate: "2026-12-22",
    mood: "happy",
    content: journalText("讀書", "字".repeat(5000)),
  };
  assert.throws(() => normalizeJournal(note), /5000/);
});
