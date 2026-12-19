import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { RuleSet } from '../utils/engine/rules'
import { isRuleSet } from '../utils/engine/rules'
import type { PersonaId } from '../utils/engine/bots'
import { PERSONAS } from '../utils/engine/bots'
import type { GameSnapshot } from '../utils/engine/serializeTypes'
import type { SideBetKind } from '../utils/engine/round'
import type { Action } from '../utils/engine/hand'
import type { BetRamp } from '../utils/betRamp'
import { isBetRamp } from '../utils/betRamp'

export const STORAGE_KEY = 'blackjack-session-v1'
const STORAGE_VERSION = 1
const HISTORY_CAP = 500

export const TRAINING_KEY = 'blackjack-training-v1'
const TRAINING_VERSION = 1
const COUNT_CHECK_CAP = 200

export type PlayMode = 'casino' | 'quick'
export type PlaySpeed = 'relaxed' | 'normal' | 'brisk'
export type AdvisorIntensity = 'coach' | 'feedback' | 'exam'
export type CountVisibility = 'shown' | 'self-check' | 'off'
export type DecisionCategory = 'hard' | 'soft' | 'pair' | 'surrender' | 'insurance'

export interface SessionSettings {
  rules: RuleSet
  mode: PlayMode
  speed: PlaySpeed
  flair: boolean
  botIds: PersonaId[]
  advisor: AdvisorIntensity
  count: CountVisibility
  advancedDeviations: boolean
}

export interface DecisionRecord {
  handIndex: number
  cards: string[] // display strings at decision time
  total: number
  soft: boolean
  pair: boolean
  pairBucket: number | null
  upBucket: number // 2-11
  dealerUp: string // display string
  action: Action
  book: Action // pure basic strategy
  deviationId: string | null
  deviationPlay: Action | null
  correct: boolean // action === deviation-aware advised play
  costCents: number // (EV[book] − EV[action]) × bet, 0 when not priceable
  evs: Partial<Record<Action, number>>
  rc: number
  tc: number // stored to 1 decimal
  category: Exclude<DecisionCategory, 'insurance'>
}

export interface InsuranceRecord {
  took: number | 'even-money' | null
  book: 'take' | 'decline'
  correct: boolean
  rc: number
  tc: number
}

export interface TrainingStats {
  adherence: Record<DecisionCategory, { decisions: number, correct: number }>
  /** key: "<hard|soft|pair>|<totalKey>|<upBucket>" → times missed (drills replay these) */
  mistakeBag: Record<string, number>
  countChecks: Array<{ at: number, entered: number, actual: number }>
  drillBests: Record<string, number>
  /** Best (minimum) times per timed drill, ms. */
  drillTimes: Record<string, number>
  /** Saved Bet Lab ramp — lifetime config, survives leaving the table. */
  betRamp: BetRamp | null
  /** Opt-in: coach suggests ramp bet sizes at the table. */
  betHintsEnabled: boolean
  /** WCAG 2.1.4: single-character table shortcuts (H/S/D/P/R, B, C, Space) can be turned off. */
  keyboardShortcuts: boolean
  /** Training aid: expose (and count) the mucked hole at cleanup — off = real procedure. */
  exposeMuckedHole: boolean
}

export interface RoundRecord {
  round: number
  at: number // epoch ms
  dealer: { cards: string[], total: number, blackjack: boolean, busted: boolean }
  spots: Array<{
    occupant: 'hero' | PersonaId
    hands: Array<{ cards: string[], bet: number, outcome: string, net: number, doubled: boolean, fromSplit: boolean, total?: number, soft?: boolean }>
    sideBets: Array<{ name: string, stake: number, net: number, label: string }>
    insuranceNet: number
  }>
  /** Face-up cards in dealt order — Plan 3 derives running counts from this. */
  visibleCards: string[]
  /** Hero decisions this round, graded vs the advisor (Plan 3). */
  heroDecisions?: DecisionRecord[]
  heroInsurance?: InsuranceRecord | null
}

export interface SessionStats {
  roundsPlayed: number
  handsWon: number
  handsLost: number
  handsPushed: number
  blackjacks: number
  totalWagered: number
  totalReturned: number
  sideBetNet: number
  insuranceNet: number
  /** Cents added by buy-ins after the session's opening bankroll. Not winnings. */
  boughtIn: number
  startedAt: number
}

/** A top-up taken at the table: `afterRound` is the last round played before it (0 = none). */
export interface BuyIn {
  afterRound: number
  amount: number
}

