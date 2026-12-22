const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export class JournalError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "JournalError";
    this.code = code;
  }
}

export function validJournalDate(value) {
  if (!DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function normalizeJournal(input) {
  const entryDate = String(input?.entryDate || "");
  const mood = typeof input?.mood === "string" ? input.mood.trim() : "";
  const content =
    typeof input?.content === "string" ? input.content.trim() : "";
  if (!validJournalDate(entryDate))
    throw new JournalError("VALIDATION_ERROR", "請選擇有效的日記日期。");
  if (!mood || [...mood].length > 32)
    throw new JournalError("VALIDATION_ERROR", "心情需要 1～32 個字元。");
  if (!content || [...content].length > 5000)
    throw new JournalError("VALIDATION_ERROR", "日記內容需要 1～5000 個字元。");
  return { entryDate, mood, content };
}

// The journal API stores a single plain-text field. A Markdown heading keeps
// optional titles legible on older clients and leaves untitled notes untouched.
export function journalParts(content) {
  const match = /^# ([^\n]{1,32})\n\n/u.exec(content);
  return match
    ? { title: match[1], body: content.slice(match[0].length) }
    : { title: "", body: content };
}
export function journalText(title, body) {
  return title.trim() ? "# " + title.trim() + "\n\n" + body : body;
}
