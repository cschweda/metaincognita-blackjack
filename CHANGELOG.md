# Changelog

All notable changes to this project will be documented in this file.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versioning: SemVer.

## [Unreleased]

### Changed

- Game sounds are a little louder than the casino crowd, as they are when you stand at the table. The quieter ones (chips, clicks, buttons) no longer get lost in it.


## [0.6.0] — 2026-12-23

### Added

- **Sound, with two switches in the top bar.** Game sound: a card for every card dealt, the
  dealer's hole card turned over, chips for bets, doubles, splits, insurance and buy-ins, the
  shuffle, a bell when the coach corrects a play, and a result that follows your net money for the
  round (side bets and insurance included). The result waits until the table shows it, and
  companions' results are silent. Quick play makes one sound at a time. The drills sound new
  cards and right and wrong answers. Casino crowd: a casino floor around you on the setup page
  and at the table, not on the reading pages. Both start on and are remembered; browsers keep a
  page silent until the first click or key press.

### Changed

- **Out of chips offers a buy-in.** When the bankroll falls below the table minimum the table
  says so ("Bankroll exhausted", with what is left and the minimum) and offers a buy-in of $200,
  $500 or $1,000 that keeps the shoe, count and history. It used to offer only "Back to setup",
  which ends the session. A buy-in is recorded apart from winnings, shown beside the session's
  round count, and taken back out of the Analysis bankroll curve.
- **A bet can never stand above the bankroll, and the bar says why Deal is held.** A wager left
  on the layout that a loss made unaffordable is cut to fit, with a line saying so. A held Deal
  now always has a reason beside it: no bet yet, under the table minimum, or out of chips.
  Greyed-out chips are explained too.
- **The setup page starts with the way in.** "Take a seat" was the last thing on a page that
  scrolled, and people could not find how to begin. It now leads, in a card that says what it
  will start (table, bankroll, companions). From 1024px wide the page is two columns: table and
  companions on the left, the start card and training settings on the right. The scrollbar is at
  the window's edge instead of beside the centred column.
- **Node 24** in `.nvmrc` (CI reads it) and Netlify's `NODE_VERSION`.
- **Dependencies:** nuxt 4.7.1, @nuxt/ui 4.13.2, happy-dom 21, plus in-range dev tooling.
  `pnpm audit` is clean (was 39 advisories). `pnpm.overrides` pins `tar`, `glob`, `minimatch`
  and every `@tiptap/*` package to one version — pnpm resolved tiptap half at 3.26 and half at
  3.3x, which also failed the dev server's dependency optimizer with a missing export.
- **Playwright 1.66** (was held at 1.60.0 after 1.61 crashed the e2e fixture; 1.66 runs clean).
- **A reload during the opening deal no longer rewinds it.** This reverses the 2026-07-10
  decision; see "Reloads while the table is presenting" below.

### Fixed

- **Whole-app assessment, 2026-12-19.**
  - **16 v 10 and 16 v 9 never stand over a surrender that is on offer.** The count indices told
    the coach to stand at TC +4 / +5 on a two-card 16 where late surrender was available.
    Standing gets worse as the count rises (−0.540 at TC 0, −0.559 at +4), so it never beats
    surrender's −0.5. The stand index still applies once surrender is gone (a three-card 16).
  - **The phone table shows the cards it counts.** Companions' hands were chips with a total, so
    the running count moved on cards nobody could see. Each companion card is now shown. The
    coach and count panels sat on top of the dealer's cards; they are below the felt now.
  - **Side bets and the dealer's total are on the felt.** Each side wager shows its stake while
    it rides and its result once it settles (it was in History only). The dealer's hand has a
    total, and the announcement line sits on a dark plate rather than over the felt lettering.
  - **The Bet Lab measures 300,000 rounds, not 2,000.** With 2,000 the default ramp's EV/hour
    came out between $6 and $20 depending on the seed; the fixed seed repeated one figure. It
    now holds within about 5%, and the panel says how many rounds it used.
  - **A,2 v 5 doubles in shoe games.** Two-card soft rows now take their own two cards out of
    the shoe, as pair rows do. That also reaches A,2 v 4, A,3 v 4 and A,6 v 2 at one deck.
    Checked against an exact card-by-card calculation; three near-ties still differ (A,2 v 5 at
    eight decks S17, and A,3 v 4 and A,6 v 2 at two decks) and the chart says so under itself.
  - **Found on the live site after that release.** On a phone with three or more companions the
    strip above the felt grew until the player's cards covered the dealer's line: the dealer's
    cards are now the small size on a phone and the strip stops at three rows and scrolls. A
    companion's "Bust" appeared unnamed beside the dealer's total; call-outs about a seat now
    name it ("Bea: Bust", "You: Bust"). `/favicon.ico` returned 404; the site has a favicon.

