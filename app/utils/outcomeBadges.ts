export const OUTCOME_BADGE: Record<string, { text: string, cls: string }> = {
  win: { text: 'WIN', cls: 'bg-emerald-700 text-emerald-100' },
  blackjack: { text: 'BLACKJACK', cls: 'bg-[var(--accent-gold)] text-black' },
  lose: { text: 'LOSE', cls: 'bg-red-900 text-red-200' },
  push: { text: 'PUSH', cls: 'bg-neutral-700 text-neutral-200' },
  surrender: { text: 'SURRENDER', cls: 'bg-neutral-800 text-neutral-300' }
}

/** Side wagers in layout order, with the name each one settles under (SideBetResult.name). */
export const SIDE_BET_NAMES: ReadonlyArray<{ id: 'twentyOnePlusThree' | 'luckyLadies' | 'matchTheDealer' | 'buster', name: string }> = [
  { id: 'twentyOnePlusThree', name: '21+3' },
  { id: 'luckyLadies', name: 'Lucky Ladies' },
  { id: 'matchTheDealer', name: 'Match the Dealer' },
  { id: 'buster', name: 'Buster' }
]

const SIDE_LABELS: Record<string, string> = {
  'none': 'no win',
  'qh-pair-dealer-bj': 'queen of hearts pair with a dealer blackjack',
  'qh-pair': 'queen of hearts pair',
  'two-suited': 'two suited matches',
  'suited-plus-unsuited': 'one suited and one unsuited match',
  'one-suited': 'one suited match',
  'two-unsuited': 'two unsuited matches',
  'one-unsuited': 'one unsuited match'
}

/** A side bet's engine label as a person reads it: 'bust-4-cards' → '4-card bust'. */
export function sideBetOutcomeText(label: string): string {
  const bust = /^bust-(\d\+?)-cards$/.exec(label)
  if (bust) return `${bust[1]}-card bust`
  return SIDE_LABELS[label] ?? label.replace(/-/g, ' ')
}

/**
 * A call-out about one seat's hand, with the seat named: 'Bust' → 'Bea: Bust', 'You: Bust'.
 * These lines are shown beside the dealer's own total, where an unnamed "Bust" reads as the
 * dealer's — and with companions at the table it usually is not even the player's.
 */
export function namedCallout(text: string, who: string | null): string {
  return who ? `${who}: ${text}` : text
}
