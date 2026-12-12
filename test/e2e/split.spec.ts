import { expect, test } from '@nuxt/test-utils/playwright'
import { SEEDS } from './seeds'
import { betAndDeal, declineInsuranceIfOffered, newSession, standUntilComplete } from './helpers'

test('splitting 8,8 produces two played hands', async ({ page, goto }) => {
  await newSession(page, goto, { seed: SEEDS.PAIR })
  await betAndDeal(page)
  await declineInsuranceIfOffered(page)
  await page.getByTestId('act-split').click()
  // After split: two separate chip stacks appear (one per hand) and the hero still has an action
  const seat = page.locator('[data-testid="seat-3"]')
  await expect(seat.getByLabel(/^Bet \$/)).toHaveCount(2, { timeout: 10_000 })
  // Counting chip stacks alone let the felt drop each hand's original 8: the first hand shows its
  // 8 and the card dealt to it, the second its 8 — three cards, two of them eights
  await expect(seat.getByRole('img', { name: /^8 of / })).toHaveCount(2)
  await standUntilComplete(page)
  // both hands finish with at least their two cards, the eights still among them
  await expect(seat.getByRole('img', { name: /^8 of / })).toHaveCount(2)
  expect(await seat.getByRole('img', { name: / of / }).count()).toBeGreaterThanOrEqual(4)
})

test('resplitting forms a third hand', async ({ page, goto }) => {
  await newSession(page, goto, { seed: SEEDS.RESPLIT })
  await betAndDeal(page)
  await declineInsuranceIfOffered(page)
  await page.getByTestId('act-split').click()
  await page.getByTestId('act-split').click()
  // After two splits: three separate chip stacks appear
  await expect(page.locator('[data-testid="seat-3"]').getByLabel(/^Bet \$/)).toHaveCount(3, { timeout: 10_000 })
  await standUntilComplete(page)
})

test('split aces take exactly one card each and the round resolves', async ({ page, goto }) => {
  await newSession(page, goto, { seed: SEEDS.ACES })
  await betAndDeal(page)
  await declineInsuranceIfOffered(page)
  await page.getByTestId('act-split').click()
  // Aces are one-card: both hands auto-complete, dealer plays out, betting controls return
  await expect(page.getByTestId('deal')).toBeVisible()
  // Two resolved hands visible with their chip stacks
  const seat = page.locator('[data-testid="seat-3"]')
  await expect(seat.getByLabel(/^Bet \$/)).toHaveCount(2)
  // each ace keeps its place beside the one card it drew
  await expect(seat.getByRole('img', { name: /^Ace of / })).toHaveCount(2)
  await expect(seat.getByRole('img', { name: / of / })).toHaveCount(4)
})
