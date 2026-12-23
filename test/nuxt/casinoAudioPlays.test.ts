import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Cue } from '../../app/utils/casinoAudio'

/** Just enough Web Audio to see what the kit asks of it; the test DOM has none. */
class Param {
  value = 0
  setValueAtTime = vi.fn()
  linearRampToValueAtTime = vi.fn()
  exponentialRampToValueAtTime = vi.fn()
  cancelScheduledValues = vi.fn()
  setTargetAtTime = vi.fn((v: number) => {
    this.value = v
  })
}
class Node {
  gain = new Param()
  frequency = new Param()
  Q = new Param()
  threshold = new Param()
  knee = new Param()
  ratio = new Param()
  attack = new Param()
  release = new Param()
  playbackRate = new Param()
  type = ''
  loop = false
  buffer: unknown = null
  connect = vi.fn((to: unknown) => to)
  start = vi.fn()
  stop = vi.fn()
}
let made: Node[] = []
let gains: Node[] = []
class Context {
  state = 'running'
  currentTime = 1
  sampleRate = 800
  destination = new Node()
  private node(): Node {
    const n = new Node()
    made.push(n)
    return n
  }

  createDynamicsCompressor = () => this.node()
  createGain = () => {
    const n = this.node()
    gains.push(n)
    return n
  }

  createOscillator = () => this.node()
  createBufferSource = () => this.node()
  createBiquadFilter = () => this.node()
  createBuffer = (_: number, length: number) => {
    const data = new Float32Array(length)
    return { getChannelData: () => data }
  }

  decodeAudioData = async () => ({ crowd: true })
  resume = vi.fn(async () => {
    this.state = 'running'
  })

  suspend = vi.fn(async () => {
    this.state = 'suspended'
  })
}
const started = () => made.filter(n => n.start.mock.calls.length > 0)
const CUES: Cue[] = ['button', 'chip', 'chips', 'card', 'flip', 'shuffle', 'dice', 'click', 'pin', 'launch', 'drop',
  'coins', 'win', 'bigWin', 'lose', 'push', 'alert', 'crash']

async function load() {
  vi.resetModules()
  const kit = await import('../../app/utils/casinoAudio')
  const undo = kit.initCasinoAudio()
  return { ...kit, undo }
}

describe('casino sound, with Web Audio', () => {
  const crowdFetch = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }))
  beforeEach(() => {
    localStorage.clear()
    made = []
    gains = []
    crowdFetch.mockClear()
    vi.stubGlobal('AudioContext', Context)
    vi.stubGlobal('AudioParam', Param)
    vi.stubGlobal('fetch', crowdFetch)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('is silent until the first click, then every cue sounds and ends', async () => {
    const a = await load()
    a.play('win')
    expect(made).toHaveLength(0)
    window.dispatchEvent(new Event('pointerdown'))
    for (const cue of CUES) {
      made = []
      a.play(cue, 5)
      expect(started().length, cue).toBeGreaterThan(0)
    }
    a.undo()
  })

  it('a loop runs until it is stopped, once', async () => {
    const a = await load()
    a.unlockAudio()
    for (const kind of ['ball', 'engine', 'reel'] as const) {
      made = []
      const loop = a.startLoop(kind)
      const sources = started()
      expect(sources.length, kind).toBeGreaterThan(1)
      loop.set(0.3)
      expect(sources.every(n => n.stop.mock.calls.length === 0)).toBe(true)
      loop.stop()
      loop.stop()
      loop.set(1)
      expect(sources.every(n => n.stop.mock.calls.length === 1)).toBe(true)
    }
    a.undo()
  })

  it('fetches the crowd once, only on the floor, and each switch mutes its own side', async () => {
    const a = await load()
    a.unlockAudio()
    const [game, floor] = gains
    expect(crowdFetch).not.toHaveBeenCalled()
    a.setOnFloor(true)
    await vi.waitFor(() => expect(started()).toHaveLength(1))
    expect(started()[0]!.loop).toBe(true)
    expect(floor!.gain.value).toBeGreaterThan(0)
    a.setOnFloor(false)
    expect(floor!.gain.value).toBe(0)
    a.setOnFloor(true)
    expect(crowdFetch).toHaveBeenCalledTimes(1)

    a.setSoundOn('floor', false)
    expect(floor!.gain.value).toBe(0)
    expect(game!.gain.value).toBeGreaterThan(0)
    a.setSoundOn('game', false)
    expect(game!.gain.value).toBe(0)
    made = []
    a.play('win')
    a.startLoop('ball').stop()
    expect(made).toHaveLength(0)
    a.undo()
  })

  it('goes quiet while the tab is hidden', async () => {
    const a = await load()
    a.unlockAudio()
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    made = []
    a.play('win')
    expect(made).toHaveLength(0)
    hidden.mockReturnValue(false)
    document.dispatchEvent(new Event('visibilitychange'))
    a.play('win')
    expect(made.length).toBeGreaterThan(0)
    hidden.mockRestore()
    a.undo()
  })
})
