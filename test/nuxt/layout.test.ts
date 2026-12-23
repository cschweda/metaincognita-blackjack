import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import DefaultLayout from '../../app/layouts/default.vue'
import { isSoundOn, setOnFloor, setSoundOn } from '../../app/utils/casinoAudio'

vi.mock('../../app/utils/casinoAudio', async (original) => {
  const kit = await original<typeof import('../../app/utils/casinoAudio')>()
  return { ...kit, setOnFloor: vi.fn(kit.setOnFloor) }
})

describe('default layout', () => {
  it('renders the five training nav links', async () => {
    const w = await mountSuspended(DefaultLayout)
    for (const id of ['nav-history', 'nav-analysis', 'nav-learn', 'nav-drills', 'nav-bet-lab']) {
      expect(w.find(`[data-testid="${id}"]`).exists()).toBe(true)
    }
  })
})

describe('sound switches in the top bar', () => {
  beforeEach(() => {
    setSoundOn('game', true)
    setSoundOn('floor', true)
  })

  it('start on, and each turns off alone', async () => {
    const w = await mountSuspended(DefaultLayout)
    const game = w.get('nav [data-test="sound-game"]')
    const crowd = w.get('nav [data-test="sound-floor"]')
    const states = () => [game, crowd].map(b => b.attributes('aria-checked'))
    expect([game, crowd].map(b => b.attributes('role'))).toEqual(['switch', 'switch'])
    expect(states()).toEqual(['true', 'true'])
    await crowd.trigger('click')
    expect(states()).toEqual(['true', 'false'])
    expect([isSoundOn('game'), isSoundOn('floor')]).toEqual([true, false])
    await game.trigger('click')
    expect(states()).toEqual(['false', 'false'])
    w.unmount()
  })

  it.each([
    ['/', true], ['/table', true],
    ['/history', false], ['/analysis', false], ['/learn', false], ['/drills', false], ['/lab', false]
  ])('the crowd around you on %s: %s', async (route, here) => {
    const w = await mountSuspended(DefaultLayout, { route })
    expect(vi.mocked(setOnFloor).mock.lastCall).toEqual([here])
    w.unmount()
  })
})
