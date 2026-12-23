import { onMounted, toRaw, watch } from 'vue'
import { summarizeRound } from '../utils/advisor'
import { play } from '../utils/casinoAudio'
import type { Cue } from '../utils/casinoAudio'
import { useBlackjackStore } from '../stores/useBlackjackStore'
import { useGameLoop } from './useGameLoop'

/**
 * Everything the table is heard to do, in one place. It listens to what is on the felt, never to
 * the engine: the engine has already played the round out while the cards are still being shown,
 * so a sound taken from it would give the result away.
 *
 * `chipsDown` is the wager on the betting bar, in cents, before the deal.
 */
export function useTableSounds(chipsDown: () => number): { insured: () => void } {
  const store = useBlackjackStore()
  const loop = useGameLoop()

  /** Quick play (and reduced motion) shows a whole turn at once: then one sound has to do. */
  function instant(): boolean {
    return store.settings?.mode === 'quick'
      || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  }

  function onTheFelt() {
    const spots = loop.spotsView.value
    const hero = spots.find(s => s.occupant === 'hero')
    return {
      round: toRaw(spots), // a new list is put down for every deal
      cards: loop.dealerRow.value.length + spots.reduce((n, s) => n + s.hands.reduce((c, h) => c + h.cards.length, 0), 0),
      holeUp: loop.dealerRow.value[1]?.faceUp === true,
      stake: hero ? hero.hands.reduce((sum, h) => sum + h.bet, 0) : 0,
      shuffles: loop.shuffles.value,
      decision: toRaw(loop.lastDecision.value),
      rounds: store.session.roundsPlayed,
      boughtIn: store.session.boughtIn
    }
  }
  type Felt = ReturnType<typeof onTheFelt>

  /** The visitor's round, by what it did to their money: hands, side bets and insurance together. */
  function resultCues(): Cue[] {
    const record = store.history[store.history.length - 1]
    const summary = record && summarizeRound(record)
    if (!summary) return []
    if (summary.netCents < 0) return ['lose']
    if (summary.netCents === 0) return ['push']
    return [summary.outcome === 'blackjack' ? 'bigWin' : 'win', 'chips']
  }

  /** What changed, most important first. */
  function heard(now: Felt, before: Felt): Array<[Cue, number]> {
    const was = now.round === before.round ? before : { ...before, cards: 0, holeUp: false, stake: 0 }
    const cues: Array<[Cue, number]> = []
    if (now.rounds > was.rounds) cues.push(...resultCues().map((c): [Cue, number] => [c, 5]))
    if (now.shuffles > was.shuffles) cues.push(['shuffle', 1])
    if (now.decision && now.decision !== was.decision && !now.decision.correct && store.settings?.advisor !== 'exam') cues.push(['alert', 1])
    if (now.holeUp && !was.holeUp) cues.push(['flip', 1])
    if (now.cards > was.cards) cues.push(['card', Math.min(4, now.cards - was.cards)])
    if (now.stake > was.stake || now.boughtIn > was.boughtIn) cues.push(['chips', 4])
    return cues
  }

  // started once the page has put a saved table back, so coming back to it is not "dealt" again
  onMounted(() => {
    watch(onTheFelt, (now, before) => {
      const cues = heard(now, before)
      for (const [cue, n] of instant() ? cues.slice(0, 1) : cues) play(cue, n)
    })
    watch(chipsDown, (now, before) => {
      if (now > before) play('chip')
    })
  })

  return {
    /** The insurance chip has no place on the felt to watch, so the page says when it goes down. */
    insured: () => {
      if (!instant()) play('chip')
    }
  }
}
