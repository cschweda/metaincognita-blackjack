import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useGameLoop, __resetGameLoopForTests } from '../../app/composables/useGameLoop'
import { useBlackjackStore, STORAGE_KEY } from '../../app/stores/useBlackjackStore'
import type { SessionSettings } from '../../app/stores/useBlackjackStore'
import { __resetCountingForTests } from '../../app/composables/useCounting'
import { PRESETS, cloneRules } from '../../app/utils/engine/rules'
import { BlackjackGame } from '../../app/utils/engine/round'
import { handTotal, isPair } from '../../app/utils/engine/hand'
import { mulberry32 } from '../../app/utils/engine/rng'

// A reload while the table is still presenting. The engine runs ahead of the felt, and the
// session was only saved once the felt caught up — so a reload in between went back to the last
// save with the player's input lost:
//   - during the opening deal: the same shoe, cards already seen, and the bet open to change;
//   - after a play: the same decision asked again, and graded a second time in lifetime stats.
// The input is now saved with the table and replayed on reload. These compare a game reloaded
// at awkward moments with the same game left alone.

type Loop = ReturnType<typeof useGameLoop>
const HERO = 3

function settings(o: Partial<SessionSettings> = {}): SessionSettings {
  const rules = cloneRules(PRESETS.MA_205CMR!)
  return {
    rules, mode: 'casino', speed: 'normal', flair: false, botIds: ['bea', 'nancy'],
    advisor: 'feedback', count: 'shown', advancedDeviations: false, ...o
  } as SessionSettings
}

function fresh(): void {
  vi.clearAllTimers() // a real reload leaves no timers behind
  setActivePinia(createPinia())
  __resetGameLoopForTests()
  __resetCountingForTests()
}

/** The page goes away mid-flight and comes back: module state gone, storage survives. */
function reload(): Loop {
  fresh()
  const loop = useGameLoop()
  expect(loop.restoreSession()).toBe(true)
  return loop
}

/** A fixed policy, so two runs of one seed make the same plays. */
function heroPlay(loop: Loop): 'hit' | 'stand' | 'split' | 'double' {
  const turn = loop.heroTurn.value!
  const legal = loop.legalActions.value
  const { total, soft } = handTotal(turn.cards)
  if (isPair(turn.cards) && legal.includes('split') && [8, 14].includes(turn.cards[0]!.rank)) return 'split'
  if (legal.includes('double') && !soft && (total === 10 || total === 11)) return 'double'
  return total >= (soft ? 18 : 15) ? 'stand' : 'hit'
}

/**
 * Play `rounds` rounds. `interrupt()` is asked after every input whether to reload before the
 * presentation has run — it never fires in the control run.
 */
async function play(seed: number, rounds: number, interrupt: () => boolean, s = settings()): Promise<{
  loop: Loop
  reloads: number
}> {
  let loop = useGameLoop()
  let reloads = 0
  loop.startSession(s, 200_000, seed)
  const settle = async (): Promise<void> => {
    if (interrupt()) {
      // let a little of the presentation happen first, then pull the plug
      await vi.advanceTimersByTimeAsync(400)
      loop = reload()
      reloads++
    }
    await vi.runAllTimersAsync()
  }
  for (let r = 0; r < rounds; r++) {
    loop.beginRound(2500, r % 3 === 0 ? { twentyOnePlusThree: 500 } : {})
    await settle()
    if (loop.phase.value === 'insurance') {
      loop.heroInsurance(r % 2 === 0 ? null : 1000)
      await settle()
    }
    for (let i = 0; i < 30 && loop.canAct.value; i++) {
      loop.act(heroPlay(loop))
      await settle()
    }
    expect(loop.phase.value, `round ${r} finished`).toBe('complete')
  }
  return { loop, reloads }
}

/** Everything a reload must not change. */
function outcome() {
  const store = useBlackjackStore()
  return {
    bankroll: store.bankroll,
    session: { ...store.session },
    history: store.history.map(({ at: _at, ...rest }) => rest),
    count: store.countState,
    adherence: JSON.parse(JSON.stringify(store.training.adherence)) as unknown,
    mistakes: { ...store.training.mistakeBag },
    shoe: store.roundSnapshot?.shoe
  }
}

describe('a reload while the table is presenting', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    fresh()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('ends where the uninterrupted game ends: same cards, money, count and grades', async () => {
    await play(4242, 40, () => false)
    const control = outcome()

    localStorage.clear()
    fresh()
    const rng = mulberry32(9)
    const { reloads } = await play(4242, 40, () => rng() < 0.35)
    expect(reloads).toBeGreaterThan(25)
    expect(outcome()).toEqual(control)
  })

  it('does not hand the opening deal back: the bet stays down and the round goes on', async () => {
    const loop = useGameLoop()
    loop.startSession(settings({ botIds: [] }), 200_000, 7)
    loop.beginRound(1000, {})
    await vi.runAllTimersAsync()
    for (let i = 0; i < 20 && loop.canAct.value; i++) {
      loop.act('stand')
      await vi.runAllTimersAsync()
    }
    expect(loop.phase.value).toBe('complete')

    loop.beginRound(5000, {})
    await vi.advanceTimersByTimeAsync(400) // one card is out
    const after = reload()
    expect(after.phase.value).not.toBe('complete')
    const seat = after.spotsView.value.find(v => v.spotId === HERO)!
    expect(seat.hands[0]!.bet).toBe(5000)
    expect(seat.hands[0]!.cards.length).toBeGreaterThanOrEqual(2)
    // the last thing said is what happened to the page, not a line from the replayed deal
    expect(after.announcements.value.at(-1)?.text).toMatch(/^Table restored/)
    // and what was saved is the round in progress, not the one before it
    expect(useBlackjackStore().roundSnapshot?.phase).not.toBe('complete')
  })

  it('does not ask the same decision twice', async () => {
    const s = settings({ botIds: [] })
    // a hand the hero can hit without the round ending: hard 12 or less
    let seed = 1
    for (; seed < 5000; seed++) {
      const g = new BlackjackGame(s.rules, { seed })
      g.beginRound([{ spotId: HERO, mainBet: 1000 }])
      if (g.phase === 'playerTurns' && handTotal(g.spots[0]!.hands[0]!.cards).total <= 11) break
    }
    const loop = useGameLoop()
    loop.startSession(s, 200_000, seed)
    loop.beginRound(1000, {})
    await vi.runAllTimersAsync()
    loop.act('hit')
    const after = reload() // before the card is shown
    const store = useBlackjackStore()
    const graded = Object.values(store.training.adherence).reduce((n, b) => n + b.decisions, 0)
    expect(graded).toBe(1)
    expect(after.spotsView.value[0]!.hands[0]!.cards).toHaveLength(3)
    expect(store.roundTrail?.decisions ?? store.history.at(-1)?.heroDecisions).toHaveLength(1)
  })

  it('drops an input the restored table will not take, rather than wedging', async () => {
    const loop = useGameLoop()
    loop.startSession(settings({ botIds: [] }), 200_000, 7)
    loop.beginRound(1000, {})
    await vi.runAllTimersAsync()
    // a saved session whose pending input makes no sense for the saved table
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as Record<string, unknown>
    raw.pendingInput = { kind: 'begin', heroBet: 1000, sideStakes: {} }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(raw))
    const after = reload()
    expect(after.phase.value).toBe(loop.phase.value)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).pendingInput ?? null).toBeNull()
    // and garbage is ignored outright
    raw.pendingInput = { kind: 'act', action: 'explode' }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(raw))
    expect(reload().phase.value).toBe(loop.phase.value)
  })
})
