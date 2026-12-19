<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Action } from '~/utils/engine/hand'
import type { RuleSet } from '~/utils/engine/rules'
import type { SideBetKind } from '~/utils/engine/round'
import { matchTheDealerOffered } from '~/utils/engine/sideBets'
import { formatCents } from '~/utils/format'

const props = withDefaults(defineProps<{
  phase: 'betting' | 'insurance' | 'playerTurns' | 'complete'
  rules: RuleSet
  legalActions: Action[]
  bankroll: number
  canDeal: boolean
  heroHasBlackjack: boolean
  lastBet: { main: number, side: Partial<Record<SideBetKind, number>> } | null
  /** The live hand's main bet from the engine — survives refresh, unlike lastBet. */
  heroBet?: number | null
  /** Cents committed but not yet settled — caps what insurance may still spend. */
  inPlay?: number
  /** False while the table is presenting — freezes the insurance buttons. */
  insuranceEnabled?: boolean
  /** Per-action EVs — coach mode only; renders a tooltip + sr-only hint per button. */
  evs?: Partial<Record<Action, number>>
  insuranceAdvice?: string
}>(), { heroBet: null, inPlay: 0, insuranceEnabled: true, evs: undefined, insuranceAdvice: undefined })

const emit = defineEmits<{
  deal: [main: number, side: Partial<Record<SideBetKind, number>>]
  act: [action: Action]
  insurance: [decision: number | 'even-money' | null]
}>()

const CHIP_VALUES = [100, 500, 2500, 10000, 50000] // cents
const mainBet = ref(0)
const sideStakes = ref<Partial<Record<SideBetKind, number>>>({})
const target = ref<'main' | SideBetKind>('main')

const enabledSideBets = computed<Array<{ kind: SideBetKind, label: string }>>(() => {
  const out: Array<{ kind: SideBetKind, label: string }> = []
  if (props.rules.sideBets.twentyOnePlusThree !== 'off') out.push({ kind: 'twentyOnePlusThree', label: '21+3' })
  if (props.rules.sideBets.luckyLadies !== 'off') out.push({ kind: 'luckyLadies', label: 'Lucky Ladies' })
  if (props.rules.sideBets.matchTheDealer && matchTheDealerOffered(props.rules.decks)) out.push({ kind: 'matchTheDealer', label: 'Match Dealer' })
  if (props.rules.sideBets.buster !== 'off') out.push({ kind: 'buster', label: 'Buster' })
  return out
})

const committed = computed(() =>
  mainBet.value + Object.values(sideStakes.value).reduce((s, v) => s + (v ?? 0), 0))

function addChip(value: number): void {
  if (committed.value + value > props.bankroll) return
  trimmedNotice.value = ''
  if (target.value === 'main') {
    if (mainBet.value + value > props.rules.maxBet) return
    mainBet.value += value
  } else {
    const cur = sideStakes.value[target.value] ?? 0
    if (cur + value > mainBet.value) return // side bets may not exceed the main bet (MA §17(g), §27(c))
    sideStakes.value = { ...sideStakes.value, [target.value]: cur + value }
  }
}

function clearBets(): void {
  trimmedNotice.value = ''
  mainBet.value = 0
  sideStakes.value = {}
  target.value = 'main'
}

/** Re-place the previous wager, clamped to what the bankroll still covers — a rebet
 *  must never arm a bet that silently disables Deal (the table goes dead with no error). */
function rebet(): void {
  if (!props.lastBet) return
  const main = Math.min(props.lastBet.main, props.bankroll)
  let total = main
  const side: Partial<Record<SideBetKind, number>> = {}
  for (const [kind, stake] of Object.entries(props.lastBet.side) as Array<[SideBetKind, number | undefined]>) {
    if (stake && stake <= main && total + stake <= props.bankroll) {
      side[kind] = stake
      total += stake
    }
  }
  mainBet.value = main
  sideStakes.value = side
}

/**
 * A bet can never stand above the bankroll. Chips refuse to go over it, but the bankroll also
 * moves underneath a bet that is already down — the last round's wager stays on the layout, and a
 * loss can leave it larger than what is left. That used to disable Deal and leave the player to
 * work out why; the bet is now cut to fit, and the bar says it did.
 */
