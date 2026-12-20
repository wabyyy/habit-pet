export function mealProgress(foodBalance, feedCost) {
  return foodBalance < feedCost
    ? `還差 ${feedCost - foodBalance} 份就能餵一餐`
    : `目前夠餵 ${Math.floor(foodBalance / feedCost)} 餐`;
}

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
