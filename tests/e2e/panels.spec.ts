import { expect, test } from '@playwright/test';

test.describe('UI panels', () => {
  test('keyboard shortcuts: Space, + / -, M and S', async ({ page }) => {
    await page.goto('./?seed=6&speed=1');
    await page.getByRole('button', { name: 'Start the war' }).click();
    const play = page.locator('#play');
    await expect(play).toHaveText('Pause');

    await page.locator('body').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('Space');
    await expect(play).toHaveText('Play');
    await page.keyboard.press('Space');
    await expect(play).toHaveText('Pause');

    await page.keyboard.press('+');
    await expect(page.locator('#speed')).toHaveValue('2');
    await page.keyboard.press('-');
    await page.keyboard.press('-');
    await expect(page.locator('#speed')).toHaveValue('0.5');

    await expect(page.locator('#sound')).toHaveText('Sound off');
    await page.keyboard.press('m');
    await expect(page.locator('#sound')).toHaveText('Sound on');

    // S pauses and steps the sim to the next event. One step is under a second of sim time, so
    // press it several times and the match clock must have moved on.
    await page.keyboard.press('Space'); // pause first
    await expect(play).toHaveText('Play');
    const before = await page.locator('#clock').textContent();
    for (let i = 0; i < 12; i++) await page.keyboard.press('s');
    await page.waitForTimeout(500);
    expect(await page.locator('#clock').textContent()).not.toBe(before);
    await expect(play).toHaveText('Play'); // stepping keeps the game paused
  });

  test('prediction: pick a winner early in the match', async ({ page }) => {
    await page.goto('./?seed=6&speed=1');
    await page.getByRole('button', { name: 'Start the war' }).click();
    const pick = page.getByRole('button', { name: /Pick Ember to win/ });
    await expect(pick).toBeVisible();
    await pick.click();
    await expect(pick).toHaveText('Your pick');
  });

  test('a full season can be watched start to finish with every panel updating', async ({
    page,
  }) => {
    test.setTimeout(170_000);
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));

    await page.goto('./?seed=6&speed=8');
    await page.getByRole('button', { name: 'Start the war' }).click();

    // While the season runs, the live panels fill up.
    await expect(page.locator('#casters .cast').first()).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('#cmd .cmd').first()).toBeVisible();
    await expect(page.locator('#hls .hl').first()).toBeVisible({ timeout: 40_000 });
    await expect(page.locator('#lower .cap-text')).not.toHaveText(/scanning the internet/);
    await expect(page.locator('#warRooms .card')).toHaveCount(3);

    // After 7 matches a champion is crowned and a new season begins.
    await expect(page.locator('#champs .hl').first()).toContainText('Season 1:', {
      timeout: 140_000,
    });
    await expect(page.locator('#matchLabel')).toContainText('Season 2');

    const totalWins = await page.locator('.wins').allTextContents();
    expect(totalWins.length).toBe(3);
    expect(errors).toEqual([]);
  });
});
