import { onMounted, watch } from 'vue'
import { play } from '../utils/casinoAudio'

const MIN_GAP_MS = 100

/**
 * The drills' three sounds: cards coming up, a right answer and a wrong one.
 * `right` is undefined until the answer has been graded. `cards` is what is face up, or nothing
 * in a drill that shows no cards.
 */
export function useDrillSounds(right: () => boolean | undefined, cards?: () => unknown): void {
  let last = -Infinity
  // once the drill is on screen: the question it opens with is not a card being dealt
  onMounted(() => {
    watch(right, (v) => {
      if (v !== undefined) play(v ? 'win' : 'lose')
    })
    if (!cards) return
    watch(cards, (v) => {
      if (Array.isArray(v) && v.length === 0) return
      // holding Space races through the deck: let it riffle, not rattle
      const now = performance.now()
      if (now - last < MIN_GAP_MS) return
      last = now
      play('card')
    })
  })
}
