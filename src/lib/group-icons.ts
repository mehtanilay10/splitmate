export const DEFAULT_GROUP_ICON = 'receipt'
export const DEFAULT_GROUP_CURRENCY = 'INR'
export const DEFAULT_GROUP_ICON_COLOR = '#10b981'

export const GROUP_ICON_COLORS = [
  '#10b981',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
  '#f59e0b',
  '#ef4444',
  '#14b8a6',
  '#f97316',
  '#6366f1',
  '#84cc16',
] as const

export const GROUP_CURRENCIES = [
  { code: 'INR', label: 'INR (₹) — Indian Rupee' },
  { code: 'USD', label: 'USD ($) — US Dollar' },
  { code: 'EUR', label: 'EUR (€) — Euro' },
  { code: 'GBP', label: 'GBP (£) — British Pound' },
  { code: 'AUD', label: 'AUD ($) — Australian Dollar' },
  { code: 'CAD', label: 'CAD ($) — Canadian Dollar' },
  { code: 'SGD', label: 'SGD ($) — Singapore Dollar' },
  { code: 'JPY', label: 'JPY (¥) — Japanese Yen' },
] as const

export const GROUP_ICON_KEYS = [
  { key: 'receipt', label: 'Expenses' },
  { key: 'home', label: 'Home' },
  { key: 'plane', label: 'Travel' },
  { key: 'utensils', label: 'Dining' },
  { key: 'cart', label: 'Groceries' },
  { key: 'car', label: 'Commute' },
  { key: 'zap', label: 'Utilities' },
  { key: 'coffee', label: 'Coffee' },
  { key: 'party', label: 'Events' },
  { key: 'umbrella', label: 'Beach' },
  { key: 'mountain', label: 'Trip' },
  { key: 'tent', label: 'Camping' },
  { key: 'briefcase', label: 'Work' },
  { key: 'gamepad', label: 'Games' },
  { key: 'music', label: 'Music' },
  { key: 'paw', label: 'Pets' },
] as const

export function getRandomGroupIconKey(): string {
  return GROUP_ICON_KEYS[Math.floor(Math.random() * GROUP_ICON_KEYS.length)].key
}

export function getRandomGroupIconColor(): string {
  return GROUP_ICON_COLORS[Math.floor(Math.random() * GROUP_ICON_COLORS.length)]
}
