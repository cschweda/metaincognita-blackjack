import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useGameLoop, __resetGameLoopForTests } from '../../app/composables/useGameLoop'
import { useBlackjackStore } from '../../app/stores/useBlackjackStore'
import type { SessionSettings } from '../../app/stores/useBlackjackStore'
import { __resetCountingForTests } from '../../app/composables/useCounting'
import { PRESETS, cloneRules } from '../../app/utils/engine/rules'
import type { RuleSet } from '../../app/utils/engine/rules'
import { displayCard } from '../../app/utils/engine/cards'
import { mulberry32 } from '../../app/utils/engine/rng'

// The felt is a second copy of the round, assembled event by event. Every logic test passed while
// it showed split hands without their original card, because nothing compared the two copies.
// This plays random rounds and, every time the table comes to rest, checks the felt against the
// engine snapshot the loop has just persisted — cards, stakes, results and the bankroll.

type Loop = ReturnType<typeof useGameLoop>

function settings(rules: RuleSet, o: Partial<SessionSettings> = {}): SessionSettings {
  return {
    rules, mode: 'quick', speed: 'brisk', flair: false, botIds: [],
    advisor: 'exam', count: 'shown', advancedDeviations: false, ...o
  } as SessionSettings
}

function expectFeltMatchesEngine(loop: Loop, where: string): void {
  const store = useBlackjackStore()
  const snap = store.roundSnapshot
  // the active-hand marker only means something on the seat that is waiting for a decision
  const heroActing = loop.canAct.value ? loop.heroSpotId.value : -1
  expect(snap, `${where}: a resting table is always snapshotted`).not.toBeNull()
  const felt = loop.spotsView.value.map(v => ({
    spotId: v.spotId,
    active: v.spotId === heroActing ? v.activeHandIndex : null,
    hands: v.hands.map(h => ({
      cards: h.cards.map(displayCard), bet: h.bet, doubled: h.doubled, fromSplit: h.fromSplit,
      outcome: h.outcome, net: h.net
    })),
    side: v.sideResults.map(r => r.net)
  }))
  const engine = snap!.spots.map(s => ({
    spotId: s.spotId,
    active: s.spotId === heroActing ? s.activeHandIndex : null,
    hands: s.hands.map(h => ({
      cards: h.cards.map(displayCard), bet: h.bet, doubled: h.doubled, fromSplit: h.fromSplit,
      outcome: h.outcome, net: h.netResult
    })),
    side: s.sideBetResults.map(r => r.net)
  }))
  expect(felt, where).toEqual(engine)
  expect(loop.dealerRow.value.map(c => displayCard(c.card)), where).toEqual(snap!.dealerCards.map(displayCard))
  expect(loop.dealerRow.value.map(c => c.faceUp), where)
    .toEqual(snap!.dealerCards.map((_, i) => i !== 1 || snap!.holeRevealed))
}

/** Hero's settled money this round, straight from the engine snapshot. */
function heroSettled(heroSpot: number): number {
  const spot = useBlackjackStore().roundSnapshot!.spots.find(s => s.spotId === heroSpot)!
  return spot.hands.reduce((s, h) => s + (h.outcome === null ? 0 : h.netResult), 0)
    + spot.sideBetResults.reduce((s, r) => s + r.net, 0) + spot.insuranceNet
}

