import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useGameLoop, __resetGameLoopForTests } from '../../app/composables/useGameLoop'
import { useBlackjackStore } from '../../app/stores/useBlackjackStore'
import type { SessionSettings } from '../../app/stores/useBlackjackStore'
import { __resetCountingForTests } from '../../app/composables/useCounting'
import { PRESETS, cloneRules } from '../../app/utils/engine/rules'
import { BlackjackGame } from '../../app/utils/engine/round'
import { displayCard } from '../../app/utils/engine/cards'
import { handTotal } from '../../app/utils/engine/hand'

// What the FELT shows, not what the engine holds. The engine, the bankroll and the history
// record were right all along; the seat lost each split hand's original card and showed split
// aces' results before the dealer played. The browser specs only counted chip stacks, so
// neither was visible to any test.

const HERO = 3

function settings(o: Partial<SessionSettings> = {}): SessionSettings {
  const rules = cloneRules(PRESETS.VEGAS_STRIP_6D!)
  rules.sideBets = { twentyOnePlusThree: 'off', luckyLadies: 'off', matchTheDealer: false, buster: 'off' }
  return {
    rules, mode: 'casino', speed: 'normal', flair: false, botIds: [],
    advisor: 'feedback', count: 'off', advancedDeviations: false, ...o
  } as SessionSettings
}

/** First seed whose heads-up opening deal reaches the hero's turn in a state `want` accepts. */
function seedWhere(rules: SessionSettings['rules'], want: (g: BlackjackGame) => boolean): number {
  for (let seed = 1; seed < 20_000; seed++) {
    const g = new BlackjackGame(rules, { seed })
    g.beginRound([{ spotId: HERO, mainBet: 1000 }])
    if (g.phase === 'playerTurns' && want(g)) return seed
  }
  throw new Error('no seed deals that hand')
}
const pairOf = (rank: number) => (g: BlackjackGame) => g.spots[0]!.hands[0]!.cards.every(c => c.rank === rank)

describe('what the seat shows across a split', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    __resetGameLoopForTests()
    __resetCountingForTests()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  const shown = (loop: ReturnType<typeof useGameLoop>) =>
    loop.spotsView.value[0]!.hands.map(h => h.cards.map(displayCard))

  for (const mode of ['casino', 'quick'] as const) {
    it(`keeps each split hand's original card on the felt (${mode})`, async () => {
      const s = settings({ mode })
      const loop = useGameLoop()
      loop.startSession(s, 100_000, seedWhere(s.rules, pairOf(8)))
      loop.beginRound(1000, {})
      await vi.runAllTimersAsync()
      const [first, second] = shown(loop)[0]!

      loop.act('split')
      await vi.runAllTimersAsync()
      // hand one: its 8 plus the card dealt to it; hand two: its 8, waiting its turn
      expect(shown(loop)[0]![0]).toBe(first)
      expect(shown(loop)[0]).toHaveLength(2)
      expect(shown(loop)[1]).toEqual([second])

      for (let i = 0; i < 10 && loop.canAct.value; i++) {
        loop.act('stand')
        await vi.runAllTimersAsync()
      }
      expect(loop.phase.value).toBe('complete')
      // the felt and the round record agree card for card
      const recorded = useBlackjackStore().history[0]!.spots[0]!.hands.map(h => h.cards)
      expect(shown(loop)).toEqual(recorded)
    })
  }

  it('does not show split aces\' results until the dealer has turned the hole card', async () => {
    const s = settings()
    const loop = useGameLoop()
    loop.startSession(s, 100_000, seedWhere(s.rules, pairOf(14)))
    loop.beginRound(1000, {})
    await vi.runAllTimersAsync()

    // one click: the engine deals both aces their card, plays the dealer and settles — all before
    // the presentation has shown anything
    loop.act('split')
    let sawHiddenHole = false
    for (let i = 0; i < 200 && !loop.queueIdle.value; i++) {
      if (loop.dealerRow.value[1]?.faceUp === false) {
        sawHiddenHole = true
        expect(loop.spotsView.value[0]!.hands.map(h => h.outcome)).toEqual([null, null])
      }
      await vi.advanceTimersByTimeAsync(100)
    }
    expect(sawHiddenHole).toBe(true)
    expect(loop.phase.value).toBe('complete')
    const hands = loop.spotsView.value[0]!.hands
    expect(hands.map(h => h.cards.length)).toEqual([2, 2])
    expect(hands.every(h => h.outcome !== null)).toBe(true)
  })
})

describe('the busted notice waits for the round to finish', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    __resetGameLoopForTests()
    __resetCountingForTests()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('stays down while a Buster wager is still live, then reflects the settled bankroll', async () => {
    const s = settings()
    s.rules.sideBets.buster = 'A'
    // a stiff the hero can hit until it breaks
    const seed = seedWhere(s.rules, (g) => {
      const t = handTotal(g.spots[0]!.hands[0]!.cards)
      return !t.soft && t.total >= 14 && t.total <= 16
    })
    const store = useBlackjackStore()
    const loop = useGameLoop()
    loop.startSession(s, 1500, seed)
    loop.beginRound(1000, { buster: 500 }) // $15 bankroll: $10 hand + $5 Buster
    await vi.runAllTimersAsync()

    let belowMinimumMidRound = false
    for (let hits = 0; hits < 8 && loop.canAct.value; hits++) {
      loop.act('hit')
      for (let i = 0; i < 300 && !loop.queueIdle.value; i++) {
        if (store.busted && loop.phase.value !== 'complete') {
          belowMinimumMidRound = true
          expect(loop.bustedOut.value).toBe(false)
        }
        await vi.advanceTimersByTimeAsync(100)
      }
    }
    expect(loop.phase.value).toBe('complete')
    // the scenario this guards actually happened: the hand broke with the Buster still riding
    expect(belowMinimumMidRound).toBe(true)
    // once everything has settled the notice is exactly the store's verdict
    expect(loop.bustedOut.value).toBe(store.busted)
  })
})