/** The in-flight round's presentation trail — persisted beside the snapshot so a mid-round
 *  refresh keeps the full visible-card and decision history for the eventual RoundRecord. */
export interface RoundTrail {
  visible: string[]
  decisions: DecisionRecord[]
  insurance: InsuranceRecord | null
}

/**
 * The one thing the player did since the table was last saved. The engine plays an input out at
 * once and the felt catches up afterwards; the snapshot is only written when it has. A reload in
 * between went back to the snapshot with the input lost — the opening deal handed back with the
 * cards seen, a decision asked (and graded) twice. Saved with the snapshot it applies to and
 * replayed on restore; any later snapshot supersedes it.
 */
export type HeroInput
  = | { kind: 'begin', heroBet: number, sideStakes: Partial<Record<SideBetKind, number>> }
    | { kind: 'act', action: Action }
    | { kind: 'insurance', decision: number | 'even-money' | null }

const ACTIONS: readonly string[] = ['hit', 'stand', 'double', 'split', 'surrender']
const isStake = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0

function heroInputFrom(v: unknown): HeroInput | null {
  if (!isObject(v)) return null
  if (v.kind === 'begin' && isStake(v.heroBet) && isObject(v.sideStakes) && Object.values(v.sideStakes).every(isStake)) {
    return { kind: 'begin', heroBet: v.heroBet, sideStakes: v.sideStakes as Partial<Record<SideBetKind, number>> }
  }
  if (v.kind === 'act' && typeof v.action === 'string' && ACTIONS.includes(v.action)) {
    return { kind: 'act', action: v.action as Action }
  }
  if (v.kind === 'insurance' && (v.decision === null || v.decision === 'even-money' || isStake(v.decision))) {
    return { kind: 'insurance', decision: v.decision }
  }
  return null
}

function freshStats(): SessionStats {
  return {
    roundsPlayed: 0, handsWon: 0, handsLost: 0, handsPushed: 0, blackjacks: 0,
    totalWagered: 0, totalReturned: 0, sideBetNet: 0, insuranceNet: 0, boughtIn: 0, startedAt: Date.now()
  }
}

function freshTraining(): TrainingStats {
  return {
    adherence: {
      hard: { decisions: 0, correct: 0 },
      soft: { decisions: 0, correct: 0 },
      pair: { decisions: 0, correct: 0 },
      surrender: { decisions: 0, correct: 0 },
      insurance: { decisions: 0, correct: 0 }
    },
    mistakeBag: {},
    countChecks: [],
    drillBests: {},
    drillTimes: {},
    betRamp: null,
    betHintsEnabled: false,
    keyboardShortcuts: true,
    exposeMuckedHole: false
  }
}

// ── shape checks for anything read back from localStorage ────────────────────
// A payload can parse and carry the right version and still be the wrong shape: a hand edit, a
// half-written blob, or a field whose type changed without a version bump. Nothing on screen can
// reset storage, so a bad shape that gets through is permanent for that browser. Each loader
// repairs what it can and refuses the rest.

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0
const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Keep only the entries of a string→number record whose value passes `ok`. */
function numberRecord(v: unknown, ok: (n: number) => boolean): Record<string, number> {
  if (!isObject(v)) return {}
  const out: Record<string, number> = {}
  for (const [key, value] of Object.entries(v)) {
    if (isFiniteNumber(value) && ok(value)) out[key] = value
  }
  return out
}

function adherenceBucket(v: unknown): { decisions: number, correct: number } {
  return isObject(v) && isCount(v.decisions) && isCount(v.correct) && v.correct <= v.decisions
    ? { decisions: v.decisions, correct: v.correct }
    : { decisions: 0, correct: 0 }
}

const MODES: readonly string[] = ['casino', 'quick']
const SPEEDS: readonly string[] = ['relaxed', 'normal', 'brisk']
const ADVISORS: readonly string[] = ['coach', 'feedback', 'exam']
const COUNTS: readonly string[] = ['shown', 'self-check', 'off']

function isSessionSettings(v: unknown): v is SessionSettings {
  if (!isObject(v) || !isRuleSet(v.rules)) return false
  const known = PERSONAS.map(p => p.id as string)
  return MODES.includes(v.mode as string) && SPEEDS.includes(v.speed as string)
    && ADVISORS.includes(v.advisor as string) && COUNTS.includes(v.count as string)
    && typeof v.flair === 'boolean' && typeof v.advancedDeviations === 'boolean'
    && Array.isArray(v.botIds) && v.botIds.every(id => known.includes(id as string))
    && new Set(v.botIds).size === v.botIds.length && v.botIds.length < v.rules.spots
}