async function playRounds(loop: Loop, rules: RuleSet, rounds: number, seed: number, paced: boolean): Promise<number> {
  const store = useBlackjackStore()
  const rng = mulberry32(seed)
  const settle = async () => {
    if (paced) await vi.runAllTimersAsync()
  }
  let splits = 0
  for (let r = 0; r < rounds; r++) {
    const before = store.bankroll
    const main = rules.minBet * (1 + Math.floor(rng() * 3))
    const side: Record<string, number> = {}
    if (rules.sideBets.twentyOnePlusThree !== 'off' && rng() < 0.5) side.twentyOnePlusThree = rules.minBet
    if (rules.sideBets.luckyLadies !== 'off' && rng() < 0.5) side.luckyLadies = rules.minBet
    if (rules.sideBets.matchTheDealer && rng() < 0.5) side.matchTheDealer = rules.minBet
    if (rules.sideBets.buster !== 'off' && rng() < 0.5) side.buster = rules.minBet
    loop.beginRound(main, side)
    await settle()
    if (loop.phase.value === 'insurance') {
      expectFeltMatchesEngine(loop, `round ${r} insurance`)
      const roll = rng()
      loop.heroInsurance(roll < 0.4 ? Math.floor(main / 2) : null)
      await settle()
    }
    for (let guard = 0; guard < 40 && loop.phase.value === 'playerTurns'; guard++) {
      expect(loop.canAct.value, `round ${r}: a resting table in playerTurns is the hero's turn`).toBe(true)
      expectFeltMatchesEngine(loop, `round ${r} decision ${guard}`)
      expect(store.bankroll, `round ${r} decision ${guard}: bankroll`).toBe(before + heroSettled(loop.heroSpotId.value))
      const legal = loop.legalActions.value
      // lean on split and double so the rare structures actually occur
      const action = legal.includes('split') && rng() < 0.9
        ? 'split'
        : legal.includes('double') && rng() < 0.3 ? 'double' : legal[Math.floor(rng() * legal.length)]!
      if (action === 'split') splits++
      loop.act(action)
      await settle()
    }
    expect(loop.phase.value, `round ${r}`).toBe('complete')
    expectFeltMatchesEngine(loop, `round ${r} settled`)
    expect(store.bankroll, `round ${r} settled: bankroll`).toBe(before + heroSettled(loop.heroSpotId.value))
  }
  return splits
}

const TABLES: Array<[string, () => RuleSet, SessionSettings['botIds']]> = [
  ['Vegas heads-up', () => cloneRules(PRESETS.VEGAS_STRIP_6D!), []],
  ['Massachusetts, every side bet, four companions', () => cloneRules(PRESETS.MA_205CMR!), ['bea', 'nancy', 'mike', 'lou']],
  ['no-peek, resplit aces, five-card 21', () => {
    const r = cloneRules(PRESETS.CUSTOM!)
    r.dealerPeek = false
    r.resplitAces = true
    r.fiveCard21Pays2to1 = true
    return r
  }, ['ivan', 'bea']],
  ['single deck 6:5', () => cloneRules(PRESETS.SINGLE_DECK_65!), ['lou']]
]

// hundreds of full rounds per table — generous under a loaded parallel run
describe('the felt matches the engine whenever the table is at rest', { timeout: 30_000 }, () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    __resetGameLoopForTests()
    __resetCountingForTests()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  for (const [name, makeRules, botIds] of TABLES) {
    it(`quick play — ${name}`, async () => {
      const rules = makeRules()
      const loop = useGameLoop()
      loop.startSession(settings(rules, { botIds }), 50_000_000, 4242)
      const splits = await playRounds(loop, rules, 150, 99, false)
      expect(splits, 'the run must actually exercise splits').toBeGreaterThan(5)
    })
  }

  it('paced play — Massachusetts with companions', async () => {
    vi.useFakeTimers()
    const rules = cloneRules(PRESETS.MA_205CMR!)
    const loop = useGameLoop()
    loop.startSession(settings(rules, { mode: 'casino', botIds: ['bea', 'lou'] }), 50_000_000, 777)
    const splits = await playRounds(loop, rules, 60, 5, true)
    expect(splits).toBeGreaterThan(0)
  })

  it('a table restored from storage shows the same felt it was saved with', async () => {
    const rules = cloneRules(PRESETS.MA_205CMR!)
    let loop = useGameLoop()
    loop.startSession(settings(rules, { botIds: ['bea'] }), 50_000_000, 31)
    const rng = mulberry32(8)
    let restoredMidRound = 0
    for (let r = 0; r < 80; r++) {
      loop.beginRound(rules.minBet, { buster: rules.minBet })
      if (loop.phase.value === 'insurance') loop.heroInsurance(null)
      for (let guard = 0; guard < 40 && loop.phase.value === 'playerTurns'; guard++) {
        const legal = loop.legalActions.value
        loop.act(legal.includes('split') ? 'split' : legal[Math.floor(rng() * legal.length)]!)
        if (loop.phase.value === 'playerTurns' && rng() < 0.5) {
          // a reload: module state is rebuilt from what was persisted
          __resetGameLoopForTests()
          setActivePinia(createPinia())
          loop = useGameLoop()
          expect(loop.restoreSession()).toBe(true)
          expectFeltMatchesEngine(loop, `round ${r} after reload`)
          expect(loop.canAct.value).toBe(true)
          restoredMidRound++
        }
      }
      expect(loop.phase.value).toBe('complete')
    }
    expect(restoredMidRound).toBeGreaterThan(10)
  })
})