- **Open items from the December assessment, 2026-12-12.**
  - **Reloads while the table is presenting.** The engine plays an input out at once and the
    felt catches up; the session was only saved when it had. A reload in between went back to
    that save with the input lost — during the opening deal that meant the same shoe with the
    cards already seen and the bet open to change, and after a play it meant the same decision
    asked again and graded twice in lifetime stats. The deal, action or insurance choice is now
    saved beside the snapshot it applies to and replayed on restore, shown at once. A new session
    saves its untouched shoe so the first deal is covered too.
  - **Count indices follow the table's rules.** The Illustrious 18 and Fab 4 were one table —
    multi-deck, dealer stands on soft 17 — applied to every rule set. Insurance is now taken at
    +1.4 with one deck, +2.4 with two and +3 in a shoe (coach line, grading, Bet Lab, Learn).
    Where the dealer hits soft 17, 10 v A doubles at +3 and 12 v 6 stands down to −3; 11 v A and
    15 v A become reverse calls (hit below −1), since the H17 book already doubles and surrenders
    them. Learn says that at one and two decks only the insurance index is deck-specific.
  - **Learn's break-even count** comes from the active rules' edge instead of a flat "+1".
  - **Never-Bust Nancy** draws to soft 17 and under: a soft hand cannot break, and she had been
    standing on soft 13.
  - **Lifetime stats across tabs.** Each tab wrote its own whole copy, so a drill best set in one
    tab was erased by the next hand graded in another. A tab now adopts the other's write.
  - **Drills, keyboard and screen reader.** Focus returns to the question after Next/Again
    instead of dropping to the page; the level, speed and mode toggles carry `aria-pressed`; Deck
    Countdown reads each revealed card in a live region (its button's label had replaced them).
  - New tests: the felt compared with the engine across random rounds on four table setups, and
    a game reloaded at random moments compared with the same game left alone.
- **Split hands on the felt, 2026-12-12.** After a split the seat dropped each hand's original
  card for the rest of the round — split 8,8 and the table showed a lone 7 with no total. The
  engine, the bankroll and the history record were always right; the view compared Vue proxies
  against the engine's plain card objects, so every card already shown was filtered out.
  - Split aces no longer show WIN/LOSE before the second ace has its card and the hole is turned
    (heads-up, or whenever the hero acts last): outcomes now reach the felt only through their
    own settlement events.
  - The "Bankroll busted" notice waits for the round to finish. It opened the moment a losing
    hand was shown, with a Buster wager that could still pay riding and "Back to setup" as its
    only button.
  - The split browser specs assert the cards on the felt; they had only counted chip stacks.
- **Full-app audit, 2026-11-12** — engine, advisor, persistence, table, drills, Bet Lab, CI.
  - **Advisor reporting.** Decisions are graded against the count-aware play, but the feedback
    panel, round recap, history row and live announcement printed the pure-book play — a player who
    hit 16 v 10 and missed the count stand was told "Book: Hit". All four now name the play the
    decision was graded on. A deviation that merely restates the book (3-card 15 v 10; 11 v A under
    H17) is no longer badged a count call, and a missed count call no longer enters the
    basic-strategy mistake bag.
  - **Learn and the Deviation Quiz** read one list of the deviations that are real under the active
    rules, with the governing index. The Learn table had printed "Stand 16 v 10 at TC ≥ 0" on
    late-surrender presets where the advisor grades against +4, and listed Fab 4 plays on tables
    with no surrender.
  - **Saved data is validated by shape, not just version.** A null adherence bucket made every
    table action throw; a malformed bet ramp or history row 500'd a route on every visit; settings
    of `{}` left an "active" session with no rules; a damaged round snapshot restored and then
    threw during render. Training is repaired field by field, settings must hold a valid rule set,
    and a bad snapshot now falls back to a fresh shoe.
  - **Table.** Space on a keyboard-focused control activates that control instead of dealing;
    focus moves to Deal when a round settles; the ramp hint sizes for a fresh shoe once the cut
    card is out and prints the exact count only when the count is shown; "In play" no longer
    counts side bets and insurance that have already settled.
  - **Engine.** Match the Dealer is offered only at deck counts with a published pay table (it was
    paid from the 6-deck column at one deck); `validateRuleSet` rejects NaN/Infinity; the rules
    editor says the five-card 21 bonus is not priced by the edge figure or the chart.
  - **Drills.** An emptied number input is no longer graded (the true-count drill marked a blank
    correct near zero); a replayed mistake answered correctly is worked off the bag, which
    previously only grew; a soft-12 replay rendered a blank rank-1 card.
  - **Bet Lab.** Simulation inputs are bounded, a unit under one cent is refused, and the result
    card is labelled with the parameters it ran with rather than the live inputs.
  - **Analysis** labels lifetime versus this-session figures and names the 500-round window.
  - **CI** pins `ubuntu-24.04` (Playwright 1.60 cannot install on the 26.04 `ubuntu-latest`, so
    e2e had been red on `main` since 2026-11-05), runs on `staging`, and uploads `test-results/`.
  - **Docs.** README and Learn no longer claim every preset comes from a rulebook — three do.
  - **Dependencies.** In-range update (nuxt 4.6.4, @nuxt/ui 4.12): `pnpm audit` 100 → 8, none
    critical; the remainder is test- or build-only.

- **A no-peek surrender was priced as a free pass.** Under no-peek the dealer's natural is charged
  to every action through the unconditioned distribution — except surrender, which settled at a
  flat half whatever the hole turned out to be. Surrender escaped a loss its rivals paid, so the
  chart recommended surrendering **hard 5, 6, 7 and 12 against an ace**, and the computed edge went
  negative at every deck count (1D −0.65% · 2D −0.33% · 4D −0.18% · 6D −0.12% · 8D −0.10%), clearing
  the `edgeResolution` band so `modelledEdge` passed it straight through to the rules lab, the count
  panel and `rampStats`.

  `hand.ts` already documented the right rule — MA §8's escrow settles a natural as a **full wager
  lost**. The engine now holds a no-peek surrender exactly the way it holds a blackjack and prices
  it once the hole is known, and the model charges the same natural: `−0.5·(1−P) + −1·P`, which
  collapses to a flat −0.5 at a peeking table. Edges are positive from two decks up
  (2D 0.24% · 4D 0.39% · 6D 0.44% · 8D 0.46%); one deck stays inside its band and reads `~even`.

  Two surfaces were saying the opposite of what happened to the money, and both are fixed: the
  announcement promised "half the wager returned" **before** the hole was turned, into an
  `aria-live` region, and the persistent round recap hardcoded "you surrendered for half the bet"
  beside a headline reading *Lost $10*.

  The `validateRuleSet` stopgap that rejected no-peek + late surrender is removed — the combination
  is priced correctly now, so it does not need banning.

  Model and engine are pinned together: `modelMatchesEngine.test.ts` asserts the model's price is
  the probability-weighted blend of the two settlements the engine can actually produce. Sabotaging
  either half alone turns the suite red.


### Fixed

- **A bot could wedge the table permanently.** `decideFor`'s persona branches never consulted the
  legal action set, and `bookAction`'s fallback ranked only stand vs hit. Split aces with a resplit
  available offer exactly `['split', 'stand']`, so Mimic-the-Dealer Mike hit them and By-the-Book
  Bea's fallback did too — `useGameLoop` calls `game.act()` with no try/catch, so the
  `IllegalActionError` escaped `void pump()` as an unhandled rejection, the bot never acted, and
  the round never advanced. Reproduced in **414 configurations** across every persona, preset, peek
  setting and split cap. A persona now states a preference and one shared `clampToLegal` — the same
  function the advisor already used, moved into the engine — picks the best action actually on
  offer.

- **The EV model was deck-blind, and said single deck was the worse game.** `PROB` was a fixed
  infinite-deck vector and `distFor` was keyed on `up|h17|peek`, so `rules.decks` never reached the
  play model — `generateChart(1 deck)` and `generateChart(8 decks)` were byte-for-byte identical.
  `houseEdge()` saw the deck count only in its three-card deal layer, which captures the
  dealer-natural effect and none of the removal effects during play, so it priced one deck at
  **0.86%** against eight decks at **0.55%**: the inverse of the single most famous fact about deck
  count, shown in red on the Learn page as you dragged the slider toward single deck.

  Draw probabilities now come from `probsFor(decks, removed)`, and the composition that governs a
  decision is carried as a value (`EvalContext`) built once by `contextForHand` — never as
  per-call-site defaults, which drift. `bookPlay` is the single entry point the chart, the advisor,
  the bots, both drills and the Bet Lab all call, so a hand cannot be priced one way on the Learn
  page and another at the table; `oneComposition.test.ts` fails if they ever disagree, including
  when Split is unavailable.

  Edges are monotonic in deck count and land on the published tables — **2D 0.18% · 4D 0.35% ·
  6D 0.40% · 8D 0.43%**, single-deck 6:5 1.58%. Multi-deck charts move one cell (`soft 15 v 4`
  H→D, which every published chart doubles); the single-deck chart gains six book plays and loses
  one (`soft 18 v 2`), recorded as a regression rather than dressed up as a limitation.

- **Surfaces stopped printing a sign the model cannot resolve.** Removal applied once at the top of
  the hand overshoots by ~0.15pp at one deck — enough to make a 1-deck 3:2 house edge come out
  *negative*. `edgeResolution()` states what the model resolves (0.05pp from two decks, 0.2pp at
  one), the readouts print `~even` inside it, and `modelledEdge()` keeps the artifact out of money
  math rather than letting a flat bet price as +EV.

Spec: `docs/superpowers/specs/2026-09-05-deck-aware-ev-design.md`


## [0.5.0] — 2026-07-16

### Added
- **A way out — the hub exit.** A gold **METAINCOGNITA** wordmark now sits at the far left of
  the top status bar on every route, linking to `https://metaincognita.com` — the floor where
  every Metaincognita game lives. Until now the hub linked out to all nine games and not one of
  them linked home; a player deep in a session had no way back but the browser's back button.
  It is a real `<a href>`, opens in the **same tab** (an exit, not a side trip), is never hidden
  or gated, and — unlike **Leave table** — **never confirms**, because it destroys nothing. The
  two are deliberately separate controls and a test pins that clicking the exit does not open
  the leave confirmation. Its accessible name contains the visible wordmark verbatim, or it
  would fail WCAG 2.5.3 (Label in Name). Suite chrome, per METAINCOGNITA-GUIDELINES v1.2 §5.

### Fixed (training correctness)
- Deviation Quiz derives the book play from the EV engine under the active rules instead of a
  hand-rolled reverse mapping — the five negative-count Illustrious-18 reversals no longer
  render two identical "hit" buttons, and deviations that are simply book under the active
  rules (e.g. 11vA-double at H17) leave the question pool
- Advisor deviation scope: total-based deviations no longer fire on splittable pairs
  (8,8 vs T is a split, never a 16vT stand); with late surrender legal, the stand deviations
  compete with surrender's fixed −0.50 EV via composite indices (16vT stands only at TC ≥ +4,
  16v9 at +5, 15vT never) — correct surrenders are no longer graded as mistakes
