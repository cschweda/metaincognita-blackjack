import type { Card } from './engine/cards'
import { bucketOf } from './engine/cards'
import type { RuleSet } from './engine/rules'
import type { Action } from './engine/hand'
import { handTotal, isPair } from './engine/hand'
import { bookPlay, clampToLegal } from './engine/basicStrategy'
import type { Deviation } from './engine/counting'
import type { DecisionRecord, RoundRecord } from '../stores/useBlackjackStore'
import { deviationFor, deviationThreshold, deviationsFor, insuranceIndex } from './engine/counting'
import { formatCents, signedCents } from './format'

export interface AdvisorInput {
  cards: Card[]
  fromSplit: boolean
  /** Hands already formed at this spot — prices the resplit ladder that actually remains. */
  handsFormed?: number
}

export interface AdvisorRecommendation {
  /** What to do — the deviation play when one is active and legal, else the book play. */
  action: Action
  /** Pure basic strategy (deviation-free), clamped to legal actions. */
  book: Action
  evs: Partial<Record<Action, number>>
  deviation: Deviation | null
  reasoning: string
}

const LABEL: Record<Action, string> = {
  hit: 'Hit', stand: 'Stand', double: 'Double', split: 'Split', surrender: 'Surrender'
}

export function pctEV(v: number | undefined): string {
  return v === undefined ? '—' : `${(v * 100).toFixed(1)}%`
}

function buildReasoning(
  book: Action, evs: Partial<Record<Action, number>>, deviation: Deviation | null, tc: number
): string {
  if (deviation) {
    return `Count call: TC ${tc.toFixed(1)} — ${deviation.description}. Book without the count: ${LABEL[book]}.`
  }
  const ranked = (Object.entries(evs) as Array<[Action, number | undefined]>)
    .filter((entry): entry is [Action, number] => entry[1] !== undefined)
    .sort((a, b) => b[1] - a[1])
  const runnerUp = ranked.find(([action]) => action !== book)
  return runnerUp
    ? `${LABEL[book]}: EV ${pctEV(evs[book])} beats ${LABEL[runnerUp[0]].toLowerCase()} at ${pctEV(runnerUp[1])}.`
    : `${LABEL[book]} is the only play.`
}

export function adviseHand(
  input: AdvisorInput, up: Card, rules: RuleSet, tc: number, advanced: boolean, legal: Action[]
): AdvisorRecommendation {
  const upB = bucketOf(up)
  const { total, soft } = handTotal(input.cards)
  const isPairHand = isPair(input.cards)
  const rec = bookPlay(rules, upB, {
    total, soft,
    twoCards: input.cards.length === 2,
    fromSplit: input.fromSplit,
    // by the cards, not by legality — clampToLegal below drops an unavailable split
    pair: isPair(input.cards) ? bucketOf(input.cards[0]!) : null,
    handsFormed: input.handsFormed
  })
  const book = clampToLegal(rec.action as Action, rec.evs, legal)
  // Only price what the table is offering. AdvisorPanel renders this map verbatim, sorted
  // descending with no filtering, and useGameLoop writes it into every persisted DecisionRecord —
  // so an unavailable action here becomes a phantom row in the coach panel and in history forever,
  // and buildReasoning picks it as the runner-up ("Hit: EV -53.5% beats split at -47.6%", naming a
  // play with no button and stating the comparison backwards).
  const offered = Object.fromEntries(
    (Object.entries(rec.evs) as Array<[Action, number | undefined]>)
      .filter(([a, v]) => v !== undefined && legal.includes(a))
  ) as Partial<Record<Action, number>>

  let action = book
  let deviation: Deviation | null = null
  if (advanced) {
    const pool = deviationsFor(rules)
    const dev = deviationFor(
      // Legality-gated ON PURPOSE, and NOT the same question the pricing pair answers.
      // deviationFor's contract (counting.ts) is explicit: "callers pass pair: null when the pair
      // cannot be split", because an unsplittable 8,8 IS a hard 16 and must pick up the hard-16
      // index. Deriving this from the cards instead cost the counter their Illustrious-18 play —
      // 8,8 v T at the split cap returned hit/no-deviation where the book stands, and the trainer
      // then graded the correct stand as a mistake and fed it to the drills.
      { total, soft, pair: isPairHand && legal.includes('split') ? bucketOf(input.cards[0]!) : null },
      upB, tc, pool,
      legal.includes('surrender'))
    // A deviation that lands on the book play is not a deviation. fab-15vT-keep ("hit, do not
    // surrender") matches a three-card 15 where surrender is already gone, and 11vA-double matches
    // an H17 table whose book doubles anyway — both were badged as count calls, persisted with a
    // deviationId, and credited as "First correct deviation" for a plain basic-strategy play.
    if (dev && dev.play !== 'take-insurance' && dev.play !== book && legal.includes(dev.play as Action)) {
      deviation = dev
      action = dev.play as Action
    }
  }

  return {
    action,
    book,
    evs: offered,
    deviation,
    reasoning: buildReasoning(book, offered, deviation, tc)
  }
}

