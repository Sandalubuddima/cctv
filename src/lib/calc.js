import { round2 } from './format'

// items: [{ qty, unit_sell, unit_cost }]
export function totals(items, discount = 0, advance = 0) {
  let subtotal = 0
  let cost = 0
  for (const it of items) {
    const q = Number(it.qty) || 0
    subtotal += q * (Number(it.unit_sell) || 0)
    cost += q * (Number(it.unit_cost) || 0)
  }
  subtotal = round2(subtotal)
  cost = round2(cost)
  const disc = Number(discount) || 0
  const adv = Number(advance) || 0
  const total = round2(subtotal - disc)
  return { subtotal, discount: disc, total, advance: adv, balance: round2(total - adv), cost, profit: round2(total - cost) }
}
