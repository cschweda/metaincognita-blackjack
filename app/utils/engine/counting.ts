import type { Card, Bucket } from './cards'
import { bucketOf } from './cards'
import type { RuleSet } from './rules'

/** Hi-Lo tags (spec §4.8). */
export function hiLoValue(card: Card): -1 | 0 | 1 {
  const b = bucketOf(card)
  if (b >= 2 && b <= 6) return 1
  if (b >= 7 && b <= 9) return 0
  return -1
}

/** Playing advantage at a true count: −baseEdge + 0.5% per TC — the one edge model every
 *  surface shares (count panel, Bet Lab). Educational estimate, not betting advice (spec §6
 *  scope). With no measured edge supplied it assumes the classic ~0.5% base, which is exactly
 *  the familiar (TC − 1) × 0.5% heuristic. */
export function advantageEstimate(trueCount: number, baseEdge = 0.005): number {
  return 0.005 * trueCount - baseEdge
}

/** Tracks the running count from VISIBLE cards only — burn cards never reach observe(). */
export class CountTracker {
  running = 0
  cardsSeen = 0

  observe(card: Card): void {
    this.running += hiLoValue(card)
    this.cardsSeen++
  }

  trueCount(decksRemaining: number): number {
    return this.running / Math.max(0.5, decksRemaining)
  }

  advantageEstimate(decksRemaining: number, baseEdge?: number): number {
    return advantageEstimate(this.trueCount(decksRemaining), baseEdge)
  }

  reset(): void {
    this.running = 0
    this.cardsSeen = 0
  }
}

export interface Deviation {
  id: string
  description: string
  /** Applies when TC ≥ minTrueCount. */
  minTrueCount?: number
  /** Reverse plays: applies strictly BELOW this index — at the index itself the book play
   *  stands (published convention: the index is the count at/above which you take the
   *  book-positive action). */
  maxTrueCount?: number
  /** The index when late surrender is legal for the hand. The classic index measures
   *  stand-vs-hit, but with surrender available the stand play has to beat surrender's fixed
   *  −0.50 instead. Infinity → never stand while surrender is on the table, which is the case
   *  for every stand play here: see the note on ILLUSTRIOUS_18. */
  lsMinTrueCount?: number
  total: number
  soft: boolean
  pair: Bucket | null
  up: Bucket
  play: 'stand' | 'hit' | 'double' | 'split' | 'take-insurance' | 'surrender'
}