const trimmedNotice = ref('')
watch([() => props.bankroll, committed], () => {
  if (committed.value <= props.bankroll) return
  const main = Math.min(mainBet.value, Math.max(0, props.bankroll))
  let total = main
  const side: Partial<Record<SideBetKind, number>> = {}
  for (const [kind, stake] of Object.entries(sideStakes.value) as Array<[SideBetKind, number | undefined]>) {
    if (stake && stake <= main && total + stake <= props.bankroll) {
      side[kind] = stake
      total += stake
    }
  }
  mainBet.value = main
  sideStakes.value = side
  // below the table minimum there is no bet left to describe — the line above says to buy in
  trimmedNotice.value = props.bankroll < props.rules.minBet
    ? ''
    : `Bet reduced to ${formatCents(total)} — you cannot bet more than your ${formatCents(props.bankroll)} bankroll`
}, { immediate: true, flush: 'sync' })
// a win or a buy-in makes the notice stale
watch(() => props.bankroll, (now, before) => {
  if (now > before) trimmedNotice.value = ''
})

const chipsBlockedByBankroll = computed(() =>
  CHIP_VALUES.some(v => v <= props.rules.maxBet && committed.value + v > props.bankroll))

/** Why Deal is not available, in the player's terms — or '' when it is, or when the table is
 *  simply mid-presentation and will free itself. */
const dealReason = computed(() => {
  if (!props.canDeal) return ''
  if (props.bankroll < props.rules.minBet) {
    return `Your ${formatCents(props.bankroll)} bankroll is below the ${formatCents(props.rules.minBet)} table minimum — buy in to keep playing`
  }
  if (mainBet.value === 0) return `Add chips to bet — the table minimum is ${formatCents(props.rules.minBet)}`
  if (mainBet.value < props.rules.minBet) return `Table minimum is ${formatCents(props.rules.minBet)} — add more chips to deal`
  return ''
})

/** A double-click's second click must not start a second round. */
const dealCooldown = ref(false)

const dealDisabled = computed(() =>
  !props.canDeal || dealCooldown.value || mainBet.value < props.rules.minBet || committed.value > props.bankroll)

function deal(): void {
  if (dealDisabled.value) return
  dealCooldown.value = true
  setTimeout(() => {
    dealCooldown.value = false
  }, 350)
  emit('deal', mainBet.value, { ...sideStakes.value })
}

const insuranceAmount = computed(() =>
  Math.floor((props.heroBet ?? props.lastBet?.main ?? props.rules.minBet) / 2))
const insuranceOn = computed(() => props.insuranceEnabled)
const insuranceUnaffordable = computed(() =>
  insuranceAmount.value > props.bankroll - (props.inPlay ?? 0))

const ACTION_META: Record<Action, { label: string, key: string }> = {
  hit: { label: 'Hit', key: 'H' },
  stand: { label: 'Stand', key: 'S' },
  double: { label: 'Double', key: 'D' },
  split: { label: 'Split', key: 'P' },
  surrender: { label: 'Surrender', key: 'R' }
}
const ACTION_ORDER: Action[] = ['hit', 'stand', 'double', 'split', 'surrender']

defineExpose({ mainBet, sideStakes, addChip, clearBets, rebet, deal })
</script>