/** "+3", "+1.4" — an index as the player reads it. */
export function formatIndex(value: number): string {
  return `${value >= 0 ? '+' : '−'}${Math.abs(value)}`
}

export function adviseInsurance(
  tc: number, advanced: boolean, rules: Pick<RuleSet, 'decks'>
): { take: boolean, reasoning: string } {
  const index = insuranceIndex(rules)
  if (advanced && tc >= index) {
    return { take: true, reasoning: `TC ${tc.toFixed(1)} ≥ ${formatIndex(index)} — insurance is profitable here (Illustrious 18 #1).` }
  }
  return { take: false, reasoning: 'Book play: never take insurance — 2:1 pay on worse-than-2:1 odds.' }
}

/**
 * The play a recorded decision was graded against: the count's play when a deviation was live,
 * the book's otherwise. `book` alone is pure basic strategy, so printing it beside a decision
 * graded on a deviation told a player who had just made the book play that the book said
 * otherwise — or congratulated a correct count stand with "Book agrees" when the book hits.
 */
export function advisedPlay(d: Pick<DecisionRecord, 'book' | 'deviationPlay'>): Action {
  return d.deviationPlay ?? d.book
}

export interface LiveDeviation {
  dev: Deviation
  /** The index that actually governs under these rules (surrender-adjusted where it applies). */
  threshold: { kind: 'min' | 'max', value: number }
  /** What basic strategy does with the hand under these rules. */
  book: string
}

/**
 * The deviations that are REAL deviations under a rule set, each with the threshold the advisor
 * grades against. The Learn table and the Deviation Quiz both read this, so neither can teach an
 * index the table then marks wrong:
 *
 * - the play must be on offer (Fab 4 needs late surrender; a restricted double rule removes the
 *   hard-9 doubles; insurance needs the insurance rule),
 * - it must be reachable (15 v T never stands while surrender is available), and
 * - it must differ from the book (11 v A is simply the book double under H17).
 *
 * Judged for the opening two-card decision, which is where every one of these indices is defined.
 */
export function liveDeviations(rules: RuleSet): LiveDeviation[] {
  const surrenderLegal = rules.surrender === 'late'
  const out: LiveDeviation[] = []
  for (const dev of deviationsFor(rules)) {
    const threshold = deviationThreshold(dev, surrenderLegal)
    if (dev.play === 'take-insurance') {
      if (rules.insurance) out.push({ dev, threshold, book: 'decline' })
      continue
    }
    if (!Number.isFinite(threshold.value)) continue
    const rec = bookPlay(rules, dev.up, {
      total: dev.total, soft: dev.soft, twoCards: true, fromSplit: false, pair: dev.pair
    })
    if (rec.evs[dev.play] === undefined) continue // the table does not offer this play
    if (rec.action === dev.play) continue
    out.push({ dev, threshold, book: rec.action })
  }
  return out
}

export const SIDE_BET_CAUTION
  = 'Side bets carry a far higher house edge than the main game — book play is to skip them.'

/** (EV[book] − EV[action]) × bet, floored at 0; unpriceable actions cost 0.
 *  Call ONLY for graded mistakes: a correct deviation play diverges from book by design
 *  and must be recorded at $0 — the caller guards with `correct ? 0 : decisionCost(...)`. */
export function decisionCost(
  evs: Partial<Record<Action, number>>, action: Action, book: Action, bet: number
): number {
  const evAction = evs[action]
  const evBook = evs[book]
  if (evAction === undefined || evBook === undefined) return 0
  return Math.max(0, Math.round((evBook - evAction) * bet))
}

// ── round-outcome summary (spec: docs/superpowers/specs/2026-06-13-round-outcome-presentation-design.md) ──

export interface RoundSummary {
  outcome: 'win' | 'lose' | 'push' | 'blackjack' | 'mixed'
  /** Hero hands + side bets + insurance, signed cents. */
  netCents: number
  headline: string
  why: string
  /** Strategy recap, mistakes first — hidden in exam mode by the panel. */
  moments: string[]
}

const ACTION_GERUND: Record<Action, string> = {
  hit: 'draw on', stand: 'stand on', double: 'double', split: 'split', surrender: 'surrender'
}
const ACTION_PAST: Record<Action, string> = {
  hit: 'drew', stand: 'stood', double: 'doubled', split: 'split', surrender: 'surrendered'
}

// money formatting: the shared family helpers in ~/utils/format

function situationOf(d: DecisionRecord): string {
  const up = d.dealerUp.slice(0, -1) // strip the suit glyph: '10♦' → '10'
  if (d.pair && d.pairBucket !== null) {
    const rank = d.pairBucket === 11 ? 'aces' : d.pairBucket === 10 ? 'tens' : `${d.pairBucket}s`
    return `a pair of ${rank} vs ${up}`
  }
  return `${d.soft ? 'soft' : 'hard'} ${d.total} vs ${up}`
}