/** Illustrious 18 (Don Schlesinger), Hi-Lo, multi-deck ordering. Advanced mode only (spec §6). */
export const ILLUSTRIOUS_18: Deviation[] = [
  { id: 'insurance', description: 'Take insurance', minTrueCount: 3, total: 0, soft: false, pair: null, up: 11, play: 'take-insurance' },
  // With LS legal the book play is surrender (−0.50), and standing never catches it. A richer
  // shoe does not help the stand: more tens means more pat dealer twenties, so the dealer's bust
  // rate with a ten or nine up FALLS as the count rises. Stand 16 v T is about −0.54 at TC 0,
  // −0.56 at +4 and −0.58 at +8 (fixed-composition calculation, and a real-shoe simulation agrees
  // within its error). The stand index is 0 only because HITTING gets worse faster.
  // These carried +4 and +5 until 2026-12, on a comment that said the stand EV rose a point per
  // count — the sign was wrong, and the table told counters to stand instead of surrender at
  // exactly the counts where their biggest bets were out.
  { id: '16vT-stand', description: 'Stand 16 vs T', minTrueCount: 0, lsMinTrueCount: Number.POSITIVE_INFINITY, total: 16, soft: false, pair: null, up: 10, play: 'stand' },
  { id: '15vT-stand', description: 'Stand 15 vs T', minTrueCount: 4, lsMinTrueCount: Number.POSITIVE_INFINITY, total: 15, soft: false, pair: null, up: 10, play: 'stand' },
  { id: 'TTv5-split', description: 'Split T,T vs 5', minTrueCount: 5, total: 20, soft: false, pair: 10, up: 5, play: 'split' },
  { id: 'TTv6-split', description: 'Split T,T vs 6', minTrueCount: 4, total: 20, soft: false, pair: 10, up: 6, play: 'split' },
  { id: '10vT-double', description: 'Double 10 vs T', minTrueCount: 4, total: 10, soft: false, pair: null, up: 10, play: 'double' },
  { id: '12v3-stand', description: 'Stand 12 vs 3', minTrueCount: 2, total: 12, soft: false, pair: null, up: 3, play: 'stand' },
  { id: '12v2-stand', description: 'Stand 12 vs 2', minTrueCount: 3, total: 12, soft: false, pair: null, up: 2, play: 'stand' },
  { id: '11vA-double', description: 'Double 11 vs A', minTrueCount: 1, total: 11, soft: false, pair: null, up: 11, play: 'double' },
  { id: '9v2-double', description: 'Double 9 vs 2', minTrueCount: 1, total: 9, soft: false, pair: null, up: 2, play: 'double' },
  { id: '10vA-double', description: 'Double 10 vs A', minTrueCount: 4, total: 10, soft: false, pair: null, up: 11, play: 'double' },
  { id: '9v7-double', description: 'Double 9 vs 7', minTrueCount: 3, total: 9, soft: false, pair: null, up: 7, play: 'double' },
  { id: '16v9-stand', description: 'Stand 16 vs 9', minTrueCount: 5, lsMinTrueCount: Number.POSITIVE_INFINITY, total: 16, soft: false, pair: null, up: 9, play: 'stand' },
  { id: '13v2-hit', description: 'Hit 13 vs 2 in negative counts', maxTrueCount: -1, total: 13, soft: false, pair: null, up: 2, play: 'hit' },
  { id: '12v4-hit', description: 'Hit 12 vs 4 in negative counts', maxTrueCount: 0, total: 12, soft: false, pair: null, up: 4, play: 'hit' },
  { id: '12v5-hit', description: 'Hit 12 vs 5 in negative counts', maxTrueCount: -2, total: 12, soft: false, pair: null, up: 5, play: 'hit' },
  { id: '12v6-hit', description: 'Hit 12 vs 6 in negative counts', maxTrueCount: -1, total: 12, soft: false, pair: null, up: 6, play: 'hit' },
  { id: '13v3-hit', description: 'Hit 13 vs 3 in negative counts', maxTrueCount: -2, total: 13, soft: false, pair: null, up: 3, play: 'hit' }
]

/** Fab 4 surrender deviations (Schlesinger), Hi-Lo multi-deck S17 thresholds — same basis
 *  as the Illustrious 18 table above. Only meaningful when rules.surrender === 'late'. */
export const FAB_4: Deviation[] = [
  { id: 'fab-14vT', description: 'Surrender 14 vs T', minTrueCount: 3, total: 14, soft: false, pair: null, up: 10, play: 'surrender' },
  { id: 'fab-15v9', description: 'Surrender 15 vs 9', minTrueCount: 2, total: 15, soft: false, pair: null, up: 9, play: 'surrender' },
  { id: 'fab-15vA', description: 'Surrender 15 vs A', minTrueCount: 1, total: 15, soft: false, pair: null, up: 11, play: 'surrender' },
  { id: 'fab-15vT-keep', description: 'Hit 15 vs T in a negative shoe (book surrenders)', maxTrueCount: 0, total: 15, soft: false, pair: null, up: 10, play: 'hit' }
]

/**
 * Hi-Lo insurance index by deck count. Fewer decks means each seen card moves the ten density
 * further, so the break-even count comes sooner: +1.4 at one deck, +2.4 at two, +3 in a shoe.
 */
export function insuranceIndex(rules: Pick<RuleSet, 'decks'>): number {
  return rules.decks === 1 ? 1.4 : rules.decks === 2 ? 2.4 : 3
}

