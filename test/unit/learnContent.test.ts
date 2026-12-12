import { describe, expect, it } from 'vitest'
import type { EngineFacts } from '../../app/utils/learnContent'
import { countingSteps, myths, glossary } from '../../app/utils/learnContent'

/** Distinctive values so an assertion hit proves interpolation, not coincidence. */
const FACTS: EngineFacts = {
  payoutDeltaPct: '1.4',
  h17DeltaPct: '0.22',
  dasDeltaPct: '0.14',
  dealerBustPct: 28,
  sixteenVsTen: { standLoss: 54, hitLoss: 51 },
  insuranceIndex: '+2.4',
  houseEdge: 0.004
}

describe('myths', () => {
  it('ships the five myth cards, every field written', () => {
    const cards = myths(FACTS)
    expect(cards).toHaveLength(5)
    for (const card of cards) {
      expect(card.title.length).toBeGreaterThan(0)
      expect(card.claim.length).toBeGreaterThan(0)
      expect(card.truth.length).toBeGreaterThan(0)
    }
  })

  it('quantifies the never-bust myth from the engine, never transcribed numbers', () => {
    const neverBust = myths(FACTS).find(m => m.title.includes('Never bust'))!
    expect(neverBust.truth).toContain('54')
    expect(neverBust.truth).toContain('51')
  })

  it('quotes the insurance index for the active deck count', () => {
    const insurance = myths(FACTS).find(m => m.title.includes('Insurance'))!
    expect(insurance.truth).toContain('TC ≥ +2.4')
  })
})

describe('glossary', () => {
  it('every entry is a [term, definition] pair with content', () => {
    const entries = glossary(FACTS)
    expect(entries.length).toBeGreaterThanOrEqual(10)
    for (const [term, definition] of entries) {
      expect(term!.length).toBeGreaterThan(0)
      expect(definition!.length).toBeGreaterThan(0)
    }
  })

  it('interpolates the engine-computed rule deltas (guidelines §2.2: figures computed, never transcribed)', () => {
    const entries = glossary(FACTS)
    expect(entries.find(([term]) => term === 'DAS')![1]).toContain('0.14')
    expect(entries.find(([term]) => term!.startsWith('H17'))![1]).toContain('0.22')
  })
})

describe('countingSteps — what a true-count point is worth at THIS table', () => {
  it('puts break-even where the table\'s own edge puts it, not at a flat +1', () => {
    // 0.4% against → 0.8 of a count to get level; TC +3 → 1.5% − 0.4% = 1.1% ahead
    const text = countingSteps(FACTS)
    expect(text).toContain('about 0.4% behind')
    expect(text).toContain('near TC +0.8')
    expect(text).toContain('TC +3 → ≈1.1% player edge')
    expect(text).not.toContain('above +1')
  })

  it('says so when +3 is still not enough (a 6:5 game)', () => {
    const text = countingSteps({ ...FACTS, houseEdge: 0.0158 })
    expect(text).toContain('near TC +3.2')
    expect(text).toContain('TC +3 → still ≈0.1% behind')
  })

  it('reads an even game as even', () => {
    const text = countingSteps({ ...FACTS, houseEdge: 0 })
    expect(text).toContain('about even')
    expect(text).toContain('TC +3 → ≈1.5% player edge')
  })
})
