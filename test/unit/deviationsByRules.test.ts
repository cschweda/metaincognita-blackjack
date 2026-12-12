import { describe, expect, it } from 'vitest'
import { adviseHand, adviseInsurance, liveDeviations } from '../../app/utils/advisor'
import { deviationsFor, insuranceIndex } from '../../app/utils/engine/counting'
import { PRESETS, cloneRules } from '../../app/utils/engine/rules'
import type { RuleSet } from '../../app/utils/engine/rules'
import type { Card } from '../../app/utils/engine/cards'
import type { Action } from '../../app/utils/engine/hand'

// The index tables were one set — multi-deck, dealer stands on soft 17 — applied to every table,
// including the single-deck H17 preset. These pin the rule-dependent lines: the insurance index
// by deck count, and the four plays whose published index moves when the dealer hits soft 17.

const c = (rank: number, suit: Card['suit'] = 'spades'): Card => ({ rank, suit })
const withRules = (o: Partial<RuleSet>): RuleSet => ({ ...cloneRules(PRESETS.VEGAS_STRIP_6D!), ...o })
const S17 = withRules({ surrender: 'late' })
const H17 = withRules({ surrender: 'late', dealerHitsSoft17: true })
const ALL: Action[] = ['hit', 'stand', 'double', 'surrender']
const byId = (rules: RuleSet, id: string) => deviationsFor(rules).find(d => d.id === id)

describe('the insurance index follows the deck count', () => {
  it('is +1.4 at one deck, +2.4 at two, +3 in a shoe', () => {
    expect(insuranceIndex(withRules({ decks: 1 }))).toBe(1.4)
    expect(insuranceIndex(withRules({ decks: 2 }))).toBe(2.4)
    for (const decks of [4, 6, 8] as const) expect(insuranceIndex(withRules({ decks }))).toBe(3)
  })

  it('the advisor takes insurance from that index, and says which one', () => {
    const single = withRules({ decks: 1 })
    expect(adviseInsurance(1.5, true, single).take).toBe(true)
    expect(adviseInsurance(1.3, true, single).take).toBe(false)
    expect(adviseInsurance(1.5, true, single).reasoning).toContain('+1.4')
    expect(adviseInsurance(2.9, true, S17).take).toBe(false)
    expect(adviseInsurance(3, true, S17).take).toBe(true)
    expect(adviseInsurance(5, false, single).take).toBe(false) // advanced off → never
  })

  it('the Learn table prints the same index', () => {
    const ins = liveDeviations(withRules({ decks: 2 })).find(d => d.dev.id === 'insurance')!
    expect(ins.threshold).toEqual({ kind: 'min', value: 2.4 })
  })
})

describe('indices that move when the dealer hits soft 17', () => {
  it('leaves the S17 table exactly as published', () => {
    expect(byId(S17, '11vA-double')?.minTrueCount).toBe(1)
    expect(byId(S17, '10vA-double')?.minTrueCount).toBe(4)
    expect(byId(S17, '12v6-hit')?.maxTrueCount).toBe(-1)
    expect(byId(S17, 'fab-15vA')?.minTrueCount).toBe(1)
  })

  it('doubles 10 v A a count earlier and keeps standing 12 v 6 two counts longer', () => {
    expect(byId(H17, '10vA-double')?.minTrueCount).toBe(3)
    expect(byId(H17, '12v6-hit')?.maxTrueCount).toBe(-3)
  })

  it('turns 11 v A and 15 v A into reversals: the H17 book already makes the play', () => {
    expect(byId(H17, '11vA-double')).toBeUndefined()
    expect(byId(H17, '11vA-hit')).toMatchObject({ maxTrueCount: -1, play: 'hit' })
    expect(byId(H17, 'fab-15vA')).toBeUndefined()
    expect(byId(H17, 'fab-15vA-keep')).toMatchObject({ maxTrueCount: -1, play: 'hit' })
  })

  it('the advisor hits 11 v A in a negative H17 shoe and doubles otherwise', () => {
    const hand = { cards: [c(6), c(5)], fromSplit: false }
    const low = adviseHand(hand, c(14), H17, -2, true, ALL)
    expect(low.book).toBe('double')
    expect(low.action).toBe('hit')
    expect(low.deviation?.id).toBe('11vA-hit')
    const even = adviseHand(hand, c(14), H17, 0, true, ALL)
    expect(even.action).toBe('double')
    expect(even.deviation).toBeNull()
  })

  it('12 v 6 at TC −2 is a hit at S17 and a stand at H17', () => {
    const hand = { cards: [c(10), c(2)], fromSplit: false }
    expect(adviseHand(hand, c(6), S17, -2, true, ALL).action).toBe('hit')
    expect(adviseHand(hand, c(6), H17, -2, true, ALL).action).toBe('stand')
    expect(adviseHand(hand, c(6), H17, -4, true, ALL).action).toBe('hit')
  })

  it('every deviation the Learn table lists is one the advisor would actually call', () => {
    for (const rules of [S17, H17, withRules({ decks: 1, dealerHitsSoft17: true })]) {
      for (const { dev, threshold } of liveDeviations(rules)) {
        expect(Number.isFinite(threshold.value), `${rules.name} ${dev.id}`).toBe(true)
        expect(deviationsFor(rules).some(d => d.id === dev.id), dev.id).toBe(true)
      }
    }
  })
})