/**
 * The deviation table for a rule set. ILLUSTRIOUS_18 and FAB_4 above are the published
 * multi-deck, dealer-stands-on-soft-17 set, and they used to be applied to every table as they
 * stood — including the single-deck H17 preset. Two things depend on the rules:
 *
 * - the insurance index follows the deck count (`insuranceIndex`);
 * - four indices move when the dealer hits soft 17: 10 v A doubles at +3 rather than +4,
 *   12 v 6 stands down to −3 rather than −1, and 11 v A and 15 v A drop to −1 — below the
 *   zero point, so the H17 BOOK already doubles and surrenders them and the count's
 *   contribution is the reverse call: hit in a negative shoe.
 *
 * The remaining indices are the shoe-game values at every deck count; one- and two-deck
 * indices for those plays differ by a point or so and are not modelled (Learn says so).
 */
export function deviationsFor(
  rules: Pick<RuleSet, 'decks' | 'dealerHitsSoft17' | 'surrender'>
): Deviation[] {
  const out: Deviation[] = []
  const pool = rules.surrender === 'late' ? [...ILLUSTRIOUS_18, ...FAB_4] : ILLUSTRIOUS_18
  for (const dev of pool) {
    if (dev.id === 'insurance') {
      out.push({ ...dev, minTrueCount: insuranceIndex(rules) })
    } else if (!rules.dealerHitsSoft17) {
      out.push(dev)
    } else if (dev.id === '10vA-double') {
      out.push({ ...dev, minTrueCount: 3 })
    } else if (dev.id === '12v6-hit') {
      out.push({ ...dev, maxTrueCount: -3 })
    } else if (dev.id === '11vA-double') {
      out.push({
        id: '11vA-hit', description: 'Hit 11 vs A in a negative shoe (book doubles)',
        maxTrueCount: -1, total: 11, soft: false, pair: null, up: 11, play: 'hit'
      })
    } else if (dev.id === 'fab-15vA') {
      out.push({
        id: 'fab-15vA-keep', description: 'Hit 15 vs A in a negative shoe (book surrenders)',
        maxTrueCount: -1, total: 15, soft: false, pair: null, up: 11, play: 'hit'
      })
    } else {
      out.push(dev)
    }
  }
  return out
}

/** The threshold that actually governs a deviation under the table's surrender rules. */
export function deviationThreshold(
  dev: Deviation, surrenderLegal = false
): { kind: 'min' | 'max', value: number } {
  if (dev.maxTrueCount !== undefined) return { kind: 'max', value: dev.maxTrueCount }
  const min = surrenderLegal && dev.lsMinTrueCount !== undefined ? dev.lsMinTrueCount : dev.minTrueCount!
  return { kind: 'min', value: min }
}

/** minTrueCount deviations fire at TC ≥ index; maxTrueCount reversals strictly below it. */
export function deviationActive(dev: Deviation, trueCount: number, surrenderLegal = false): boolean {
  const t = deviationThreshold(dev, surrenderLegal)
  return t.kind === 'min' ? trueCount >= t.value : trueCount < t.value
}

export function deviationFor(
  state: { total: number, soft: boolean, pair: Bucket | null },
  up: Bucket,
  trueCount: number,
  pool: Deviation[] = ILLUSTRIOUS_18,
  /** Whether the hand could surrender instead — shifts the stand-vs-surrender composites. */
  surrenderLegal = false
): Deviation | null {
  for (const dev of pool) {
    if (dev.id === 'insurance') continue // insurance is queried separately by the advisor
    if (dev.up !== up || dev.total !== state.total || dev.soft !== state.soft) continue
    // total-based deviations (pair: null) never apply to a splittable pair — 8,8 vs T is a
    // split, not a hard-16 stand; callers pass pair: null when the pair cannot be split
    if (dev.pair !== state.pair) continue
    if (deviationActive(dev, trueCount, surrenderLegal)) return dev
  }
  return null
}
