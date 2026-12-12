import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { nextTick } from 'vue'
import StrategyFlash from '../../app/components/drills/StrategyFlash.vue'
import DeviationQuiz from '../../app/components/drills/DeviationQuiz.vue'
import TrueCountDrill from '../../app/components/drills/TrueCountDrill.vue'
import PairCancel from '../../app/components/drills/PairCancel.vue'
import CountDrill from '../../app/components/drills/CountDrill.vue'
import DeckCountdown from '../../app/components/drills/DeckCountdown.vue'
import { mulberry32 } from '../../app/utils/engine/rng'

// Keyboard and screen-reader paths through the drills. The verdict hands focus to Next/Again;
// pressing it unmounted the button and dropped focus on <body>, so every question began with a
// trip back through the page. The toggles looked selected but did not say so, and Deck Countdown
// showed its cards inside a button whose label replaced them.

const active = () => document.activeElement?.getAttribute('data-testid')

async function settle(): Promise<void> {
  await nextTick()
  await nextTick()
}

describe('focus returns to the question after Next / Again', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('Strategy Flash: the first answer', async () => {
    const w = await mountSuspended(StrategyFlash, { props: { rng: mulberry32(42) }, attachTo: document.body })
    onTestFinished(() => w.unmount())
    await w.find('button[data-testid^="flash-"]').trigger('click')
    await settle()
    expect(active()).toBe('flash-next')
    await w.find('[data-testid="flash-next"]').trigger('click')
    await settle()
    expect(active()).toMatch(/^flash-(hit|stand|double|split|surrender)$/)
  })

  it('Deviation Quiz: the first option', async () => {
    const w = await mountSuspended(DeviationQuiz, { props: { rng: mulberry32(5) }, attachTo: document.body })
    onTestFinished(() => w.unmount())
    await w.find('[data-testid="quiz-book"]').trigger('click')
    await settle()
    expect(active()).toBe('quiz-next')
    await w.find('[data-testid="quiz-next"]').trigger('click')
    await settle()
    expect(active()).toBe('quiz-deviate')
  })

  it('True Count: the answer field', async () => {
    const w = await mountSuspended(TrueCountDrill, { props: { rng: mulberry32(9) }, attachTo: document.body })
    onTestFinished(() => w.unmount())
    await w.find('[data-testid="tc-answer"]').setValue('1')
    await w.find('[data-testid="tc-submit"]').trigger('click')
    await settle()
    expect(active()).toBe('tc-next')
    await w.find('[data-testid="tc-next"]').trigger('click')
    await settle()
    expect(active()).toBe('tc-answer')
  })

  it('Pair Cancel: the first answer', async () => {
    const w = await mountSuspended(PairCancel, { props: { rng: mulberry32(2) }, attachTo: document.body })
    onTestFinished(() => w.unmount())
    await w.find('[data-testid="pair-btn-0"]').trigger('click')
    await settle()
    expect(active()).toBe('pair-next')
    await w.find('[data-testid="pair-next"]').trigger('click')
    await settle()
    expect(active()).toBe('pair-btn--2')
  })

  it('Count the Cards: the start button', async () => {
    vi.useFakeTimers()
    onTestFinished(() => {
      vi.useRealTimers()
    })
    const w = await mountSuspended(CountDrill, { props: { rng: mulberry32(3) }, attachTo: document.body })
    onTestFinished(() => w.unmount())
    await w.find('[data-testid="count-start"]').trigger('click')
    await vi.advanceTimersByTimeAsync(1100 * 21)
    await w.vm.$nextTick()
    await w.find('[data-testid="count-answer"]').setValue('0')
    await w.find('[data-testid="count-submit"]').trigger('click')
    await settle()
    expect(active()).toBe('count-again')
    await w.find('[data-testid="count-again"]').trigger('click')
    await settle()
    expect(active()).toBe('count-start')
  })

  it('does not pull focus when Next was not the focused control', async () => {
    const w = await mountSuspended(PairCancel, { props: { rng: mulberry32(2) }, attachTo: document.body })
    onTestFinished(() => w.unmount())
    await w.find('[data-testid="pair-btn-0"]').trigger('click')
    await settle()
    ;(document.activeElement as HTMLElement | null)?.blur()
    await w.find('[data-testid="pair-next"]').trigger('click')
    await settle()
    expect(active()).not.toBe('pair-btn--2')
  })
})

describe('toggles say which option is selected', () => {
  it('Count the Cards level and speed', async () => {
    const w = await mountSuspended(CountDrill, { props: { rng: mulberry32(3) } })
    expect(w.find('[data-testid="count-level-singles"]').attributes('aria-pressed')).toBe('true')
    expect(w.find('[data-testid="count-level-pairs"]').attributes('aria-pressed')).toBe('false')
    await w.find('[data-testid="count-level-pairs"]').trigger('click')
    expect(w.find('[data-testid="count-level-pairs"]').attributes('aria-pressed')).toBe('true')
    expect(w.find('[data-testid="count-level-singles"]').attributes('aria-pressed')).toBe('false')
    expect(w.find('[data-testid="count-speed-Slow"]').attributes('aria-pressed')).toBe('true')
    await w.find('[data-testid="count-speed-Fast"]').trigger('click')
    expect(w.find('[data-testid="count-speed-Fast"]').attributes('aria-pressed')).toBe('true')
    expect(w.find('[data-testid="count-speed-Slow"]').attributes('aria-pressed')).toBe('false')
  })

  it('Deck Countdown mode', async () => {
    const w = await mountSuspended(DeckCountdown, { props: { rng: mulberry32(3) } })
    expect(w.find('[data-testid="countdown-mode-singles"]').attributes('aria-pressed')).toBe('true')
    await w.find('[data-testid="countdown-mode-pairs"]').trigger('click')
    expect(w.find('[data-testid="countdown-mode-pairs"]').attributes('aria-pressed')).toBe('true')
    expect(w.find('[data-testid="countdown-mode-singles"]').attributes('aria-pressed')).toBe('false')
  })
})

describe('Deck Countdown reads its cards aloud', () => {
  it('names each revealed card in a polite live region', async () => {
    const w = await mountSuspended(DeckCountdown, { props: { rng: mulberry32(3) } })
    onTestFinished(() => w.unmount())
    await w.find('[data-testid="countdown-mode-pairs"]').trigger('click')
    await w.find('[data-testid="countdown-start"]').trigger('click')
    const live = w.find('[data-testid="countdown-cards-sr"]')
    expect(live.attributes('aria-live')).toBe('polite')
    const first = live.text()
    expect(first).toMatch(/^.+ of (hearts|diamonds|clubs|spades), .+ of (hearts|diamonds|clubs|spades)$/)
    await w.find('[data-testid="countdown-advance"]').trigger('click')
    expect(w.find('[data-testid="countdown-cards-sr"]').text()).not.toBe(first)
    // the card set aside stays unnamed: it is rendered face down
    expect(w.findAll('[role="img"]').map(n => n.attributes('aria-label'))).toContain('Face-down card')
  })
})
