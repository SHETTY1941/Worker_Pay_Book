import { BrickWall, Car, ChefHat, Hammer, Hand, HardHat, Milk, Newspaper, ShieldCheck, Shirt, Sparkles, UserRound } from 'lucide-react';

// Every worker has a category; each category belongs to Work or Home.
// payType / unitName / taskName are the defaults suggested when the category is picked.
export const CATEGORIES = [
  { key: 'LABOUR', group: 'WORK', icon: HardHat, payType: 'MONTHLY' },
  { key: 'MASON', group: 'WORK', icon: BrickWall, payType: 'MONTHLY' },
  { key: 'HELPER', group: 'WORK', icon: Hand, payType: 'DAILY' },
  { key: 'CARPENTER', group: 'WORK', icon: Hammer, payType: 'DAILY' },
  { key: 'OTHER_WORK', group: 'WORK', icon: UserRound, payType: 'MONTHLY', custom: true },
  { key: 'MAID', group: 'HOME', icon: Sparkles, payType: 'MONTHLY' },
  { key: 'COOK', group: 'HOME', icon: ChefHat, payType: 'MONTHLY' },
  { key: 'DRIVER', group: 'HOME', icon: Car, payType: 'MONTHLY' },
  { key: 'MILK', group: 'HOME', icon: Milk, payType: 'PER_UNIT', unitKey: 'litre', dailyQuantity: '1' },
  { key: 'NEWSPAPER', group: 'HOME', icon: Newspaper, payType: 'PER_UNIT', unitKey: 'paper', dailyQuantity: '1' },
  { key: 'WASHING', group: 'HOME', icon: Shirt, payType: 'PER_TASK', taskKey: 'clothes' },
  { key: 'WATCHMAN', group: 'HOME', icon: ShieldCheck, payType: 'MONTHLY' },
  { key: 'OTHER_HOME', group: 'HOME', icon: UserRound, payType: 'MONTHLY', custom: true },
];

export const categoryInfo = (key) => CATEGORIES.find((c) => c.key === key) || CATEGORIES[0];

/** "Maid", or the custom name for "Other". */
export function categoryName(worker, t) {
  if (worker?.categoryLabel) return worker.categoryLabel;
  return t(`category.${worker?.category || 'LABOUR'}`);
}

/** Is this worker counted by quantity (milk...) or pieces (washing...)? */
export const isPerUnit = (w) => w?.payType === 'PER_UNIT';
export const isPerTask = (w) => w?.payType === 'PER_TASK';
export const isCounted = (w) => isPerUnit(w) || isPerTask(w);

/** "1.5", "25" - quantities without trailing zeros. */
export function formatQty(value) {
  const n = Number(value) || 0;
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}