- Deviation boundary convention matches the published tables: negative-index reversals fire
  strictly below the index; Fab-4 15vT reversal uses its published index 0
- Mid-round rack reshuffles (MA §15(g)) now emit a shuffle event, so the running count resets
  instead of double-counting recycled discards
- Authentic hole-card procedure: a hole the round never forced face-up is mucked unseen —
  not revealed, not counted (real US procedure; previously every cleanup exposed and counted
  it, inflating the trained count ~1 round in 6 heads-up and biasing the Bet Lab's TC
  distribution). A "Hole" table toggle (lifetime, off by default) restores show-and-count as
  a study aid. A deferred Lucky Ladies wager still forces the natural check (MA §24(f))
- Between-rounds persistence: settlement now writes a shoe+count checkpoint, so a refresh at
  the betting screen restores the same shoe and running count (previously: silent fresh shoe
  and a zeroed count — the README's "count included" claim was only true mid-decision); a
  refresh during the opening deal rewinds cleanly to the round start on the same shoe
- One edge model everywhere: the count panel's "Edge est." anchors to the active rules'
  computed house edge via the same `advantageEstimate(tc, houseEdge)` the Bet Lab prices
  ramps with, instead of the folk (TC − 1) × 0.5% line — on a 6:5 single-deck table the
  panel now honestly reads ≈1% worse for the same true count

### Fixed (engine rules)
- No-peek games implement the documented full-loss model correctly end to end: blackjacks are
  held until the reveal (standoff vs a dealer natural, 3:2 after a miss), a multi-card 21
  loses to a revealed natural, insurance settles at the reveal instead of via a hidden peek,
  and a deferred Lucky Ladies Q♥ pair can still hit the 1000:1 dealer-BJ tier
- Five-card 21 vs a dealer 21 is a void wager (push) per MA §16(b), not a 2:1 win
- Buster-only forced dealer completion draws to hard 17 / soft 18 (MA §27(f)(3)(ii)) even at
  S17 tables
- Resplitting aces is optional — a re-paired split ace offers stand alongside split
- MA preset caps splits at three hands (§11(e) at a seven-box table); Bally's Lucky Ladies
  uses pay Table A per the gaming guide ("up to 125 to 1" + 1000:1 bonus)

### Fixed (money & state integrity)
- Double, split, and insurance are withheld when the bankroll cannot cover the extra stake —
  the bankroll can no longer go negative
- Insurance decisions are guarded against double-clicks and presentation races: nothing is
  recorded until the engine accepts the play, the buttons freeze while the table presents,
  and the offered amount comes from the live hand (correct after a mid-round refresh)
- Deal has a double-click cooldown; indexed hero actions drop stale double-clicks aimed at a
  hand that already advanced (plus a heroTurn reactivity fix so split-hand advances always
  recompute the live hand)
- Round numbering continues after a refresh; a corrupt mid-round snapshot falls back to a
  fresh shoe instead of bricking /table; the in-flight round's card/decision trail survives a
  refresh; lastDecision no longer leaks across sessions; the Resume banner shows even when
  another page restored the session first; old-version storage payloads are backed up before
  removal; cross-tab writes to the session key raise a warning at the table
- Bet Lab worker protocol keys every reply (a slow answer can never poison another preset's
  cache or display a stale simulation), recovers from worker errors via the main-thread
  fallback, and cancels an in-flight run on preset switch
- Ramp simulations size bets off a fresh shoe when the cut card is out, never let the sim
  player double/split money it doesn't have, and record a dead bankroll's true residue
- Lifetime training data is backed up to `blackjack-training-v1.bak` before any discard
  (unknown version or corrupt payload), and a version-migration seam ensures a future
  schema bump maps old data forward instead of destroying it
- Side-bet once-only settlement guards key on stable ids (the stake's own key) rather than
  the results' display names — a copy change to 'Buster'/'Lucky Ladies' could have silently
  allowed a double settlement; mid-round snapshots taken before the ids existed are
  backfilled on restore

### Accessibility
- Face-down cards no longer carry their identity in the DOM (the hole card was readable by
  find-in-page/screen readers before the reveal); cards expose natural accessible names
- Single-key table shortcuts can be turned off (WCAG 2.1.4) via a persisted "Keys" toggle
- Toggle/selection state exposed via aria-pressed across presets, bots, bet targets, and
  table toggles; ChipStack is a named image; the active split hand announces itself
- Muted informative text raised to the family contrast floor; the felt rule line passes AA
- New axe (WCAG 2.1 A/AA) Playwright scans over every user route
- All six drills announce their verdict through a persistent `role="status"` region and move
  focus to Next/Again (previously: the answer button unmounted, focus fell to `<body>`, and
  screen readers heard nothing — WCAG 4.1.3)
- The settled round's WIN/LOSE headline announces through its own live region; milestone
  flair lines can no longer overwrite it in the same tick

### Added (delivery infrastructure)
- GitHub Actions CI: lint, typecheck, unit/nuxt suites, production build, and the full
  Playwright suite with report artifacts
- Netlify deploys are gated on the test suites; Node `engines` field; coverage scoped to the
  TS logic layers with a ≥90% floor on the engine
- New e2e specs: double, late surrender, casino-paced round, Bet Lab worker simulation
  (the only place the real worker protocol runs), and the axe scans — 15 e2e tests total
- Coverage floors are enforced in CI (`pnpm test:coverage` in the quality job, report
  artifact on failure): engine keeps its 90% floor with a per-file floor on `bots.ts` so the
  aggregate can never mask it, and composables/stores/workers gain measured floors; the
  persona decision branches, the ruin-sim worker protocol, and the counting restore/reset
  paths are now unit-tested
- Netlify hardening: HSTS, Permissions-Policy, immutable caching for hashed assets,
  must-revalidate for the app shell; CSP drops the unused `fonts.gstatic.com` and — with
  @nuxt/icon's runtime provider disabled entirely (`provider: 'none'` — every icon ships in
  the client bundle, the two @nuxt/ui internals via a measured allow-list; local-only per the
  family guidelines) — `api.iconify.design`, and gains `object-src 'none'`, `base-uri 'self'`,
  `form-action 'self'`, `frame-ancestors 'none'`; deploys build only (CI is the test gate)
- Non-engine `app/utils` coverage is gated (aggregate floor plus a per-file learnContent pin,
  sabotage-verified): `myths()` and `glossary()` interpolation is unit-tested and the file
  sits at 100%. A README-integrity test resolves every repo-relative link and image against
  the filesystem and pins the version badge to package.json — the guidelines link had broken
  on two version bumps running; the tests/e2e badges drop their hand-edited counts entirely

### Changed
- One shared money formatter (`formatCents`/`signedCents`) replaces seven local variants;
  drill scoring runs through a shared `useDrillStreak` composable and score header;
  learn/study numbers (H17/6:5/DAS deltas, dealer bust rate, 16vT costs) are computed from
  the engine instead of transcribed; footer version reads from package.json; bottom
  navigation uses real links
- Bet Lab decomposed: the percentile fan chart (`FanChart`) and the closed-form stats panel
  (`RampStatsPanel`) are standalone components; the learn page's prose moved to a content
  module (`utils/learnContent`) parameterized by engine facts — the page is structure, the
  copy is data
- One payout-ratio source: settlement (both round.ts sites) and the EV derivation take
  3:2/6:5 from `blackjackPayoutRatio` in rules.ts instead of three hand-copies of the
  mapping (6/5 divides to the identical double, so every pinned EV chart holds)
- Dependency patch pass: `@nuxt/test-utils` 4.0.0 → 4.0.3 ends the `vitest/environments`
  deprecation spam (14 lines per test run); nuxt 4.4.8, @nuxt/ui 4.10, tailwind 4.3.3,
  vitest 4.1.10 and friends refresh in-range. `@playwright/test`/`playwright-core` are
  **held at an exact 1.60.0**: 1.61 breaks @nuxt/test-utils' e2e fixture build (cssnano's
  lilconfig config search crashes under its module transform — every spec fails in
  beforeAll). Re-test the pin on the next Playwright release

