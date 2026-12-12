import { expect, test } from '@nuxt/test-utils/playwright'
import { betAndDeal, declineInsuranceIfOffered, newSession, standUntilComplete } from './helpers'

test('a mid-round reload restores the exact table', async ({ page, goto }) => {
  await newSession(page, goto, { seed: 7 })
  await betAndDeal(page)
  await declineInsuranceIfOffered(page)
  await expect(page.getByTestId('act-stand')).toBeEnabled()
  const cardsBefore = await page.locator('[data-testid="seat-3"] .card-perspective').count()

  await page.reload()
  await expect(page.locator('main')).toContainText('Table restored', { timeout: 15_000 })
  await expect(page.locator('[data-testid="seat-3"] .card-perspective')).toHaveCount(cardsBefore)
  await standUntilComplete(page)
})

test('a between-rounds reload restores the table and lets play continue', async ({ page, goto }) => {
  await newSession(page, goto, { seed: 7 })
  await betAndDeal(page)
  await declineInsuranceIfOffered(page)
  await standUntilComplete(page)

  await page.reload()
  await expect(page.locator('main')).toContainText('Table restored', { timeout: 15_000 })
  await expect(page.getByTestId('deal')).toBeVisible()

  await betAndDeal(page)
  await declineInsuranceIfOffered(page)
  await standUntilComplete(page)
})

// The two below reload while the felt is still catching up with the engine (casino pace). The
// player's input is saved with the table and replayed, so the round carries on from where the
// ENGINE was — it used to go back to the last save, with the input lost.

test('a reload during the opening deal does not hand the deal back', async ({ page, goto }) => {
  await newSession(page, goto, { seed: 7, quick: false })
  await betAndDeal(page)
  await page.reload() // the cards are still coming out
  await expect(page.locator('main')).toContainText('Table restored', { timeout: 15_000 })
  // the bet is down and the hand is dealt: this is the round that was interrupted
  const seat = page.locator('[data-testid="seat-3"]')
  await expect(seat.getByLabel('Bet $25')).toBeVisible()
  await expect(seat.getByRole('img', { name: / of / })).toHaveCount(2)
  await expect(page.getByTestId('deal')).toBeHidden()
  await declineInsuranceIfOffered(page)
  await standUntilComplete(page)
})

test('a reload right after a play does not ask for it again, or grade it twice', async ({ page, goto }) => {
  await newSession(page, goto, { seed: 7, quick: false })
  await betAndDeal(page)
  await declineInsuranceIfOffered(page)
  await expect(page.getByTestId('act-hit')).toBeEnabled({ timeout: 15_000 })
  const seat = page.locator('[data-testid="seat-3"]')
  const before = await seat.getByRole('img', { name: / of / }).count()

  await page.getByTestId('act-hit').click()
  await page.reload() // before the card has been shown
  await expect(page.locator('main')).toContainText('Table restored', { timeout: 15_000 })
  await expect(seat.getByRole('img', { name: / of / })).toHaveCount(before + 1)
  const graded = await page.evaluate(() => {
    const t = JSON.parse(localStorage.getItem('blackjack-training-v1') ?? '{}')
    return Object.values(t.adherence as Record<string, { decisions: number }>)
      .reduce((n, b) => n + b.decisions, 0)
  })
  expect(graded).toBe(1)
})
