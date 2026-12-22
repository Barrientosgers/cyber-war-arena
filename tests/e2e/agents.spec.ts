import { expect, test } from '@playwright/test';

test.describe('Rookie and Veteran agents', () => {
  test('Settings switches to Veteran agents, shows a tag, and the share link carries agents=veteran', async ({
    page,
  }) => {
    await page.goto('./?speed=8');
    await expect(page.locator('#agentTag')).toBeHidden();
    await page.getByRole('button', { name: 'Settings' }).click();
    const dialog = page.getByRole('dialog', { name: 'Settings' });
    await dialog.getByLabel('Agents').selectOption('veteran');
    await expect(dialog.getByRole('status')).toContainText('Veteran agents', { timeout: 10_000 });
    await expect(dialog.getByLabel('Link to this season')).toHaveValue(/&agents=veteran$/);
    await page.keyboard.press('Escape');
    await expect(page.locator('#agentTag')).toHaveText('Veteran agents');

    // And back again.
    await page.getByRole('button', { name: 'Settings' }).click();
    await dialog.getByLabel('Agents').selectOption('rookie');
    await expect(dialog.getByRole('status')).toContainText('Rookie agents');
    await expect(dialog.getByLabel('Link to this season')).not.toHaveValue(/agents=veteran/);
    await page.keyboard.press('Escape');
    await expect(page.locator('#agentTag')).toBeHidden();
  });

  test('a ?agents=veteran link plays with Veterans, and the same link plays the same war', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const results: string[] = [];
    for (let run = 0; run < 2; run++) {
      const context = await browser.newContext();
      const page = await context.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.goto('./?seed=6&speed=8&agents=veteran');
      await expect(page.locator('#agentTag')).toHaveText('Veteran agents');
      await page.getByRole('button', { name: 'Start the war' }).click();
      await expect(page.locator('#lower .tag', { hasText: 'Match over' })).toBeVisible({
        timeout: 60_000,
      });
      results.push((await page.locator('#lower .cap-text').textContent()) ?? '');
      expect(errors).toEqual([]);
      await context.close();
    }
    expect(results[0]).toMatch(/won\. Kill chain/);
    expect(results[1]).toBe(results[0]);
  });

  test('the Veteran choice is remembered after a reload', async ({ page }) => {
    await page.goto('./?speed=8');
    await page.getByRole('button', { name: 'Start the war' }).click();
    await page.getByRole('button', { name: 'Settings' }).click();
    const dialog = page.getByRole('dialog', { name: 'Settings' });
    await dialog.getByLabel('Agents').selectOption('veteran');
    // Wait for the FINISHED message. The first message ("Loading the Veteran agents...") also
    // contains "Veteran agents", and reloading before the switch is saved would lose the choice.
    await expect(dialog.getByRole('status')).toContainText('New season started with Veteran', {
      timeout: 10_000,
    });
    await page.keyboard.press('Escape');
    await page.reload();
    await expect(page.locator('#agentTag')).toHaveText('Veteran agents');
  });

  test('if the model file is missing the game falls back to Rookies and says so', async ({
    page,
  }) => {
    await page.route('**/models/veteran-agents.json', (route) => route.fulfill({ status: 404 }));
    await page.goto('./?seed=6&agents=veteran');
    await expect(page.locator('#agentTag')).toContainText('could not be loaded');
    await page.getByRole('button', { name: 'Start the war' }).click();
    await expect(page.locator('#play')).toHaveText('Pause');
  });
});
