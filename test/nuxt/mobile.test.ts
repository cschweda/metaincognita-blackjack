import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import BotChips from '../../app/components/table/BotChips.vue'
import type { SpotView } from '../../app/composables/useGameLoop'

const SPOTS: SpotView[] = [
  {
    spotId: 2, occupant: 'bea', activeHandIndex: 0, sideResults: [], quip: 'The chart provides.',
    hands: [{ cards: [], bet: 1000, doubled: false, fromSplit: false, outcome: 'win', net: 1000 }]
  },
  {
    spotId: 3, occupant: 'hero', activeHandIndex: 0, sideResults: [], quip: null,
    hands: [{ cards: [], bet: 2500, doubled: false, fromSplit: false, outcome: null, net: 0 }]
  }
]

describe('BotChips', () => {
  it('lists bots (never the hero) with outcome and quip, hidden on md+', async () => {
    const w = await mountSuspended(BotChips, { props: { spots: SPOTS } })
    const strip = w.find('[data-testid="bot-chips"]')
    expect(strip.exists()).toBe(true)
    expect(strip.classes()).toContain('md:hidden')
    expect(strip.text()).toContain('By-the-Book Bea')
    expect(strip.text()).toContain('WIN')
    expect(strip.text()).not.toContain('You')
  })

  it('shows every card a companion holds — the count includes them, so the phone must too', async () => {
    // Below md the seats of companions are not drawn on the felt. Their cards still reach the
    // running count, so a strip of names alone asked a phone player to keep (and be quizzed on)
    // a count built mostly from cards that were never on screen.
    const spots: SpotView[] = [{
      spotId: 1, occupant: 'lou', activeHandIndex: 1, sideResults: [], quip: null,
      hands: [
        { cards: [{ rank: 8, suit: 'hearts' }, { rank: 13, suit: 'spades' }], bet: 1000, doubled: false, fromSplit: true, outcome: null, net: 0 },
        { cards: [{ rank: 8, suit: 'clubs' }, { rank: 3, suit: 'diamonds' }, { rank: 14, suit: 'spades' }], bet: 2000, doubled: true, fromSplit: true, outcome: null, net: 0 }
      ]
    }]
    const w = await mountSuspended(BotChips, { props: { spots } })
    const hands = w.findAll('[data-testid="bot-hand"]')
    expect(hands).toHaveLength(2)
    expect(hands[0]!.text()).toContain('8♥')
    expect(hands[0]!.text()).toContain('K♠')
    expect(hands[0]!.text()).toContain('18')
    expect(hands[1]!.text()).toContain('8♣')
    expect(hands[1]!.text()).toContain('3♦')
    expect(hands[1]!.text()).toContain('A♠')
    expect(hands[1]!.text()).toContain('12')
    // every card is named for a screen reader, not left as a glyph
    expect(hands[0]!.find('[aria-label]').attributes('aria-label')).toContain('8 of hearts')
    // each hand carries its own result; the strip wraps, so nothing is scrolled out of sight
    expect(w.find('[data-testid="bot-chips"]').classes()).toContain('flex-wrap')
  })

  it('renders nothing without bots', async () => {
    const w = await mountSuspended(BotChips, { props: { spots: [SPOTS[1]!] } })
    expect(w.find('[data-testid="bot-chips"]').exists()).toBe(false)
  })
})
