import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import DealerArea from '../../app/components/table/DealerArea.vue'
import SpotSeat from '../../app/components/table/SpotSeat.vue'
import type { SpotView } from '../../app/composables/useGameLoop'

describe('DealerArea', () => {
  it('renders cards with the hole face-down and a live region', async () => {
    const w = await mountSuspended(DealerArea, {
      props: {
        cards: [
          { card: { rank: 9, suit: 'hearts' }, faceUp: true },
          { card: { rank: 13, suit: 'spades' }, faceUp: false }
        ],
        trayFill: 0.25,
        penetration: 0.75,
        announcement: 'Dealer shows 9',
        liveText: 'Dealer shows 9'
      }
    })
    expect(w.findAll('.card-perspective')).toHaveLength(2)
    expect(w.findAll('.is-flipped')).toHaveLength(1) // only the upcard
    expect(w.find('[role="status"]').text()).toBe('Dealer shows 9')
  })
})

describe('DealerArea — the dealer total', () => {
  const mount = (cards: Array<{ card: { rank: number, suit: 'hearts' | 'spades' | 'clubs' | 'diamonds' }, faceUp: boolean }>) =>
    mountSuspended(DealerArea, { props: { cards, trayFill: 0, penetration: 0.75, announcement: '', liveText: '' } })
  const total = async (...args: Parameters<typeof mount>) => (await mount(...args)).find('[data-testid="dealer-total"]')

  // On a phone the felt is short: full-size dealer cards pushed this line under the player's hand.
  it('deals the dealer the small card on a phone and the full one from md up', async () => {
    const w = await mount([{ card: { rank: 13, suit: 'hearts' }, faceUp: true }])
    const html = w.html()
    expect(html).toContain('w-16')
    expect(html).toContain('md:w-20')
  })

  it('names only the upcard while the hole is down — never the hidden total', async () => {
    const t = await total([
      { card: { rank: 13, suit: 'hearts' }, faceUp: true },
      { card: { rank: 9, suit: 'spades' }, faceUp: false }
    ])
    expect(t.text()).toBe('Shows 10')
    expect(t.text()).not.toContain('19')
  })

  it('shows an ace up as an ace', async () => {
    const t = await total([
      { card: { rank: 14, suit: 'hearts' }, faceUp: true },
      { card: { rank: 9, suit: 'spades' }, faceUp: false }
    ])
    expect(t.text()).toBe('Shows A')
  })

  it('shows the running total once the hole is turned, soft and bust included', async () => {
    expect((await total([
      { card: { rank: 14, suit: 'hearts' }, faceUp: true },
      { card: { rank: 6, suit: 'spades' }, faceUp: true }
    ])).text()).toBe('Dealer soft 17')
    expect((await total([
      { card: { rank: 6, suit: 'hearts' }, faceUp: true },
      { card: { rank: 11, suit: 'spades' }, faceUp: true },
      { card: { rank: 3, suit: 'spades' }, faceUp: true }
    ])).text()).toBe('Dealer 19')
    expect((await total([
      { card: { rank: 6, suit: 'hearts' }, faceUp: true },
      { card: { rank: 11, suit: 'spades' }, faceUp: true },
      { card: { rank: 8, suit: 'spades' }, faceUp: true }
    ])).text()).toBe('Dealer 24 — bust')
    expect((await total([
      { card: { rank: 14, suit: 'hearts' }, faceUp: true },
      { card: { rank: 11, suit: 'spades' }, faceUp: true }
    ])).text()).toBe('Dealer blackjack')
  })

  it('shows nothing before a card is out', async () => {
    expect((await total([])).exists()).toBe(false)
  })
})

describe('SpotSeat — side bets', () => {
  const base: SpotView = {
    spotId: 3, occupant: 'hero', activeHandIndex: 0, quip: null,
    sideStakes: { twentyOnePlusThree: 500, buster: 500 },
    sideResults: [],
    hands: [{
      cards: [{ rank: 12, suit: 'clubs' }, { rank: 8, suit: 'spades' }],
      bet: 2500, doubled: false, fromSplit: false, outcome: null, net: 0
    }]
  }

  it('shows each side stake while it is still riding', async () => {
    const w = await mountSuspended(SpotSeat, { props: { spot: base, isHero: true, isActive: true } })
    const bets = w.findAll('[data-testid="side-bet"]')
    expect(bets.map(b => b.text().replace(/\s+/g, ' '))).toEqual([
      '21+3 $5— 21+3: $5 riding', 'Buster $5— Buster: $5 riding' // visible text, then the sr-only detail
    ])
  })

  it('shows what each side bet did once it settles — it used to appear only in History', async () => {
    const spot: SpotView = {
      ...base,
      sideResults: [
        { name: '21+3', label: 'none', net: -500 },
        { name: 'Buster', label: 'bust-4-cards', net: 1000 }
      ]
    }
    const w = await mountSuspended(SpotSeat, { props: { spot, isHero: true, isActive: false } })
    const bets = w.findAll('[data-testid="side-bet"]')
    expect(bets[0]!.text().replace(/\s+/g, ' ')).toBe('21+3 −$5— 21+3: no win')
    expect(bets[1]!.text().replace(/\s+/g, ' ')).toBe('Buster +$10— Buster: 4-card bust')
    expect(bets[1]!.attributes('title')).toContain('4-card bust')
  })

  it('draws nothing when no side bet was placed', async () => {
    const w = await mountSuspended(SpotSeat, {
      props: { spot: { ...base, sideStakes: {} }, isHero: true, isActive: true }
    })
    expect(w.find('[data-testid="side-bet"]').exists()).toBe(false)
  })
})

describe('SpotSeat', () => {
  const spot: SpotView = {
    spotId: 3,
    occupant: 'hero',
    activeHandIndex: 0,
    sideResults: [],
    quip: null,
    hands: [{
      cards: [{ rank: 14, suit: 'spades' }, { rank: 6, suit: 'clubs' }],
      bet: 1000, doubled: false, fromSplit: false, outcome: null, net: 0
    }]
  }

  it('shows the soft total and the hero label', async () => {
    const w = await mountSuspended(SpotSeat, { props: { spot, isHero: true, isActive: true } })
    expect(w.text()).toContain('soft 17')
    expect(w.text()).toContain('You')
  })

  it('shows persona name, quip, and outcome badge for a settled bot hand', async () => {
    const botSpot: SpotView = {
      ...spot,
      occupant: 'nancy',
      quip: 'See? Patience.',
      hands: [{ ...spot.hands[0]!, outcome: 'win', net: 1000 }]
    }
    const w = await mountSuspended(SpotSeat, { props: { spot: botSpot, isHero: false, isActive: false } })
    expect(w.text()).toContain('Never-Bust Nancy')
    expect(w.text()).toContain('See? Patience.')
    expect(w.text()).toContain('WIN')
  })
})
