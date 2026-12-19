<script setup lang="ts">
import type { Bucket } from '~/utils/engine/cards'
import type { RuleSet } from '~/utils/engine/rules'
import type { ChartCode } from '~/utils/engine/basicStrategy'
import { BUCKETS, bookPlay, generateChart } from '~/utils/engine/basicStrategy'
import { pctEV } from '~/utils/advisor'

const props = defineProps<{
  rules: RuleSet
}>()

const chart = computed(() => generateChart(props.rules))

const CODE_STYLE: Record<ChartCode, string> = {
  H: 'bg-sky-950 text-sky-300',
  S: 'bg-emerald-950 text-emerald-300',
  D: 'bg-amber-900 text-amber-200',
  Ds: 'bg-amber-950 text-amber-300',
  P: 'bg-purple-950 text-purple-300',
  Rh: 'bg-neutral-800 text-neutral-300',
  Rs: 'bg-neutral-800 text-neutral-300',
  Rp: 'bg-neutral-800 text-neutral-300'
}

const upLabel = (b: Bucket) => b === 11 ? 'A' : b === 10 ? 'T' : String(b)
const pairLabel = (b: Bucket) => b === 11 ? 'A,A' : b === 10 ? 'T,T' : `${b},${b}`

interface Selection {
  kind: 'hard' | 'soft' | 'pair'
  row: number
  up: Bucket
}
const selected = ref<Selection | null>(null)

const detail = computed(() => {
  const sel = selected.value
  if (!sel) return null
  const isPairRow = sel.kind === 'pair'
  const rec = bookPlay(props.rules, sel.up, {
    total: isPairRow ? (sel.row === 11 ? 12 : sel.row * 2) : sel.row,
    soft: isPairRow ? sel.row === 11 : sel.kind === 'soft',
    twoCards: true,
    fromSplit: false,
    pair: isPairRow ? sel.row as Bucket : null
  })
  const label = sel.kind === 'pair' ? pairLabel(sel.row as Bucket) : `${sel.kind} ${sel.row}`
  return { label, up: upLabel(sel.up), action: rec.action, evs: Object.entries(rec.evs) as Array<[string, number]> }
})

const hardRows = computed(() => Object.keys(chart.value.hard).map(Number).sort((a, b) => a - b))
const softRows = computed(() => Object.keys(chart.value.soft).map(Number).sort((a, b) => a - b))

function codeAt(grid: unknown, row: number, up: Bucket): ChartCode {
  return (grid as Record<number, Record<Bucket, ChartCode>>)[row]![up]!
}
</script>

<template>
  <div class="space-y-4 text-xs">
    <div
      v-for="section in ([
        { kind: 'hard', title: 'Hard totals', rows: hardRows, grid: chart.hard, label: (r: number) => String(r) },
        { kind: 'soft', title: 'Soft totals', rows: softRows, grid: chart.soft, label: (r: number) => `A,${r - 11}` },
        { kind: 'pair', title: 'Pairs', rows: BUCKETS, grid: chart.pairs, label: (r: number) => pairLabel(r as Bucket) }
      ] as const)"
      :key="section.kind"
    >
      <h3 class="mb-1 font-semibold text-neutral-300">
        {{ section.title }}
      </h3>
      <div class="overflow-x-auto">
        <table class="border-collapse font-mono">
          <thead>
            <tr>
              <th class="p-1 text-neutral-400" />
              <th
                v-for="up in BUCKETS"
                :key="up"
                class="p-1 text-neutral-400"
              >
                {{ upLabel(up) }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in section.rows"
              :key="row"
            >
              <th class="p-1 text-right text-neutral-400">
                {{ section.label(row) }}
              </th>
              <td
                v-for="up in BUCKETS"
                :key="up"
                class="p-0.5"
              >
                <button
                  type="button"
                  class="block h-6 w-7 rounded text-center font-bold"
                  :class="[CODE_STYLE[codeAt(section.grid, row, up)],
                           selected?.kind === section.kind && selected?.row === row && selected?.up === up ? 'ring-1 ring-[var(--accent-gold)]' : '']"
                  :data-testid="`cell-${section.kind}-${row}-${up}`"
                  @click="selected = { kind: section.kind, row, up }"
                >
                  {{ codeAt(section.grid, row, up) }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div
      v-if="detail"
      class="rounded-lg border border-neutral-800 bg-neutral-900/60 p-3"
      data-testid="cell-detail"
    >
      <p class="font-semibold text-[var(--accent-cream)]">
        {{ detail.label }} vs {{ detail.up }} → <span class="text-[var(--accent-gold)]">{{ detail.action }}</span>
      </p>
      <table class="mt-1 font-mono">
        <tbody>
          <tr
            v-for="[action, ev] in detail.evs"
            :key="action"
            :class="action === detail.action ? 'text-[var(--accent-cream)]' : 'text-neutral-400'"
          >
            <td class="pr-3">
              {{ action }}
            </td>
            <td>{{ pctEV(ev) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="text-neutral-400">
      H hit · S stand · D double (else hit) · Ds double (else stand) · P split · Rh/Rs/Rp surrender (else hit/stand/split)
    </p>
    <p
      class="text-[11px] leading-relaxed text-neutral-400"
      data-testid="chart-model-note"
    >
      Generated from this table's rules by the EV engine: draw probabilities come from a
      {{ rules.decks }}-deck shoe with the dealer's upcard removed — and, on the pair and soft
      rows, your own two cards too, since those rows name them. It is a
      <strong class="text-neutral-200">total-dependent</strong> chart: a hard row reads your total,
      not which cards made it.
      <template v-if="rules.decks === 1">
        Single-deck cells it is known to miss: 7,7 vs 10 and A,7 vs 2, and hard 8 against 5 or 6 —
        the book doubles all three of the latter and this chart hits. A first-order model reaches
        most of single deck's composition-dependent plays, not all of them, so treat the one-deck
        chart as a guide rather than a book.
      </template>
      <template v-else-if="rules.decks === 2">
        Two-deck cells it is known to miss, all near-ties: it doubles A,6 vs 2{{ rules.dealerHitsSoft17 ? '' : ' and A,3 vs 4' }}
        where the book hits, and it hits hard 9 vs 2 where the book doubles.
      </template>
      <template v-else-if="rules.decks === 8 && !rules.dealerHitsSoft17">
        One cell differs from the published chart: A,2 vs 5, which the book doubles and this chart
        hits. Dealt from eight decks the two plays are worth the same to four decimal places.
      </template>
    </p>
  </div>
</template>
