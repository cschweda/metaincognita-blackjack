import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { nextTick } from 'vue'
import PairCancel from '../../app/components/drills/PairCancel.vue'
import DeckCountdown from '../../app/components/drills/DeckCountdown.vue'
import { buildDeck, shuffle } from '../../app/utils/engine/cards'
import { hiLoValue } from '../../app/utils/engine/counting'
import { mulberry32 } from '../../app/utils/engine/rng'
import { play } from '../../app/utils/casinoAudio'

vi.mock('../../app/utils/casinoAudio', async original => ({
  ...await original<typeof import('../../app/utils/casinoAudio')>(),
  play: vi.fn()
}))
const heard = () => vi.mocked(play).mock.calls.map(c => c[0])

describe('drill sounds', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.mocked(play).mockClear()
  })

  it('a right answer, new cards, then a wrong answer', async () => {
    const deck = shuffle(buildDeck(), mulberry32(21))
    const net = (i: number) => hiLoValue(deck[i]!) + hiLoValue(deck[i + 1]!)
    const w = await mountSuspended(PairCancel, { props: { rng: mulberry32(21) } })
    expect(heard()).toEqual([]) // opening the page makes no noise
    await w.find(`[data-testid="pair-btn-${net(0)}"]`).trigger('click')
    expect(heard()).toEqual(['win'])
    await w.find('[data-testid="pair-next"]').trigger('click')
    await w.find(`[data-testid="pair-btn-${net(2) === 2 ? -2 : net(2) + 1}"]`).trigger('click')
    expect(heard()).toEqual(['win', 'card', 'lose'])
  })

  it('racing through the deck does not rattle', async () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000)
    const w = await mountSuspended(DeckCountdown, { props: { rng: mulberry32(4) } })
    await w.find('[data-testid="countdown-start"]').trigger('click')
    for (let i = 0; i < 5; i++) await w.find('[data-testid="countdown-advance"]').trigger('click')
    expect(heard()).toEqual(['card'])
    clock.mockReturnValue(1200)
    await w.find('[data-testid="countdown-advance"]').trigger('click')
    await nextTick()
    expect(heard()).toEqual(['card', 'card'])
    clock.mockRestore()
    w.unmount()
  })
})
