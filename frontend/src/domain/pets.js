export const PETS = [
  {
    id: "cat",
    name: "小貓咪",
    description: "喜歡安靜陪伴，和你一起慢慢生活。",
  },
  {
    id: "dog",
    name: "小狗狗",
    description: "活潑又親人，每天陪你累積小小進步。",
  },
];
export const STAGES = [
  { id: "baby", name: "幼年期" },
  { id: "young", name: "成長期" },
  { id: "adult", name: "成年期" },
];
export const MOODS = [
  { id: "happy", name: "開心" },
  { id: "normal", name: "平常" },
  { id: "sleepy", name: "想睡覺" },
];

// Only the current pet's server-confirmed stage determines which appearances are available.
export function stageUnlocked(stage, current) {
  const index = STAGES.findIndex((s) => s.id === stage);
  return index >= 0 && index <= STAGES.findIndex((s) => s.id === current);
}
