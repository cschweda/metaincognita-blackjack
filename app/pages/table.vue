<script setup lang="ts">
import type { Action } from '~/utils/engine/hand'
import { isBlackjack } from '~/utils/engine/hand'
import type { SideBetKind } from '~/utils/engine/round'
import { useCounting } from '~/composables/useCounting'
import { betForTc, bucketForTc } from '~/utils/betRamp'
import { adviseHand, adviseInsurance, summarizeRound } from '~/utils/advisor'
import type { RoundSummary } from '~/utils/advisor'
import { formatCents } from '~/utils/format'
import CountPanel from '~/components/panels/CountPanel.vue'

const store = useBlackjackStore()
const loop = useGameLoop()
const router = useRouter()

const {
  phase, dealerRow, spotsView, announcements, liveText, outcomeLive, queueIdle,
  canAct, legalActions, heroSpotId, inPlay, hasGame, trayFill,
  heroTurn, lastDecision
} = loop

const lastBet = ref<{ main: number, side: Partial<Record<SideBetKind, number>> } | null>(null)

const rules = computed(() => store.settings?.rules)
const heroView = computed(() => spotsView.value.find(s => s.occupant === 'hero') ?? null)
/** One lookup per render, not two finds per seat. */
const spotBySeat = computed(() => new Map(spotsView.value.map(s => [s.spotId, s])))

const counting = useCounting()

const advisorRec = computed(() => {
  const t = heroTurn.value
  if (!t || !rules.value || !store.settings || store.settings.advisor !== 'coach') return null
  return adviseHand(
    { cards: t.cards, fromSplit: t.fromSplit, handsFormed: t.handsFormed },
    t.dealerUp, rules.value, counting.tc.value, store.settings.advancedDeviations,
    legalActions.value
  )
})

const insuranceAdvice = computed(() => {
  if (!store.settings || store.settings.advisor !== 'coach' || phase.value !== 'insurance') return undefined
  return adviseInsurance(counting.tc.value, store.settings.advancedDeviations, store.settings.rules).reasoning
})

/** Settled-round recap — non-null only after settlement is fully presented; cleared by the next deal. */
const roundSummary = computed<RoundSummary | null>(() => {
  if (phase.value !== 'complete' || !queueIdle.value) return null
  const last = store.history[store.history.length - 1]
  return last ? summarizeRound(last) : null
})

/** True after a deal that carried side stakes — keeps the coach's caution visible through
 *  the NEXT betting phase (the moment the habit is correctable), not just mid-deal. */
const sideStakesPlaced = ref(false)
const countPanel = ref<InstanceType<typeof CountPanel> | null>(null)

onMounted(() => {
  if (!hasGame.value && !loop.restoreSession()) {
    router.replace('/')
  }
})
const heroHasBlackjack = computed(() => {
  const cards = heroView.value?.hands[0]?.cards
  return !!cards && cards.length === 2 && isBlackjack(cards, false)
})
const betweenRounds = computed(() => phase.value === 'betting' || (phase.value === 'complete' && queueIdle.value))

/** Opt-in ramp coaching (Bet Lab): one bet-size line between rounds. Every gate must hold —
 *  saved toggle, counting on, advanced deviations, not exam — or the table stays unchanged. */
const betHint = computed<string | null>(() => {
  if (!store.settings || !rules.value) return null
  const ramp = store.training.betRamp
  if (!ramp || !store.training.betHintsEnabled) return null
  if (store.settings.count === 'off' || !store.settings.advancedDeviations) return null
  if (store.settings.advisor === 'exam') return null
  if (!betweenRounds.value) return null
  // Cut card out → the next hand comes off a fresh shoe, so the live count is dead for sizing
  // (the Lab's bettingTc makes the same call). Sizing on it told the player to press a +5 bet
  // into a shoe that starts at zero.
  const fresh = loop.shuffleDue.value
  const tc = fresh ? 0 : counting.tc.value
  const tcText = `${tc >= 0 ? '+' : '−'}${Math.abs(tc).toFixed(1)}`
  // The exact count is printed only where the count is on display. In self-check mode it is
  // hidden so the player has to keep it; a fresh shoe's zero is public either way.
  const context = fresh
    ? ` — fresh shoe next, TC ${tcText}`
    : store.settings.count === 'shown' ? ` — TC ${tcText}` : ''
  if (ramp.wongOut && bucketForTc(tc) === 0) return `Ramp: sit out${context}`
  const cents = betForTc(ramp, tc, rules.value)
  const units = ramp.unitCents > 0 ? Math.round((cents / ramp.unitCents) * 10) / 10 : 0
  return `Ramp: bet ${units} unit${units === 1 ? '' : 's'} (${formatCents(cents)})${context}`
})
const latestAnnouncement = computed(() => announcements.value[announcements.value.length - 1]?.text ?? '')