## [0.4.0] — 2026-06-12

### Added (0.4.0 — counting trainer, Bet Lab, presentation polish)
- Counting-trainer expansion: Pair Cancellation drill (read pairs, not cards — cancelling
  pairs are skipped, never summed) and the Full-Deck Countdown benchmark (one card set aside;
  the final count reveals it — self-verifying; best time persisted, correct runs only)
- The Bet Lab (`/lab`, fifth nav item): ramp editor with persistence, instant closed-form
  EV/SD/N₀/risk-of-ruin against an engine-measured TC distribution, on-demand simulation of
  bankroll lifetimes through the real engine in a cancellable web worker, percentile fan chart
- Opt-in table bet hints: with a saved ramp, coaching enabled, counting active, and advanced
  deviations on (never in exam mode), the advisor adds one bet-size line between rounds
- `recordDrillTime` store action (minimum semantics) and additive lifetime-training fields
  `drillTimes`, `betRamp`, `betHintsEnabled`
- Branded SPA loading screen — dark felt-chip boot spinner replaces the white flash while the
  bundle loads
- Round-outcome presentation: large center-felt WIN/LOSE/PUSH/BLACKJACK banner with the signed
  amount, and an advisor recap of every settled round — headline, why, bankroll change, and
  strategy moments in the trainer's voice; exam mode shows the outcome but keeps grading for History
