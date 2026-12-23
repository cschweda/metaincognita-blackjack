import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { defineComponent, h, nextTick, ref } from 'vue'
import TablePage from '../../app/pages/table.vue'
import { useTableSounds } from '../../app/composables/useTableSounds'
import { useGameLoop, __resetGameLoopForTests } from '../../app/composables/useGameLoop'
import { useBlackjackStore } from '../../app/stores/useBlackjackStore'
import type { SessionSettings } from '../../app/stores/useBlackjackStore'
import { PRESETS, cloneRules } from '../../app/utils/engine/rules'
import { summarizeRound } from '../../app/utils/advisor'
import { play } from '../../app/utils/casinoAudio'

vi.mock('../../app/utils/casinoAudio', async original => ({
  ...await original<typeof import('../../app/utils/casinoAudio')>(),
  play: vi.fn()
}))

const heard = () => vi.mocked(play).mock.calls.map(c => c[0])
const RESULTS = ['win', 'bigWin', 'push', 'lose']
const results = () => heard().filter(c => RESULTS.includes(c))

function settings(overrides: Partial<SessionSettings> = {}): SessionSettings {
  const rules = cloneRules(PRESETS.VEGAS_STRIP_6D!)
  rules.sideBets = { twentyOnePlusThree: 'off', luckyLadies: 'off', matchTheDealer: false, buster: 'off' }
  return { rules, mode: 'quick', speed: 'normal', flair: false, botIds: [], advisor: 'exam', count: 'off', advancedDeviations: false, ...overrides }
}

const chipsDown = ref(0)
const Ears = defineComponent({
  setup() {
    useTableSounds(() => chipsDown.value)
    return () => h('i')
  }
})

/** Stand on everything until the round is over. */
async function finish(settle: () => Promise<unknown>): Promise<void> {
  const loop = useGameLoop()
  await settle()
  if (loop.phase.value === 'insurance') loop.heroInsurance(null)
  await settle()
  while (loop.phase.value === 'playerTurns') {
    loop.act('stand')
    await settle()
  }
}
const lastSummary = () => summarizeRound(useBlackjackStore().history.at(-1)!)!

