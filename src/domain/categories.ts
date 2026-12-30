export const CATEGORIES = [
  { id: 'rent', name: 'Rent' },
  { id: 'furniture', name: 'Furniture' },
  { id: 'groceries', name: 'Groceries' },
  { id: 'fruits_protein', name: 'Fruits and protein' },
  { id: 'office_travel', name: 'Office travel' },
  { id: 'eating_out', name: 'Eating out' },
  { id: 'electricity', name: 'Electricity' },
  { id: 'internet', name: 'Internet' },
  { id: 'gas', name: 'Gas' },
  { id: 'water', name: 'Water' },
  { id: 'medical', name: 'Medical' },
  { id: 'personal_care', name: 'Salon and personal care' },
  { id: 'clothing', name: 'Clothing' },
  { id: 'shopping', name: 'Shopping' },
  { id: 'gifts', name: 'Gifts' },
  { id: 'gym', name: 'Gym' },
  { id: 'subscriptions', name: 'Subscriptions' },
  { id: 'household_setup', name: 'Household setup' },
  { id: 'entertainment', name: 'Entertainment' },
  { id: 'parents', name: 'Parents' },
  { id: 'miscellaneous', name: 'Miscellaneous' },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]['id'];

/** Interest, GST and fees posted by a card issuer. Assigned automatically, never picked. */
export const CARD_CHARGES = 'card_charges';
export type SpendingCategoryId = CategoryId | typeof CARD_CHARGES;

export const CATEGORY_IDS = CATEGORIES.map((category) => category.id) as [
  CategoryId,
  ...CategoryId[],
];

const names = new Map<string, string>(CATEGORIES.map((c) => [c.id, c.name]));
names.set(CARD_CHARGES, 'Card interest and fees');
export const categoryName = (id: string): string => names.get(id) ?? 'Miscellaneous';
