import { beforeEach, describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { createPinia, setActivePinia } from 'pinia'
import PresetPicker from '../../app/components/setup/PresetPicker.vue'
import RulesEditor from '../../app/components/setup/RulesEditor.vue'
import BotPicker from '../../app/components/setup/BotPicker.vue'
import { PRESETS, cloneRules } from '../../app/utils/engine/rules'
import IndexPage from '../../app/pages/index.vue'

beforeEach(() => setActivePinia(createPinia()))

describe('PresetPicker', () => {
  it('renders all five cited presets plus Custom, with model-estimate label', async () => {
    const w = await mountSuspended(PresetPicker, { props: { modelValue: 'VEGAS_STRIP_6D' } })
    for (const key of ['MA_205CMR', 'AC_BALLYS', 'WA_CARDROOM', 'VEGAS_STRIP_6D', 'SINGLE_DECK_65', 'CUSTOM']) {
      expect(w.find(`[data-testid="preset-${key}"]`).exists()).toBe(true)
    }
    expect(w.text()).toContain('model estimate')
    expect(w.text()).toMatch(/\d+\.\d{2}% edge/)
  })
})

describe('RulesEditor', () => {
  it('surfaces validation errors from the engine', async () => {
    const rules = cloneRules(PRESETS.CUSTOM!)
    rules.blackjackPayout = '6:5' // with evenMoneyOffered=true → MA §7(d) violation
    const w = await mountSuspended(RulesEditor, { props: { modelValue: rules } })
    expect(w.text()).toContain('evenMoneyOffered requires 3:2')
  })

  it('shows the no-peek caveat only when peek is off', async () => {
    const rules = cloneRules(PRESETS.CUSTOM!)
    rules.dealerPeek = false
    const w = await mountSuspended(RulesEditor, { props: { modelValue: rules } })
    expect(w.text()).toContain('NOT European no-hole-card')
  })
})

describe('RulesEditor — rules the edge model does not price', () => {
  it('says so when the five-card 21 bonus is on, instead of printing an unmoved edge as if it applied', async () => {
    const rules = cloneRules(PRESETS.CUSTOM!)
    const off = await mountSuspended(RulesEditor, { props: { modelValue: rules } })
    expect(off.find('[data-testid="five-card-caveat"]').exists()).toBe(false)
    const on = await mountSuspended(RulesEditor, { props: { modelValue: { ...rules, fiveCard21Pays2to1: true } } })
    expect(on.find('[data-testid="five-card-caveat"]').exists()).toBe(true)
  })
})

describe('BotPicker', () => {
  it('caps selection at max', async () => {
    const w = await mountSuspended(BotPicker, { props: { modelValue: [], max: 2 } })
    await w.find('[data-testid="bot-bea"]').trigger('click')
    await w.find('[data-testid="bot-nancy"]').trigger('click')
    await w.find('[data-testid="bot-mike"]').trigger('click') // over cap — ignored
    const emitted = w.emitted('update:modelValue')!
    expect(emitted[emitted.length - 1]![0]).toHaveLength(2)
  })
})

describe('setup page — training options', () => {
  it('renders advisor/count selects and the advanced switch', async () => {
    const w = await mountSuspended(IndexPage)
    expect(w.find('[data-testid="advisor-select"]').exists()).toBe(true)
    expect(w.find('[data-testid="count-select"]').exists()).toBe(true)
    expect(w.find('[data-testid="advanced-switch"]').exists()).toBe(true) // default self-check ≠ off
  })
})

describe('setup pickers — pressed state for assistive tech', () => {
  it('PresetPicker exposes the selected preset with aria-pressed', async () => {
    const w = await mountSuspended(PresetPicker, { props: { modelValue: 'VEGAS_STRIP_6D' } })
    const pressed = w.findAll('[aria-pressed="true"]')
    expect(pressed).toHaveLength(1)
    expect(pressed[0]!.text()).toContain('Vegas')
  })

  it('BotPicker exposes selection state and the at-max lockout', async () => {
    const w = await mountSuspended(BotPicker, { props: { modelValue: ['bea'], max: 1 } })
    const beaBtn = w.find('[data-testid="bot-bea"]')
    expect(beaBtn.attributes('aria-pressed')).toBe('true')
    const nancyBtn = w.find('[data-testid="bot-nancy"]')
    expect(nancyBtn.attributes('aria-pressed')).toBe('false')
    expect(nancyBtn.attributes('disabled')).toBeDefined() // at max — not silently ignored
  })
  // People reported not knowing how to begin: the button was the last thing on a page that
  // scrolled. It now comes before the choices in the document, with what it will start.
  it('puts the start button ahead of the table and training choices and says what it starts', async () => {
    const w = await mountSuspended(IndexPage)
    const html = w.html()
    expect(html.indexOf('data-testid="start"')).toBeGreaterThan(-1)
    expect(html.indexOf('data-testid="start"')).toBeLessThan(html.indexOf('Table rules'))
    expect(html.indexOf('data-testid="start"')).toBeLessThan(html.indexOf('data-testid="advisor-select"'))
    expect(w.find('[data-testid="start-summary"]').text().replace(/\s+/g, ' '))
      .toBe('Vegas Strip 6-deck · $500 bankroll · heads-up')
    expect(w.findAll('[data-testid="start"]')).toHaveLength(1)
  })
})