- Learning scaffold: "Learn the Game" README section (sourced history essay, tidbits, variations
  table) and a History tab on the learn page (era timeline, floor variations, tidbits)
- Brand assets: Metaincognita branded og-image (SVG + PNG), og/twitter social meta, README hero
  image and badges
- `docs/METAINCOGNITA-GUIDELINES-v1.0.md` — the suite-wide standard for how every simulator looks,
  works, teaches, and explains (canonical home, pending the metaincognita.com umbrella)
- `start-dev-server.sh` — kills this repo's stale dev servers (by listening-port ownership),
  clears caches, starts fresh

### Fixed (0.4.0)
- Rebet clamps to the current bankroll; over-bankroll bets show a hint instead of silently
  disabling Deal
- Heads-up tables no longer render empty-seat markers
- History/analysis muted text lifted to AA contrast

### Added (0.3.0 — training surfaces)
- Advisor with three intensities (coach / feedback / exam): live recommendation + EV table,
  per-decision grading with mistake cost, deviation-aware at the count (Illustrious 18 + Fab 4,
  advanced toggle), insurance advice, side-bet caution
- Hi-Lo counting: presented-card running count, half-deck true count, self-check (C key),
  shuffle quizzes, count survives mid-round refresh
- History page (per-decision ✓/✗ vs book, cost, RC/TC, expandable EV tables) and Analysis page
  (adherence by category, top mistakes, EV lost vs actual P&L, count accuracy, side-bet ledger,
  bankroll sparkline, bot P&L)