type RecordedHand = RoundRecord['spots'][number]['hands'][number]

function handResultClause(hand: RecordedHand, dealer: RoundRecord['dealer']): string {
  const total = hand.total
  switch (hand.outcome) {
    case 'surrender':
      // under no-peek a natural takes the WHOLE wager (MA §8) — read the settlement, do not
      // assume half, or the recap contradicts the bankroll line beside it
      return hand.net <= -hand.bet
        ? 'you surrendered, but the dealer natural took the full bet'
        : 'you surrendered for half the bet'
    case 'blackjack':
      return 'your blackjack pays before the dealer even plays'
    case 'push':
      return total !== undefined ? `your ${total} pushes — bet returned` : 'a push — bet returned'
    case 'win':
      if (dealer.busted) return total !== undefined ? `your ${total} stands` : 'your hand stands'
      return total !== undefined ? `your ${total} wins` : 'your hand wins'
    default: // lose
      if (total !== undefined && total > 21) return `your ${total} busted`
      return total !== undefined ? `beating your ${total}` : 'beating your hand'
  }
}

/** Turn a settled round record into the advisor's announcement: headline, why, money, recap. */
export function summarizeRound(round: RoundRecord): RoundSummary | null {
  const hero = round.spots.find(s => s.occupant === 'hero')
  if (!hero || hero.hands.length === 0) return null

  const netCents = hero.hands.reduce((s, h) => s + h.net, 0)
    + hero.sideBets.reduce((s, b) => s + b.net, 0)
    + hero.insuranceNet

  const outcomes = new Set(hero.hands.map(h => h.outcome))
  const outcome: RoundSummary['outcome']
    = hero.hands.length > 1 && outcomes.size > 1
      ? 'mixed'
      : outcomes.has('blackjack')
        ? 'blackjack'
        : outcomes.has('win')
          ? 'win'
          : outcomes.has('push')
            ? 'push'
            : 'lose'

  const headline
    = outcome === 'blackjack'
      ? `Blackjack! ${signedCents(netCents)}`
      : outcome === 'mixed'
        ? `Split hands: ${signedCents(netCents)}`
        : netCents > 0
          ? `Won ${formatCents(netCents)}`
          : netCents < 0
            ? `Lost ${formatCents(netCents)}`
            : 'Push — bet returned'

  const dealerPart = round.dealer.blackjack
    ? 'Dealer had blackjack'
    : round.dealer.busted
      ? `Dealer busted with ${round.dealer.total}`
      : `Dealer made ${round.dealer.total}`

  let why: string
  if (hero.hands.length > 1) {
    const parts = hero.hands.map((h, i) => {
      const t = h.total !== undefined ? `${h.total} ` : ''
      const verb = h.outcome === 'win' ? 'won' : h.outcome === 'push' ? 'pushed' : h.outcome === 'blackjack' ? 'blackjack' : 'lost'
      return `hand ${i + 1} ${t}${verb}`
    })
    why = `${dealerPart} — ${parts.join(', ')}.`
  } else {
    const hand = hero.hands[0]!
    const clause = handResultClause(hand, round.dealer)
    if (hand.outcome === 'lose' && !round.dealer.busted && !round.dealer.blackjack
      && !(hand.total !== undefined && hand.total > 21)) {
      why = `Dealer's ${round.dealer.total} beats ${clause.replace('beating ', '')}.`
    } else {
      why = `${dealerPart} — ${clause}.`
    }
  }

  const decisions = round.heroDecisions ?? []
  const mistakes = decisions.filter(d => !d.correct).map(d =>
    `${d.deviationPlay ? `Count call at TC ${d.tc.toFixed(1)}` : 'Book'}: ${ACTION_GERUND[advisedPlay(d)]} ${situationOf(d)} — you ${ACTION_PAST[d.action]}${d.costCents > 0 ? ` (cost ${formatCents(d.costCents)})` : ''}`)
  const confirmations = decisions.filter(d => d.correct).map(d =>
    d.deviationId
      ? `Count call: ${ACTION_GERUND[d.action]} ${situationOf(d)} at TC ${d.tc.toFixed(1)} ✓`
      : `Optimal: ${ACTION_GERUND[d.action]} ${situationOf(d)} ✓`)
  const moments = [...mistakes, ...confirmations]
  if (round.heroInsurance) {
    const ins = round.heroInsurance
    if (!ins.correct) {
      moments.push(ins.took === null
        ? `Count said take insurance (TC ${ins.tc.toFixed(1)}) — you declined`
        : 'Insurance is the book\'s worst bet — skip it')
    } else if (ins.took !== null) {
      moments.push(`Insurance at TC ${ins.tc.toFixed(1)} ✓`)
    }
  }

  return { outcome, netCents, headline, why, moments: moments.slice(0, 4) }
}
