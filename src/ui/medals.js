// Time-trial targets for the full-size lap, best first.
export const MEDALS = [
  { key: 'gold', label: 'GOLD', ms: 101000 },
  { key: 'silver', label: 'SILVER', ms: 107000 },
  { key: 'bronze', label: 'BRONZE', ms: 115000 },
]
export const medalFor = (ms) => (ms ? MEDALS.find((m) => ms <= m.ms) || null : null)