function onDeal(main: number, side: Partial<Record<SideBetKind, number>>): void {
  lastBet.value = { main, side }
  sideStakesPlaced.value = Object.values(side).some(v => (v ?? 0) > 0)
  loop.beginRound(main, side)
}

function onAct(action: Action): void {
  if (!canAct.value) return // a click that raced the round's end — nothing to act on
  loop.act(action, heroTurn.value?.handIndex)
}

function onInsurance(decision: number | 'even-money' | null): void {
  if (typeof decision === 'number') sounds.insured()
  loop.heroInsurance(decision)
}

function backToSetup(): void {
  loop.endSession()
  router.push('/')
}

watch(canAct, (v) => {
  if (!v) return
  void nextTick(() => {
    if (document.activeElement instanceof HTMLInputElement) return
    const btn = document.querySelector<HTMLElement>('[data-testid^="act-"]:not([disabled])')
    btn?.focus()
  })
})
watch(phase, (p) => {
  if (p !== 'insurance') return
  void nextTick(() => {
    document.querySelector<HTMLElement>('[data-testid="decline-insurance"]')?.focus()
  })
})

// The action buttons unmount when the round settles, which drops focus on <body>. Hand it to
// Deal (or a chip, when no bet is armed) so the next round is one keypress away — but only when
// focus was actually lost, never out from under something the user chose.
function focusLost(): boolean {
  const active = document.activeElement
  return !active || active === document.body || !active.isConnected
}
function focusNextBet(retry: boolean): void {
  if (!betweenRounds.value || !focusLost()) return
  const deal = document.querySelector<HTMLElement>('[data-testid="deal"]:not([disabled])')
  if (deal) return deal.focus()
  // Deal is briefly disabled by its own double-click cooldown when a hand resolves within a
  // moment of the deal — look once more after it lifts before settling for a chip
  if (retry) return void setTimeout(() => focusNextBet(false), 400)
  document.querySelector<HTMLElement>('[data-testid^="chip-"]:not([disabled])')?.focus()
}
watch(betweenRounds, (v) => {
  if (v) void nextTick(() => focusNextBet(true))
})

// Keyboard map (spec §6): H/S/D/P/R act, B rebet, Space deal
const studyMode = ref(false)

const actionBar = ref<{ rebet: () => void, deal: () => void, mainBet: number, sideStakes: Partial<Record<SideBetKind, number>> } | null>(null)
const sounds = useTableSounds(() => {
  const bar = actionBar.value
  return bar ? Object.values(bar.sideStakes).reduce((sum, v) => sum + (v ?? 0), bar.mainBet) : 0
})
const KEYS: Record<string, Action> = { h: 'hit', s: 'stand', d: 'double', p: 'split', r: 'surrender' }
const NATIVE_SPACE = 'button, a[href], summary, [role="button"], [role="switch"], [role="checkbox"], [role="tab"], [role="slider"]'

/**
 * Space belongs to a control the user reached BY KEYBOARD: that is how a button, switch or tab is
 * activated. The page shortcut used to take it regardless and deal the armed bet — so tabbing to
 * Clear, a chip, Study, or the Keys toggle itself and pressing Space dealt a round instead.
 *
 * A control focused by a mouse click does not count, so the common "click chips, hit Space to
 * deal" flow is unchanged. The modality is tracked here rather than read from :focus-visible:
 * Chromium turns :focus-visible on for the focused element as soon as ANY key goes down, so by
 * the time a keydown handler asks, a mouse-focused chip already reports true (caught by the
 * keyboard e2e spec — the unit environment cannot see it).
 */
let focusMovedByKeyboard = false
function onPointerDown(): void {
  focusMovedByKeyboard = false
}
function spaceBelongsToControl(el: HTMLElement | null): boolean {
  return focusMovedByKeyboard && !!el?.closest?.(NATIVE_SPACE)
}

