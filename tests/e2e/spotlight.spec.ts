import { expect, test } from '@playwright/test';

test.describe('Spotlight / follow mode', () => {
  test('following a nation filters the command channel, and clicking again goes back to all', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('./?seed=6&speed=4');
    await page.getByRole('button', { name: 'Start the war' }).click();

    const emberButton = page.getByRole('button', { name: /^Follow Ember/ });
    await expect(emberButton).toHaveAttribute('aria-pressed', 'false');
    await emberButton.click();

    const stop = page.getByRole('button', { name: 'Stop following Ember' });
    await expect(stop).toHaveAttribute('aria-pressed', 'true');
    await expect(stop).toHaveText('Following');
    await expect(page.locator('#cmd .follow-note').first()).toContainText('Following Ember');

    // Wait for a few thoughts, then check only Ember is speaking.
    await expect(page.locator('#cmd .cmd').first()).toBeVisible({ timeout: 30_000 });
    const speakers = await page.locator('#cmd .cmd b').allTextContents();
    expect(speakers.length).toBeGreaterThan(0);
    expect(new Set(speakers)).toEqual(new Set(['Ember:']));

    // Following a different nation switches; clicking the same one again stops following.
    await page.getByRole('button', { name: /^Follow Nyx/ }).click();
    await expect(page.getByRole('button', { name: 'Stop following Nyx' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByRole('button', { name: /^Follow Ember/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await page.getByRole('button', { name: 'Stop following Nyx' }).click();
    await expect(page.locator('#cmd .follow-note')).toHaveCount(0);
    await expect
      .poll(async () => new Set(await page.locator('#cmd .cmd b').allTextContents()).size, {
        timeout: 30_000,
      })
      .toBeGreaterThan(1);
    expect(errors).toEqual([]);
  });

  test('the war itself is unchanged by following (same seed, same winner)', async ({ browser }) => {
    test.setTimeout(120_000);
    const results: string[] = [];
    for (const follow of [false, true]) {
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto('./?seed=6&speed=8');
      if (follow) await page.getByRole('button', { name: /^Follow Nyx/ }).click();
      await page.getByRole('button', { name: 'Start the war' }).click();
      await expect(page.locator('#lower .tag', { hasText: 'Match over' })).toBeVisible({
        timeout: 60_000,
      });
      results.push((await page.locator('#lower .cap-text').textContent()) ?? '');
      await context.close();
    }
    expect(results[1]).toBe(results[0]);
  });
});
