<script setup lang="ts">
import { PRESETS, cloneRules, validateRuleSet } from '~/utils/engine/rules'
import type { PersonaId } from '~/utils/engine/bots'
import type { PlayMode, PlaySpeed, AdvisorIntensity, CountVisibility } from '~/stores/useBlackjackStore'

const store = useBlackjackStore()
const { startSession, restoreSession } = useGameLoop()
const router = useRouter()
const route = useRoute()
const urlSeed = computed(() => {
  const raw = Number(route.query.seed)
  return Number.isFinite(raw) && raw > 0 ? raw : undefined
})

const presetKey = ref('VEGAS_STRIP_6D')
const customRules = ref(cloneRules(PRESETS.CUSTOM!))
const botIds = ref<PersonaId[]>([])
const mode = ref<PlayMode>('casino')
const speed = ref<PlaySpeed>('normal')
const flair = ref(true)
const bankrollChoice = ref(50_000)

const advisor = ref<AdvisorIntensity>('coach')
const countVisibility = ref<CountVisibility>('self-check')
const advancedDeviations = ref(false)

const advisorOptions = [
  { label: 'Coach — tell me before I act', value: 'coach' },
  { label: 'Feedback — grade me after', value: 'feedback' },
  { label: 'Exam — grade silently', value: 'exam' }
]
const countOptions = [
  { label: 'Shown — RC/TC on screen', value: 'shown' },
  { label: 'Self-check — press C to verify', value: 'self-check' },
  { label: 'Off', value: 'off' }
]

const bankrollOptions = [20_000, 50_000, 100_000, 500_000]
  .map(v => ({ label: `$${(v / 100).toLocaleString()}`, value: v }))

const activeRules = computed(() =>
  presetKey.value === 'CUSTOM' ? customRules.value : PRESETS[presetKey.value]!)
const maxBots = computed(() => Math.min(5, activeRules.value.spots - 1))
const rulesValid = computed(() => validateRuleSet(activeRules.value).length === 0)

const bankrollLabel = computed(() =>
  bankrollOptions.find(o => o.value === bankrollChoice.value)?.label ?? '')

const hasSavedSession = ref(false)
onMounted(() => {
  // a session already restored by another page still deserves the Resume banner —
  // otherwise the setup form invites silently overwriting it
  hasSavedSession.value = store.sessionActive || store.restore()
})

function resumeSession(): void {
  if (restoreSession()) router.push('/table')
}

function start(): void {
  if (!rulesValid.value) return
  const trimmedBots = botIds.value.slice(0, maxBots.value)
  startSession({
    rules: cloneRules(activeRules.value),
    mode: mode.value,
    speed: speed.value,
    flair: flair.value,
    botIds: trimmedBots,
    advisor: advisor.value,
    count: countVisibility.value,
    advancedDeviations: countVisibility.value === 'off' ? false : advancedDeviations.value
  }, bankrollChoice.value, urlSeed.value)
  router.push('/table')
}
</script>

<template>
  <main class="w-full flex-1 overflow-y-auto">
    <!-- the scroller is the full width of the window, so its scrollbar sits at the window's edge
         rather than down the middle of the page beside a centred column -->
    <div class="mx-auto w-full max-w-6xl space-y-4 p-4 pb-10">
      <header class="pt-2 text-center">
        <h1
          class="text-3xl font-bold"
          style="color: var(--accent-gold)"
        >
          Blackjack Trainer
        </h1>
        <p class="mt-1 text-sm text-neutral-400">
          Authentic rules from official gaming-commission documents
        </p>
      </header>

      <UAlert
        v-if="hasSavedSession"
        color="primary"
        variant="soft"
        title="Session in progress"
        description="You have a saved table — resume where you left off?"
        data-testid="resume-banner"
        :actions="[{ label: 'Resume', onClick: resumeSession }]"
      />

      <!--
        Two columns from lg up: the choices on the left, and on the right the way in — the start
        button first, then the settings. One column below that, in this order: start, table and
        companions, settings. The button used to be the last thing on a page that scrolled, and
        people could not find how to begin; the defaults are playable, so it leads.
      -->
      <div class="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start">
        <section
          class="rounded-xl border border-[var(--accent-gold)]/40 bg-neutral-900/70 p-4 lg:col-start-2 lg:row-start-1"
          aria-labelledby="start-heading"
          data-testid="start-card"
        >
          <h2
            id="start-heading"
            class="text-sm font-semibold uppercase tracking-wide text-neutral-400"
          >
            Ready to play
          </h2>
          <p
            class="mt-1 text-sm text-neutral-200"
            data-testid="start-summary"
          >
            {{ activeRules.name }} · {{ bankrollLabel }} bankroll ·
            {{ botIds.length === 0 ? 'heads-up' : `${botIds.length} companion${botIds.length === 1 ? '' : 's'}` }}
          </p>
          <UButton
            size="xl"
            color="primary"
            block
            class="mt-3"
            icon="i-lucide-play"
            :disabled="!rulesValid"
            data-testid="start"
            @click="start"
          >
            Take a seat
          </UButton>
          <p class="mt-2 text-xs text-neutral-400">
            {{ rulesValid
              ? 'The defaults are ready to play. Change the table, companions or training first if you like.'
              : 'These custom rules do not form a valid table yet — fix the highlighted fields to start.' }}
          </p>
        </section>

        <div class="space-y-6 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <section>
            <h2 class="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-400">
              Table rules
            </h2>
            <PresetPicker v-model="presetKey" />
            <div
              v-if="presetKey === 'CUSTOM'"
              class="mt-3"
            >
              <RulesEditor v-model="customRules" />
            </div>
          </section>

          <section>
            <h2 class="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-400">
              Table companions
            </h2>
            <BotPicker
              v-model="botIds"
              :max="maxBots"
            />
          </section>
        </div>

        <section class="rounded-xl border border-neutral-800 bg-neutral-900/40 p-4 lg:col-start-2 lg:row-start-2">
          <h2 class="mb-3 text-sm font-semibold uppercase tracking-wide text-neutral-400">
            Training
          </h2>
          <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <UFormField label="Advisor">
              <USelect
                v-model="advisor"
                :items="advisorOptions"
                class="w-full"
                data-testid="advisor-select"
              />
            </UFormField>
            <UFormField label="Card counting">
              <USelect
                v-model="countVisibility"
                :items="countOptions"
                class="w-full"
                data-testid="count-select"
              />
            </UFormField>
            <UFormField
              v-if="countVisibility !== 'off'"
              label="Count deviations"
            >
              <USwitch
                v-model="advancedDeviations"
                label="Illustrious 18 + Fab 4 (advanced)"
                data-testid="advanced-switch"
              />
            </UFormField>
            <UFormField label="Bankroll">
              <USelect
                v-model="bankrollChoice"
                :items="bankrollOptions"
                class="w-full"
                data-testid="bankroll"
              />
            </UFormField>
            <UFormField label="Presentation">
              <USelect
                v-model="mode"
                :items="[{ label: 'Casino procedure (paced)', value: 'casino' }, { label: 'Quick play (instant)', value: 'quick' }]"
                class="w-full"
              />
            </UFormField>
            <UFormField
              v-if="mode === 'casino'"
              label="Dealing speed"
            >
              <USelect
                v-model="speed"
                :items="[{ label: 'Relaxed', value: 'relaxed' }, { label: 'Normal', value: 'normal' }, { label: 'Brisk', value: 'brisk' }]"
                class="w-full"
              />
            </UFormField>
            <USwitch
              v-model="flair"
              label="Table talk & flair"
            />
          </div>
        </section>
      </div>
    </div>
  </main>
</template>