<template>
  <div class="flex flex-col items-center gap-2 rounded-t-xl bg-neutral-950/85 p-3 backdrop-blur">
    <!-- BETTING -->
    <template v-if="phase === 'betting' || phase === 'complete'">
      <div class="flex items-center gap-2">
        <UButton
          v-for="value in CHIP_VALUES"
          :key="value"
          size="sm"
          variant="soft"
          color="neutral"
          :disabled="committed + value > bankroll"
          :data-testid="`chip-${value}`"
          :aria-label="`Add $${value / 100} chip`"
          @click="addChip(value)"
        >
          ${{ value / 100 }}
        </UButton>
        <span class="mx-2 h-5 w-px bg-neutral-700" />
        <UButton
          size="sm"
          variant="ghost"
          color="neutral"
          :disabled="committed === 0"
          @click="clearBets"
        >
          Clear
        </UButton>
        <UButton
          size="sm"
          variant="ghost"
          color="neutral"
          :disabled="!lastBet"
          data-testid="rebet"
          @click="rebet"
        >
          Rebet <kbd class="ml-1 text-[9px] opacity-60">B</kbd>
        </UButton>
      </div>
      <div class="flex flex-wrap items-center justify-center gap-2">
        <UButton
          size="xs"
          :variant="target === 'main' ? 'solid' : 'outline'"
          color="primary"
          data-testid="target-main"
          aria-label="Bet target: main bet"
          :aria-pressed="target === 'main'"
          @click="target = 'main'"
        >
          Main {{ mainBet > 0 ? `$${mainBet / 100}` : '' }}
        </UButton>
        <UButton
          v-for="sb in enabledSideBets"
          :key="sb.kind"
          size="xs"
          :variant="target === sb.kind ? 'solid' : 'outline'"
          color="neutral"
          :data-testid="`target-${sb.kind}`"
          :aria-label="`Bet target: ${sb.label}`"
          :aria-pressed="target === sb.kind"
          @click="target = sb.kind"
        >
          {{ sb.label }} {{ (sideStakes[sb.kind] ?? 0) > 0 ? `$${(sideStakes[sb.kind] ?? 0) / 100}` : '' }}
        </UButton>
        <UButton
          color="primary"
          size="lg"
          :disabled="dealDisabled"
          data-testid="deal"
          @click="deal"
        >
          Deal <kbd class="ml-1 text-[10px] opacity-70">Space</kbd>
        </UButton>
      </div>
      <!-- one line that always says why a bet or the Deal button is held back -->
      <p
        v-if="dealReason"
        class="text-center text-xs text-amber-400"
        data-testid="deal-reason"
      >
        {{ dealReason }}
      </p>
      <p
        v-if="trimmedNotice"
        class="text-center text-xs text-amber-400"
        role="status"
        data-testid="bankroll-hint"
      >
        {{ trimmedNotice }}
      </p>
      <p
        v-else-if="chipsBlockedByBankroll && bankroll >= rules.minBet"
        class="text-center text-xs text-neutral-400"
        data-testid="chip-limit"
      >
        Greyed-out chips would take the bet past your {{ formatCents(bankroll) }} bankroll
      </p>
    </template>

    <!-- INSURANCE -->
    <template v-else-if="phase === 'insurance'">
      <p class="text-sm text-[var(--accent-cream)]">
        Dealer shows an ace — insurance pays 2 to 1
      </p>
      <div class="flex gap-2">
        <UButton
          v-if="heroHasBlackjack && rules.evenMoneyOffered"
          color="primary"
          :disabled="!insuranceOn"
          data-testid="even-money"
          @click="emit('insurance', 'even-money')"
        >
          Even money
        </UButton>
        <UButton
          color="neutral"
          variant="soft"
          :disabled="!insuranceOn || insuranceUnaffordable"
          data-testid="take-insurance"
          @click="emit('insurance', insuranceAmount)"
        >
          Insure ${{ insuranceAmount / 100 }}
        </UButton>
        <UButton
          color="neutral"
          variant="outline"
          :disabled="!insuranceOn"
          data-testid="decline-insurance"
          @click="emit('insurance', null)"
        >
          No insurance
        </UButton>
      </div>
      <p
        v-if="insuranceAdvice"
        class="text-xs text-neutral-400"
        data-testid="insurance-advice"
      >
        {{ insuranceAdvice }}
      </p>
    </template>

    <!-- PLAYER TURNS -->
    <template v-else>
      <div class="flex flex-wrap items-center justify-center gap-2">
        <UButton
          v-for="action in ACTION_ORDER"
          :key="action"
          size="lg"
          :color="action === 'surrender' ? 'neutral' : 'primary'"
          :variant="action === 'hit' || action === 'stand' ? 'solid' : 'soft'"
          :disabled="!legalActions.includes(action)"
          :title="evs?.[action] !== undefined ? `EV ${(evs[action]! * 100).toFixed(1)}%` : undefined"
          :data-testid="`act-${action}`"
          @click="emit('act', action)"
        >
          {{ ACTION_META[action].label }}
          <kbd class="ml-1 text-[10px] opacity-60">{{ ACTION_META[action].key }}</kbd>
          <span
            v-if="evs?.[action] !== undefined"
            class="sr-only"
          >EV {{ (evs[action]! * 100).toFixed(1) }}%</span>
        </UButton>
      </div>
    </template>
  </div>
</template>
