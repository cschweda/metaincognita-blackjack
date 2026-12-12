import { nextTick, ref } from 'vue'
import type { Ref } from 'vue'

type FocusTarget = HTMLElement | { $el?: HTMLElement } | null

/** Drill verdict feedback (WCAG 4.1.3): each drill renders ONE persistent sr-only
 *  role="status" region bound to srText — a region that mounts already containing its
 *  message is unreliably announced, so the node persists and only the text changes.
 *  announce() also hands focus to the Next/Again button: the answered button unmounts
 *  with the v-if swap, and without the hand-off focus falls to <body>. clear() hands it back
 *  to the drill's first control when Next/Again unmounts in turn.
 *  Tests asserting focus must mount with `attachTo: document.body` — detached nodes can
 *  never be document.activeElement — and register `onTestFinished(() => w.unmount())` so
 *  cleanup still runs when an assertion throws. */
export function useDrillFeedback(): {
  srText: Ref<string>
  focusEl: Ref<FocusTarget>
  announce: (text: string) => void
  clear: () => void
} {
  const srText = ref('')
  const focusEl = ref<FocusTarget>(null)

  function announce(text: string): void {
    srText.value = text
    void nextTick(() => {
      elementOf(focusEl.value)?.focus?.()
    })
  }

  function elementOf(target: FocusTarget): HTMLElement | null {
    return (target as { $el?: HTMLElement } | null)?.$el ?? (target as HTMLElement | null)
  }

  /**
   * Next/Again is about to unmount with the verdict. If the user is ON it — the keyboard path,
   * since announce() put them there — focus would fall to <body> and every question would start
   * with a walk back through the page. Hand it to the drill's first control instead: whatever
   * carries `data-drill-focus` inside the `data-drill` root. Focus that is somewhere else was
   * put there by the user and is left alone.
   */
  function clear(): void {
    srText.value = ''
    const el = elementOf(focusEl.value)
    if (!el || document.activeElement !== el) return
    const root = el.closest<HTMLElement>('[data-drill]')
    if (!root) return
    void nextTick(() => {
      root.querySelector<HTMLElement>('[data-drill-focus]:not([disabled])')?.focus()
    })
  }

  return { srText, focusEl, announce, clear }
}
