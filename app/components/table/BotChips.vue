<script setup lang="ts">
import { PERSONAS } from '~/utils/engine/bots'
import { RANK_DISPLAY, SUIT_SYMBOLS, spokenCard } from '~/utils/engine/cards'
import { handTotal } from '~/utils/engine/hand'
import { OUTCOME_BADGE } from '~/utils/outcomeBadges'
import type { SpotView } from '~/composables/useGameLoop'

/**
 * The companions on a narrow screen, where their seats are not drawn on the felt.
 *
 * Their cards are part of the running count, so they have to be here: this strip used to carry a
 * name and a result only, which left a phone player counting — and, in self-check mode, being
 * quizzed on — cards that were never shown. Seats are listed in deal order (first base first), and
 * the strip wraps so hands stay on screen. It is capped at three rows and scrolls past that (a
 * full table of split hands): uncapped, it took the height from the felt until the player's cards
 * sat on top of the dealer's line.
 */
const props = defineProps<{
  spots: SpotView[]
}>()

const bots = computed(() => props.spots
  .filter(s => s.occupant !== 'hero')
  .map(s => ({
    spotId: s.spotId,
    name: PERSONAS.find(p => p.id === s.occupant)?.name ?? s.occupant,
    // 'By-the-Book Bea' → 'Bea': the short name lets two companions share a line on a phone
    short: (PERSONAS.find(p => p.id === s.occupant)?.name ?? s.occupant).split(' ').pop()!,
    quip: s.quip,
    hands: s.hands.map((h) => {
      const t = handTotal(h.cards)
      return {
        cards: h.cards.map(c => ({
          text: `${RANK_DISPLAY[c.rank]}${SUIT_SYMBOLS[c.suit]}`,
          red: c.suit === 'hearts' || c.suit === 'diamonds'
        })),
        spoken: h.cards.map(spokenCard).join(', '),
        total: h.cards.length < 2 ? '' : t.soft ? `soft ${t.total}` : `${t.total}`,
        doubled: h.doubled,
        outcome: h.outcome
      }
    })
  })))
</script>

<template>
  <div
    v-if="bots.length"
    class="flex max-h-[6.75rem] shrink-0 flex-wrap gap-x-1.5 gap-y-1 overflow-y-auto px-2 pb-1 md:hidden"
    data-testid="bot-chips"
  >
    <div
      v-for="bot in bots"
      :key="bot.spotId"
      class="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-lg border border-neutral-800 bg-neutral-900/80 px-2 py-1 text-[11px] text-neutral-300"
    >
      <span class="flex items-center gap-1 text-neutral-400">
        <UIcon
          name="i-lucide-bot"
          class="h-3 w-3"
        />
        <span aria-hidden="true">{{ bot.short }}</span>
        <span class="sr-only">{{ bot.name }}</span>
      </span>
      <span
        v-for="(hand, hi) in bot.hands"
        :key="hi"
        class="flex items-center gap-1"
        data-testid="bot-hand"
      >
        <span
          v-if="hand.cards.length"
          class="flex gap-0.5 font-mono font-semibold"
          role="img"
          :aria-label="hand.spoken"
        >
          <span
            v-for="(card, ci) in hand.cards"
            :key="ci"
            class="rounded bg-neutral-100 px-1 leading-5"
            :class="card.red ? 'text-red-600' : 'text-neutral-900'"
            aria-hidden="true"
          >{{ card.text }}</span>
        </span>
        <span
          v-if="hand.total"
          class="font-semibold text-[var(--accent-cream)]"
        >{{ hand.total }}</span>
        <span
          v-if="hand.doubled"
          class="text-[9px] uppercase text-[var(--accent-gold)]"
        >2×</span>
        <span
          v-if="hand.outcome"
          class="rounded px-1 text-[9px] font-bold"
          :class="OUTCOME_BADGE[hand.outcome]?.cls"
        >{{ OUTCOME_BADGE[hand.outcome]?.text }}</span>
      </span>
      <span
        v-if="bot.quip"
        class="max-w-40 truncate italic text-neutral-400"
      >"{{ bot.quip }}"</span>
    </div>
  </div>
</template>