describe('table sounds', () => {
  beforeEach(() => {
    localStorage.clear()
    __resetGameLoopForTests()
    chipsDown.value = 0
    vi.mocked(play).mockClear()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('casino pace: chips, one slide per card, the hole card turned, and the result last', async () => {
    const loop = useGameLoop()
    loop.startSession(settings({ mode: 'casino', botIds: ['bea', 'nancy'] }), 100_000, 7)
    const w = await mountSuspended(Ears)
    onTestFinished(() => w.unmount())
    vi.useFakeTimers()
    loop.beginRound(1000, {})
    await nextTick()
    expect(heard()).toEqual(['card', 'chips']) // the bet and the first card land together
    await finish(async () => {
      while (!loop.queueIdle.value) {
        // the engine is done long before the felt: nothing may give the result away early
        expect(results()).toEqual([])
        await vi.advanceTimersToNextTimerAsync()
      }
      await nextTick()
    })
    const cards = loop.dealerRow.value.length
      + loop.spotsView.value.reduce((n, s) => n + s.hands.reduce((c, hand) => c + hand.cards.length, 0), 0)
    expect(heard().filter(c => c === 'card')).toHaveLength(cards)
    expect(heard().filter(c => c === 'flip')).toHaveLength(1)
    expect(results()).toHaveLength(1) // the visitor's, not the companions'
    expect(heard().lastIndexOf('card')).toBeLessThan(heard().indexOf(results()[0]!))
  })

  it('names the round by the visitor\'s net money, in quick play with one sound at a time', async () => {
    const loop = useGameLoop()
    loop.startSession(settings(), 10_000_000, 3)
    const w = await mountSuspended(Ears)
    onTestFinished(() => w.unmount())
    const seen = new Set<string>()
    for (let i = 0; i < 80; i++) {
      vi.mocked(play).mockClear()
      loop.beginRound(1000, {})
      await finish(nextTick)
      const { netCents, outcome } = lastSummary()
      const expected = netCents < 0 ? 'lose' : netCents === 0 ? 'push' : outcome === 'blackjack' ? 'bigWin' : 'win'
      expect(results()).toEqual([expected])
      // deal, then the visitor's one move at most
      expect(heard().length).toBeLessThanOrEqual(3)
      seen.add(expected)
    }
    expect([...seen].sort()).toEqual(['bigWin', 'lose', 'push', 'win'])
  })

  it('a hand won with a side bet lost is not a win', async () => {
    const loop = useGameLoop()
    const s = settings()
    s.rules.sideBets.luckyLadies = PRESETS.MA_205CMR!.sideBets.luckyLadies
    loop.startSession(s, 10_000_000, 5)
    const w = await mountSuspended(Ears)
    onTestFinished(() => w.unmount())
    let found = false
    for (let i = 0; i < 80 && !found; i++) {
      vi.mocked(play).mockClear()
      loop.beginRound(1000, { luckyLadies: 1000 })
      await finish(nextTick)
      const hero = useBlackjackStore().history.at(-1)!.spots.find(x => x.occupant === 'hero')!
      if (hero.hands[0]!.outcome !== 'win' || lastSummary().netCents > 0) continue
      found = true
      expect(results()).toEqual(['push'])
    }
    expect(found).toBe(true)
  })

  it('shuffles when the table says so', async () => {
    const loop = useGameLoop()
    loop.startSession(settings({ rules: { ...settings().rules, penetration: 0.5, decks: 1 } }), 10_000_000, 9)
    const w = await mountSuspended(Ears)
    onTestFinished(() => w.unmount())
    // a natural on the shuffled deal outranks the shuffle, so allow a few shoes
    for (let i = 0; i < 40 && !heard().includes('shuffle'); i++) {
      loop.beginRound(1000, {})
      await finish(nextTick)
    }
    expect(heard()).toContain('shuffle')
  })

  it('rings once for a play the coach corrects, and stays quiet in exam mode', async () => {
    for (const [advisor, rings] of [['feedback', true], ['exam', false]] as const) {
      __resetGameLoopForTests()
      vi.mocked(play).mockClear()
      const loop = useGameLoop()
      loop.startSession(settings({ mode: 'casino', advisor }), 100_000, 7)
      const w = await mountSuspended(Ears)
      onTestFinished(() => w.unmount())
      vi.useFakeTimers()
      let wrong = false
      for (let i = 0; i < 20 && !wrong; i++) {
        loop.beginRound(1000, {})
        await finish(async () => {
          await vi.runAllTimersAsync()
          await nextTick()
        })
        wrong = useBlackjackStore().history.at(-1)!.heroDecisions!.some(d => !d.correct)
      }
      expect(wrong).toBe(true)
      expect(heard().filter(c => c === 'alert')).toHaveLength(rings ? 1 : 0)
      w.unmount()
      vi.useRealTimers()
    }
  })

  it('a chip for each bet and buy-in, nothing for taking one back, nothing after leaving', async () => {
    const loop = useGameLoop()
    loop.startSession(settings(), 100_000, 7)
    const page = await mountSuspended(TablePage)
    onTestFinished(() => page.unmount())
    await page.find('[data-testid="chip-500"]').trigger('click')
    await page.find('[data-testid="chip-500"]').trigger('click')
    expect(heard()).toEqual(['chip', 'chip'])
    await page.findAll('button').find(b => b.text() === 'Clear')!.trigger('click')
    expect(heard()).toHaveLength(2)
    loop.buyIn(20_000)
    await nextTick()
    expect(heard()).toEqual(['chip', 'chip', 'chips'])
    page.unmount()
    loop.beginRound(1000, {})
    await nextTick()
    expect(heard()).toHaveLength(3)
  })

  it('coming back to a table already dealt is not a new deal', async () => {
    const loop = useGameLoop()
    loop.startSession(settings(), 100_000, 7)
    loop.beginRound(1000, {})
    __resetGameLoopForTests() // a reload: the page puts the saved table back itself
    const page = await mountSuspended(TablePage)
    onTestFinished(() => page.unmount())
    await nextTick()
    expect(loop.dealerRow.value.length).toBeGreaterThan(0)
    expect(heard()).toEqual([])
  })
})