/** Enough of a RoundRecord for History, Analysis and the recap to read without throwing. */
function isRoundRecord(v: unknown): v is RoundRecord {
  if (!isObject(v) || !isFiniteNumber(v.round) || !isObject(v.dealer)) return false
  if (!Array.isArray(v.dealer.cards) || !Array.isArray(v.visibleCards) || !Array.isArray(v.spots)) return false
  return v.spots.every(s =>
    isObject(s) && typeof s.occupant === 'string' && isFiniteNumber(s.insuranceNet)
    && Array.isArray(s.sideBets) && s.sideBets.every(b => isObject(b) && isFiniteNumber(b.net))
    && Array.isArray(s.hands) && s.hands.every(h =>
      isObject(h) && Array.isArray(h.cards) && isFiniteNumber(h.bet) && isFiniteNumber(h.net)))
    && (v.heroDecisions === undefined || Array.isArray(v.heroDecisions))
}

/** Version-mismatch seam: map an older payload forward, or return null when unknown
 *  (→ backup + fresh). A future TRAINING_VERSION bump adds its `case` here so a bump
 *  can never silently destroy lifetime stats. */
function migrateTraining(data: { version?: number } & Partial<TrainingStats>): TrainingStats | null {
  switch (data.version) {
    default:
      return null
  }
}

function backupTraining(raw: string): void {
  try {
    localStorage.setItem(`${TRAINING_KEY}.bak`, raw)
  } catch { /* backup is best-effort */ }
}

// One window listener regardless of how many pinia instances tests create.
let crossTabListener: ((e: StorageEvent) => void) | null = null

