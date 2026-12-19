<script setup lang="ts">
import { computed } from 'vue'
import type { ShownCard } from '~/composables/useGameLoop'
import { RANK_DISPLAY, pointValue } from '~/utils/engine/cards'
import { handTotal, isBlackjack } from '~/utils/engine/hand'

const props = defineProps<{
  cards: ShownCard[]
  /** 0..1 — discardCount / (decks × 52) */
  trayFill: number
  /** 0..1 — penetration depth marker on the shoe */
  penetration: number
  announcement: string
  liveText: string
}>()

/**
 * What the dealer is holding, as far as the felt shows it. Every player hand carries its total;
 * the dealer's was readable only from the cards or, afterwards, from the coach's sentence. While
 * the hole card is down this names the upcard alone — never a total the player cannot see.
 */
const totalText = computed(() => {
  const shown = props.cards.filter(c => c.faceUp).map(c => c.card)
  if (shown.length === 0) return ''
  if (shown.length < props.cards.length || shown.length === 1) {
    const up = shown[0]!
    return `Shows ${up.rank === 14 ? 'A' : pointValue(up.rank) === 10 ? '10' : RANK_DISPLAY[up.rank]}`
  }
  if (isBlackjack(shown, false)) return 'Dealer blackjack'
  const t = handTotal(shown)
  if (t.total > 21) return `Dealer ${t.total} — bust`
  return `Dealer ${t.soft ? 'soft ' : ''}${t.total}`
})

const trayPct = computed(() => Math.round(Math.min(1, Math.max(0, props.trayFill)) * 100))
</script>

<template>
  <div class="flex items-start justify-center gap-6">
    <!-- Shoe with cut-card marker -->
    <div
      class="flex flex-col items-center gap-1"
      aria-hidden="true"
    >
      <div class="relative h-16 w-10 overflow-hidden rounded border border-[var(--rail-walnut)] bg-[var(--rail-walnut-dark)]">
        <div
          class="absolute inset-x-0 bottom-0 bg-neutral-300/80"
          style="height: 70%"
        />
        <div
          class="absolute inset-x-0 h-0.5 bg-[var(--card-red)]"
          :style="{ bottom: `${(1 - penetration) * 70}%` }"
          title="cut card"
        />
      </div>
      <span class="text-[9px] uppercase text-[var(--accent-cream)]/50">Shoe</span>
    </div>

    <!-- Dealer cards + announcement -->
    <!-- smaller cards and a tighter gap on a phone: with three rows of companions above the felt
         the full-size hand pushed this line underneath the player's own cards -->
    <div class="flex min-h-[5.5rem] flex-col items-center gap-1 md:min-h-28 md:gap-2">
      <div class="flex gap-1.5">
        <PlayingCard
          v-for="(c, i) in cards"
          :key="i"
          :card="c.card"
          :face-up="c.faceUp"
          size="dealer"
        />
      </div>
      <!-- on a dark plate: this line sits where the felt's lettering runs, and bare text on top
           of "DEALER STANDS ON ALL 17s" was unreadable in both directions -->
      <div class="flex min-h-6 flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-xs md:text-sm">
        <span
          v-if="totalText"
          class="whitespace-nowrap rounded bg-neutral-950/75 px-1.5 py-0.5 font-semibold text-[var(--accent-cream)]"
          data-testid="dealer-total"
        >{{ totalText }}</span>
        <p
          v-if="announcement"
          class="whitespace-nowrap rounded bg-neutral-950/75 px-1.5 py-0.5 text-[var(--accent-cream)]/90"
          data-testid="dealer-announcement"
        >
          {{ announcement }}
        </p>
      </div>
      <p
        class="sr-only"
        role="status"
        aria-live="polite"
      >
        {{ liveText }}
      </p>
    </div>

    <!-- Discard tray fills as the shoe depletes — counting equipment, spec §7 -->
    <div
      class="flex flex-col items-center gap-1"
      aria-hidden="true"
    >
      <div class="relative h-16 w-10 overflow-hidden rounded border border-[var(--rail-walnut)] bg-black/40">
        <div
          class="absolute inset-x-0 bottom-0 bg-neutral-200/70 transition-all"
          :style="{ height: `${trayPct * 0.7}%` }"
        />
      </div>
      <span class="text-[9px] uppercase text-[var(--accent-cream)]/50">Discard</span>
    </div>
  </div>
</template>