function onKey(e: KeyboardEvent): void {
  if (e.key === 'Tab') focusMovedByKeyboard = true
  if (!store.training.keyboardShortcuts) return // WCAG 2.1.4: single-key shortcuts are optional
  if (studyMode.value) return
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
  const el = e.target as HTMLElement | null
  const tag = el?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
  // a dialog owns the keyboard while it is open (the leave-table confirm, a select's listbox)
  if (el?.closest?.('[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"]')) return
  const key = e.key.toLowerCase()
  if (key === ' ' && spaceBelongsToControl(el)) return
  if (key === ' ' && betweenRounds.value) {
    e.preventDefault()
    actionBar.value?.deal()
  } else if (key === 'b' && betweenRounds.value) {
    actionBar.value?.rebet()
  } else if (key === 'c' && store.settings?.count === 'self-check') {
    countPanel.value?.focusCheck()
  } else if (KEYS[key] && canAct.value && legalActions.value.includes(KEYS[key]!)) {
    onAct(KEYS[key]!)
  }
}
onMounted(() => {
  window.addEventListener('keydown', onKey)
  window.addEventListener('pointerdown', onPointerDown, true)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('pointerdown', onPointerDown, true)
})
</script>

<template>
  <main
    v-if="rules"
    class="flex min-h-0 flex-1 flex-col"
  >
    <UAlert
      v-if="!store.storageAvailable"
      color="warning"
      variant="soft"
      class="m-2"
      title="Storage unavailable — this session won't survive a refresh"
    />
    <UAlert
      v-if="store.crossTabConflict"
      color="warning"
      variant="soft"
      class="m-2"
      title="This session was changed in another tab"
      description="Two tabs share one saved session and the last write wins — keep playing in one tab only."
    />

    <!-- felt -->
    <BotChips :spots="spotsView" />
    <div class="relative flex min-h-0 flex-1 flex-col p-2">
      <div class="relative min-h-0 flex-1">
        <BlackjackTable :rules="rules">
          <template #dealer>
            <DealerArea
              :cards="dealerRow"
              :tray-fill="trayFill"
              :penetration="rules.penetration"
              :announcement="latestAnnouncement"
              :live-text="liveText"
            />
          </template>
          <template #seat="{ spotId }">
            <div
              v-if="spotBySeat.get(spotId)"
              :class="spotId === heroSpotId ? '' : 'hidden md:block'"
            >
              <SpotSeat
                :spot="spotBySeat.get(spotId)!"
                :is-hero="spotId === heroSpotId"
                :is-active="phase === 'playerTurns' && spotId === heroSpotId && canAct"
              />
            </div>
            <!-- empty-seat markers only when companions are at the table: a heads-up
                 session reads as exactly you vs the dealer (first-time clarity) -->
            <div
              v-else-if="(store.settings?.botIds.length ?? 0) > 0"
              class="hidden h-10 w-10 rounded-full border border-dashed border-[var(--accent-cream)]/15 md:block"
              aria-hidden="true"
            />
          </template>
        </BlackjackTable>
        <p
          class="sr-only"
          role="status"
          data-testid="outcome-live"
        >
          {{ outcomeLive }}
        </p>
        <RoundOutcome :summary="roundSummary" />
        <StudyHotspots
          v-if="studyMode && rules"
          :rules="rules"
        />
      </div>

      <!-- The coach and the count. Beside the felt from md up; on a phone they sit UNDER it, in
           a fixed-height row — floated over the felt there they covered the dealer's hole card
           and half the upcard, and a row that grew with its text would resize the felt mid-hand. -->
      <div
        class="z-10 mt-2 grid h-36 shrink-0 gap-2 md:pointer-events-none md:absolute md:right-2 md:top-2 md:mt-0 md:flex md:h-auto md:w-64 md:flex-col"
        :class="store.settings!.count === 'off' ? 'grid-cols-1' : 'grid-cols-2'"
        data-testid="table-panels"
      >
        <div class="min-h-0 overflow-y-auto md:pointer-events-auto md:overflow-visible">
          <AdvisorPanel
            :intensity="store.settings!.advisor"
            :recommendation="advisorRec"
            :last-decision="lastDecision"
            :show-side-bet-caution="store.settings!.advisor === 'coach' && betweenRounds && sideStakesPlaced"
            :round-summary="roundSummary"
            :bankroll-cents="store.bankroll"
            :bet-hint="betHint"
          />
        </div>
        <div
          v-if="store.settings!.count !== 'off'"
          class="min-h-0 overflow-y-auto md:pointer-events-auto md:overflow-visible"
        >
          <CountPanel ref="countPanel" />
        </div>
      </div>
    </div>

    <!-- controls -->
    <div class="shrink-0 px-2 pb-2">
      <div class="mb-1 flex items-center justify-between px-1 text-xs text-neutral-400">
        <span v-if="inPlay > 0">In play: <span class="font-mono text-[var(--accent-cream)]">{{ formatCents(inPlay) }}</span></span>
        <span v-else>Place your bet — table ${{ (rules.minBet / 100).toLocaleString() }}–${{ (rules.maxBet / 100).toLocaleString() }}</span>
        <div class="flex items-center gap-2">
          <UButton
            size="xs"
            :variant="store.training.keyboardShortcuts ? 'solid' : 'outline'"
            color="neutral"
            icon="i-lucide-keyboard"
            :aria-pressed="store.training.keyboardShortcuts"
            aria-label="Keyboard shortcuts (H/S/D/P/R, B, C, Space)"
            title="Single-key table shortcuts — turn off if they conflict with assistive input"
            data-testid="shortcuts-toggle"
            @click="store.setKeyboardShortcuts(!store.training.keyboardShortcuts)"
          >
            Keys
          </UButton>
          <UButton
            size="xs"
            :variant="store.training.exposeMuckedHole ? 'solid' : 'outline'"
            color="neutral"
            icon="i-lucide-eye"
            :aria-pressed="store.training.exposeMuckedHole"
            aria-label="Expose the mucked hole card at cleanup"
            title="Real tables muck an unseen hole face-down — turn on to see and count it as a study aid"
            data-testid="hole-toggle"
            @click="loop.setExposeMuckedHole(!store.training.exposeMuckedHole)"
          >
            Hole
          </UButton>
          <UButton
            size="xs"
            :variant="studyMode ? 'solid' : 'outline'"
            color="neutral"
            icon="i-lucide-graduation-cap"
            :aria-pressed="studyMode"
            data-testid="study-toggle"
            @click="studyMode = !studyMode"
          >
            Study
          </UButton>
          <span>Session: {{ store.session.roundsPlayed }} {{ store.session.roundsPlayed === 1 ? 'round' : 'rounds' }}<template v-if="store.session.boughtIn > 0"> · bought in {{ formatCents(store.session.boughtIn) }}</template></span>
        </div>
      </div>
      <ActionBar
        ref="actionBar"
        :phase="betweenRounds ? 'betting' : phase === 'insurance' ? 'insurance' : 'playerTurns'"
        :rules="rules"
        :legal-actions="studyMode ? [] : legalActions"
        :bankroll="store.bankroll"
        :can-deal="betweenRounds && queueIdle && !studyMode"
        :hero-has-blackjack="heroHasBlackjack"
        :last-bet="lastBet"
        :hero-bet="heroView?.hands[0]?.bet ?? null"
        :in-play="inPlay"
        :insurance-enabled="queueIdle"
        :evs="advisorRec?.evs"
        :insurance-advice="insuranceAdvice"
        @deal="onDeal"
        @act="onAct"
        @insurance="onInsurance"
      />
    </div>

    <!-- out of chips: say so, and offer the way back in. This used to offer only "Back to setup",
         which ends the session — history, count and shoe gone — to get more chips. -->
    <UModal
      :open="loop.bustedOut.value"
      :dismissible="false"
      :close="false"
      title="Bankroll exhausted"
    >
      <template #body>
        <div
          class="space-y-2 text-sm text-neutral-300"
          data-testid="busted-notice"
        >
          <p>
            You have {{ formatCents(store.bankroll) }} left after {{ store.session.roundsPlayed }}
            {{ store.session.roundsPlayed === 1 ? 'round' : 'rounds' }} — less than this table's {{ formatCents(rules.minBet) }} minimum, so you cannot
            place a bet.
          </p>
          <p class="text-neutral-400">
            Buy in again to keep playing this table with the same shoe and history, or go back to
            setup to start over. A buy-in is tracked separately and never counted as winnings.
          </p>
        </div>
      </template>
      <template #footer>
        <div class="flex flex-wrap items-center gap-2">
          <UButton
            v-for="amount in store.BUY_IN_AMOUNTS"
            :key="amount"
            color="primary"
            :data-testid="`buy-in-${amount}`"
            @click="loop.buyIn(amount)"
          >
            Buy in {{ formatCents(amount) }}
          </UButton>
          <UButton
            color="neutral"
            variant="ghost"
            label="Back to setup"
            data-testid="busted-setup"
            @click="backToSetup"
          />
        </div>
      </template>
    </UModal>
  </main>
</template>