export const useBlackjackStore = defineStore('blackjack', () => {
  const settings = ref<SessionSettings | null>(null)
  const bankroll = ref(0)
  /** Buy-ins this session, oldest first — the bankroll curve needs them to stay honest. */
  const buyIns = ref<BuyIn[]>([])
  const session = ref<SessionStats>(freshStats())
  const history = ref<RoundRecord[]>([])
  const botStates = ref<Partial<Record<PersonaId, { bet: number, last: 'win' | 'lose' | 'push' | null }>>>({})
  const roundSnapshot = ref<GameSnapshot | null>(null)
  const roundTrail = ref<RoundTrail | null>(null)
  const pendingInput = ref<HeroInput | null>(null)
  const sessionActive = ref(false)
  const storageAvailable = ref(true)
  /** Another tab wrote this session's key — last write wins, warn before acting here. */
  const crossTabConflict = ref(false)
  const countState = ref<{ running: number, cardsSeen: number } | null>(null)
  const training = ref<TrainingStats>(loadTraining())

  if (typeof window !== 'undefined') {
    if (crossTabListener) window.removeEventListener('storage', crossTabListener)
    crossTabListener = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && sessionActive.value) crossTabConflict.value = true
      // Lifetime stats are written whole on every change, so a tab holding a stale copy erased
      // whatever another tab had just recorded — a drill best, a graded hand, the saved ramp.
      // Adopt the other tab's write (key null = all storage cleared) and the next one from
      // here carries it. Every change is persisted as it happens, so nothing local is lost.
      if (e.key === TRAINING_KEY || e.key === null) training.value = loadTraining()
    }
    window.addEventListener('storage', crossTabListener)
  }

  const busted = computed(() =>
    sessionActive.value && settings.value !== null && bankroll.value < settings.value.rules.minBet)

  function loadTraining(): TrainingStats {
    let raw: string | null = null
    try {
      raw = localStorage.getItem(TRAINING_KEY)
      if (!raw) return freshTraining()
      const data = JSON.parse(raw) as { version?: number } & Partial<TrainingStats>
      if (data.version !== TRAINING_VERSION) {
        const migrated = migrateTraining(data)
        if (migrated) return migrated
        backupTraining(raw)
        return freshTraining()
      }
      const stored: Record<string, unknown> = isObject(data.adherence) ? data.adherence : {}
      const betRamp = isBetRamp(data.betRamp) ? data.betRamp : null
      return {
        // every bucket is rebuilt: a null one threw inside recordDecision, which runs before the
        // engine accepts the play — so no action could ever be played again, in any session
        adherence: {
          hard: adherenceBucket(stored.hard),
          soft: adherenceBucket(stored.soft),
          pair: adherenceBucket(stored.pair),
          surrender: adherenceBucket(stored.surrender),
          insurance: adherenceBucket(stored.insurance)
        },
        mistakeBag: numberRecord(data.mistakeBag, n => n > 0),
        countChecks: Array.isArray(data.countChecks)
          ? (data.countChecks as unknown[])
              .filter((c): c is { at: number, entered: number, actual: number } =>
                isObject(c) && isFiniteNumber(c.at) && isFiniteNumber(c.entered) && isFiniteNumber(c.actual))
              .slice(-COUNT_CHECK_CAP)
          : [],
        drillBests: numberRecord(data.drillBests, n => n >= 0),
        drillTimes: numberRecord(data.drillTimes, n => n >= 0),
        betRamp,
        betHintsEnabled: betRamp !== null && data.betHintsEnabled === true,
        keyboardShortcuts: data.keyboardShortcuts !== false,
        exposeMuckedHole: data.exposeMuckedHole === true
      }
    } catch {
      if (raw) backupTraining(raw)
      return freshTraining()
    }
  }

  function persistTraining(): void {
    try {
      localStorage.setItem(TRAINING_KEY, JSON.stringify({ version: TRAINING_VERSION, ...training.value }))
    } catch {
      storageAvailable.value = false
    }
  }

  /** Machine-readable replay key — drills parse it back. */
  function mistakeKey(d: DecisionRecord): string {
    const kind = d.pair ? 'pair' : d.soft ? 'soft' : 'hard'
    const totalKey = d.pair ? (d.pairBucket ?? d.total) : d.total
    return `${kind}|${totalKey}|${d.upBucket}`
  }

  function recordDecision(d: DecisionRecord): void {
    const bucket = training.value.adherence[d.category]
    bucket.decisions++
    if (d.correct) bucket.correct++
    // The bag feeds Strategy Flash, which drills BASIC strategy. A missed count call where the
    // player made the book play is graded wrong, but it is not a basic-strategy mistake — filing it
    // here made the drill replay the hand and demand the very play they had made.
    else if (d.action !== d.book) {
      training.value.mistakeBag[mistakeKey(d)] = (training.value.mistakeBag[mistakeKey(d)] ?? 0) + 1
    }
    persistTraining()
  }

  /** A drill replayed this mistake and the player got it right: one fewer on the pile. */
  function resolveMistake(key: string): void {
    const left = (training.value.mistakeBag[key] ?? 0) - 1
    if (left > 0) training.value.mistakeBag[key] = left
    else Reflect.deleteProperty(training.value.mistakeBag, key)
    persistTraining()
  }

  function recordInsuranceDecision(r: InsuranceRecord): void {
    const bucket = training.value.adherence.insurance
    bucket.decisions++
    if (r.correct) bucket.correct++
    persistTraining()
  }

  function recordCountCheck(entered: number, actual: number): void {
    training.value.countChecks.push({ at: Date.now(), entered, actual })
    if (training.value.countChecks.length > COUNT_CHECK_CAP) {
      training.value.countChecks.splice(0, training.value.countChecks.length - COUNT_CHECK_CAP)
    }
    persistTraining()
  }

  function recordDrillBest(id: string, score: number): void {
    if (score > (training.value.drillBests[id] ?? 0)) {
      training.value.drillBests[id] = score
      persistTraining()
    }
  }

  /** Best-time semantics: keep the MINIMUM (recordDrillBest keeps the maximum). */
  function recordDrillTime(id: string, ms: number): void {
    const current = training.value.drillTimes[id]
    if (current === undefined || ms < current) {
      training.value.drillTimes[id] = ms
      persistTraining()
    }
  }

  function setBetRamp(ramp: BetRamp | null, hintsEnabled: boolean): void {
    training.value.betRamp = ramp
    training.value.betHintsEnabled = hintsEnabled
    persistTraining()
  }

  function setKeyboardShortcuts(enabled: boolean): void {
    training.value.keyboardShortcuts = enabled
    persistTraining()
  }

  function setExposeMuckedHole(enabled: boolean): void {
    training.value.exposeMuckedHole = enabled
    persistTraining()
  }

  function setCountState(s: { running: number, cardsSeen: number } | null): void {
    countState.value = s
  }

  /** Kept beside the snapshot; persisted by the next saveSnapshot/persist call. */
  function setRoundTrail(trail: RoundTrail | null): void {
    roundTrail.value = trail
  }

  /** Bot bet progression — state only moves through actions (applyNet contract). */
  function advanceBotState(id: PersonaId, last: 'win' | 'lose' | 'push', bet: number): void {
    const state = botStates.value[id]
    if (!state) return
    state.last = last
    state.bet = bet
  }

  function initSession(s: SessionSettings, startingBankroll: number): void {
    settings.value = s
    bankroll.value = startingBankroll
    session.value = freshStats()
    history.value = []
    buyIns.value = []
    botStates.value = Object.fromEntries(s.botIds.map(id => [id, { bet: s.rules.minBet, last: null }]))
    roundSnapshot.value = null
    roundTrail.value = null
    pendingInput.value = null
    sessionActive.value = true
    persist()
  }

  /** The buy-ins a table offers, in cents. */
  const BUY_IN_AMOUNTS = [20_000, 50_000, 100_000] as const

  /**
   * Add chips mid-session. This is the one way money enters outside a settlement: it is recorded
   * apart from winnings (session.boughtIn, buyIns) so results and the bankroll curve do not count
   * a top-up as a win.
   */
  function buyIn(amount: number): boolean {
    if (!sessionActive.value || !Number.isSafeInteger(amount) || amount <= 0) return false
    bankroll.value += amount
    session.value.boughtIn += amount
    buyIns.value = [...buyIns.value, { afterRound: session.value.roundsPlayed, amount }]
    persist()
    return true
  }

  /** Settlement bookkeeping — the ONLY way money moves (Architecture Notes). */
  function applyNet(kind: 'hands' | 'side' | 'insurance', net: number): void {
    bankroll.value += net
    if (kind === 'side') session.value.sideBetNet += net
    if (kind === 'insurance') session.value.insuranceNet += net
  }

  function recordRound(record: RoundRecord): void {
    history.value.push(record)
    if (history.value.length > HISTORY_CAP) history.value.splice(0, history.value.length - HISTORY_CAP)
    session.value.roundsPlayed++
    for (const spot of record.spots) {
      if (spot.occupant !== 'hero') continue
      for (const hand of spot.hands) {
        session.value.totalWagered += hand.bet
        session.value.totalReturned += hand.bet + hand.net
        if (hand.outcome === 'blackjack') session.value.blackjacks++
        if (hand.outcome === 'win' || hand.outcome === 'blackjack') session.value.handsWon++
        else if (hand.outcome === 'push') session.value.handsPushed++
        else session.value.handsLost++
      }
    }
  }

  function saveSnapshot(snap: GameSnapshot | null): void {
    roundSnapshot.value = snap
    pendingInput.value = null // the table has caught up with everything the player did
    persist()
  }

  /** Journal the player's input against the snapshot already saved (see HeroInput). */
  function savePendingInput(input: HeroInput | null): void {
    pendingInput.value = input
    persist()
  }

  function persist(): void {
    try {
      // Use Storage.prototype.call so vi.spyOn(Storage.prototype, 'setItem') can intercept
      // (happy-dom wraps localStorage in a Proxy that caches bound methods on the instance,
      //  so a prototype spy only works if we call through the prototype directly).
      Storage.prototype.setItem.call(localStorage, STORAGE_KEY, JSON.stringify({
        version: STORAGE_VERSION,
        settings: settings.value,
        bankroll: bankroll.value,
        session: session.value,
        history: history.value,
        buyIns: buyIns.value,
        botStates: botStates.value,
        roundSnapshot: roundSnapshot.value,
        roundTrail: roundTrail.value,
        pendingInput: pendingInput.value,
        sessionActive: sessionActive.value,
        countState: countState.value,
        meta: { updatedAt: Date.now() }
      }))
      storageAvailable.value = true
    } catch {
      storageAvailable.value = false
    }
  }

  /** Validate + load. Returns false (and clears the key) on anything suspect. */
  function restore(): boolean {
    let raw: string | null
    try {
      raw = Storage.prototype.getItem.call(localStorage, STORAGE_KEY)
    } catch {
      storageAvailable.value = false
      return false
    }
    if (!raw) return false
    try {
      const data = JSON.parse(raw) as Record<string, unknown>
      if (data.version !== STORAGE_VERSION) throw new Error('version mismatch')
      // whole cents, never negative: money only moves at settlement and every outlay is gated
      // on the bankroll, so anything else is not a balance this app wrote
      if (!Number.isSafeInteger(data.bankroll) || (data.bankroll as number) < 0) throw new Error('bad bankroll')
      if (!Array.isArray(data.history)) throw new Error('bad history')
      // defaults first (older payloads predate these three), then the whole thing must be valid —
      // `{}` used to be accepted and left an "active" session with no rules to deal from
      const merged = isObject(data.settings)
        ? { advisor: 'feedback', count: 'self-check', advancedDeviations: false, ...data.settings }
        : null
      if (merged !== null && !isSessionSettings(merged)) throw new Error('bad settings')
      settings.value = merged
      bankroll.value = data.bankroll as number
      const stats = freshStats()
      const storedStats = isObject(data.session) ? data.session : {}
      for (const key of Object.keys(stats) as Array<keyof SessionStats>) {
        if (isFiniteNumber(storedStats[key])) stats[key] = storedStats[key]
      }
      session.value = stats
      history.value = (data.history as unknown[]).filter(isRoundRecord).slice(-HISTORY_CAP)
      buyIns.value = (Array.isArray(data.buyIns) ? data.buyIns as unknown[] : [])
        .filter((b): b is BuyIn => isObject(b)
          && Number.isSafeInteger(b.afterRound) && (b.afterRound as number) >= 0
          && Number.isSafeInteger(b.amount) && (b.amount as number) > 0)
      // one well-formed state per seated bot, inside the table limits — beginRound refuses a bet
      // outside them, which would strand the Deal button
      const bots: typeof botStates.value = {}
      const storedBots = isObject(data.botStates) ? data.botStates : {}
      for (const id of merged?.botIds ?? []) {
        const b = storedBots[id]
        const { minBet, maxBet } = merged!.rules
        const betOk = isObject(b) && Number.isInteger(b.bet) && (b.bet as number) >= minBet && (b.bet as number) <= maxBet
        const last = isObject(b) && ['win', 'lose', 'push'].includes(b.last as string) ? b.last as 'win' | 'lose' | 'push' : null
        bots[id] = { bet: betOk ? (b as { bet: number }).bet : minBet, last }
      }
      botStates.value = bots
      // the snapshot's own shape is checked where it is consumed (BlackjackGame.restore throws,
      // and restoreSession falls back to a fresh shoe)
      roundSnapshot.value = (isObject(data.roundSnapshot) ? data.roundSnapshot : null) as GameSnapshot | null
      const trail = data.roundTrail
      roundTrail.value = isObject(trail) && Array.isArray(trail.visible) && Array.isArray(trail.decisions)
        ? trail as unknown as RoundTrail
        : null
      // only meaningful against a snapshot; the loop drops it if the table refuses the replay
      pendingInput.value = roundSnapshot.value ? heroInputFrom(data.pendingInput) : null
      const count = data.countState
      countState.value = isObject(count) && isFiniteNumber(count.running) && isCount(count.cardsSeen)
        ? { running: count.running, cardsSeen: count.cardsSeen }
        : null
      sessionActive.value = data.sessionActive === true && settings.value !== null
      return sessionActive.value
    } catch {
      try {
        // stash the raw payload so a future version bump can migrate instead of destroy
        Storage.prototype.setItem.call(localStorage, `${STORAGE_KEY}.bak`, raw)
      } catch { /* backup is best-effort */ }
      try {
        Storage.prototype.removeItem.call(localStorage, STORAGE_KEY)
      } catch { /* storage gone entirely */ }
      return false
    }
  }

  function clearAll(): void {
    settings.value = null
    bankroll.value = 0
    session.value = freshStats()
    history.value = []
    buyIns.value = []
    botStates.value = {}
    roundSnapshot.value = null
    roundTrail.value = null
    pendingInput.value = null
    sessionActive.value = false
    crossTabConflict.value = false
    countState.value = null
    try {
      Storage.prototype.removeItem.call(localStorage, STORAGE_KEY)
    } catch { /* ignore */ }
    // deliberately do NOT clear training or TRAINING_KEY — lifetime stats survive leaving the table
  }

  return {
    settings, bankroll, session, history, buyIns, buyIn, BUY_IN_AMOUNTS, botStates, roundSnapshot, roundTrail,
    sessionActive, storageAvailable, crossTabConflict, busted, pendingInput, savePendingInput,
    training, countState,
    initSession, applyNet, recordRound, saveSnapshot, persist, restore, clearAll,
    setCountState, setRoundTrail, advanceBotState,
    recordDecision, resolveMistake, recordInsuranceDecision, recordCountCheck, recordDrillBest,
    recordDrillTime, setBetRamp, setKeyboardShortcuts, setExposeMuckedHole
  }
})