- Learn page: interactive strategy chart generated from the engine (tap any cell for the EV math),
  rules lab with live house-edge deltas, Hi-Lo primer + deviation tables, official side-bet pay
  tables, myths, casino-procedure guide, glossary
- Drills: Strategy Flash (mistake-weighted), Count the Cards (3 speeds × 3 group sizes),
  True-Count Conversion, Deviation Quiz — bests persisted for life
- Study mode hotspots, training nav, pit-boss milestones, myth quips, payout flash, mobile pass
  (bots collapse to status chips), a11y fixes, Playwright E2E suite, Netlify deploy config
- Lifetime training stats under `blackjack-training-v1` (survive leaving the table)

### Changed (0.3.0)
- `Deviation.play` union gains `'surrender'`; `deviationFor` accepts a deviation pool
- Side-bet pay-table constants exported for the learn page

### Added (0.2.0 — playable game)
- Setup screen: five rulebook-cited presets with model-estimate house edges, full custom rules
  editor with engine validation, bot companion picker, bankroll/mode/speed selection
- Playable table: SVG felt with rules-driven arc text, paced casino-procedure dealing or instant
  quick play, chip betting with side-bet circles, insurance/even-money flow, keyboard play
  (H/S/D/P/R, B rebet, Space deal), bot companions acting and talking at the table
- Session persistence (`blackjack-session-v1`): bankroll, capped 500-round history, settings,
  and mid-round snapshots — a refresh restores the exact table (engine snapshot/restore with
  RNG continuity)
- Engine additions: `statefulMulberry32`, `Shoe.snapshot/restore` + `discardCount`,
  `BlackjackGame.snapshot/restore`, `hole-revealed` and `insurance-settled` events

### Added
- Project scaffold (Nuxt 4 family stack, craps-skeleton conventions)
- Pure TypeScript blackjack engine (`app/utils/engine/`): cards/shoe with burn + cut-card
  penetration, rulebook-cited rule presets (MA 205 CMR / Bally's AC / WA / Vegas Strip / single-deck 6:5),
  computed basic-strategy EV engine pinned to canonical charts, Hi-Lo counting with Illustrious 18,
  four side bets with official pay tables (21+3, Lucky Ladies, Match the Dealer, Buster),
  event-emitting round engine, five bot personas
- Statistical simulation test: 200k seeded rounds verify empirical house edge against theory
