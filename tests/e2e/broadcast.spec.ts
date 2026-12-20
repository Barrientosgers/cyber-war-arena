import { expect, test } from '@playwright/test';
import { Engine } from '../../src/sim/engine';

test.describe('broadcast polish', () => {
  test('reloading keeps the season: a "welcome back" screen continues where it stopped', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.goto('./?speed=8');
    await page.getByRole('button', { name: 'Start the war' }).click();
    await expect(page.locator('#matchLabel')).toContainText('Match 2', { timeout: 60_000 });

    await page.reload();
    await expect(page.locator('.intro h2')).toHaveText('Welcome back.');
    await expect(page.locator('.intro')).toContainText('Season 1');
    await page.getByRole('button', { name: 'Continue the war' }).click();
    await expect(page.locator('#matchLabel')).toContainText('Season 1 · Match');
    await expect(page.locator('#matchLabel')).not.toContainText('Match 1 of');
  });

  test('a link with ?seed= is a fresh repeatable run and leaves the saved season alone', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.goto('./?speed=8');
    await page.getByRole('button', { name: 'Start the war' }).click();
    await expect(page.locator('#matchLabel')).toContainText('Match 2', { timeout: 60_000 });
    const savedSeed = (): Promise<number | null> =>
      page.evaluate(() => {
        const text = window.localStorage.getItem('cyber-war-arena:save');
        return text ? (JSON.parse(text) as { game: { seed: number } }).game.seed : null;
      });
    const before = await savedSeed();
    expect(before).not.toBeNull();

    // Leaving the page saves the first game one last time (that is expected).
    await page.goto('./?seed=6');
    await expect(page.locator('.intro h2')).toContainText('Three AI nations');
    await page.getByRole('button', { name: 'Start the war' }).click();
    await expect(page.locator('#matchLabel')).toContainText('Match 1 of');
    await page.waitForTimeout(500);
    expect(await savedSeed()).toBe(before);
  });

  test('New season replaces the saved game with a fresh one', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto('./?speed=8');
    await page.getByRole('button', { name: 'Start the war' }).click();
    await expect(page.locator('#matchLabel')).toContainText('Match 2', { timeout: 60_000 });
    await page.getByRole('button', { name: 'New season' }).click();
    await page.reload();
    // The old season (match 2) is gone: the new one saved itself at its first match start.
    await expect(page.locator('.intro')).toContainText('Match 1 of');
  });

  test('the kill chain replay has a Skip button that starts the next match', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto('./?seed=6&speed=2');
    await page.getByRole('button', { name: 'Start the war' }).click();
    const skip = page.getByRole('button', { name: 'Skip replay' });
    await expect(skip).toBeVisible({ timeout: 60_000 });
    await skip.click();
    await expect(page.locator('#matchLabel')).toContainText('Match 2');
    await expect(skip).toBeHidden();
  });

  test('the season champion screen appears and Continue starts the next season', async ({
    page,
  }) => {
    // Build a game that is exactly at the end of a season, and hand it to the page as a save.
    const engine = new Engine({ seed: 6 });
    engine.begin();
    for (let match = 0; match < 7; match++) {
      engine.runMatch(2000);
      engine.skipIntermission();
    }
    expect(engine.state.phase).toBe('champion');
    const save = JSON.stringify({
      version: 1,
      game: engine.state,
      prefs: { speed: 0.5, sound: false, volume: 1 },
    });
    await page.addInitScript((value) => {
      window.localStorage.setItem('cyber-war-arena:save', value);
    }, save);

    await page.goto('./');
    await page.getByRole('button', { name: 'Continue the war' }).click();
    const screen = page.locator('.champion-screen');
    await expect(screen).toBeVisible();
    await expect(screen).toContainText('Season 1 champions');
    await screen.getByRole('button', { name: 'Continue' }).click();
    await expect(screen).toBeHidden();
    await expect(page.locator('#matchLabel')).toContainText('Season 2');
  });

  test('sound can be toggled on without errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto('./?seed=6&speed=4');
    await page.getByRole('button', { name: 'Start the war' }).click();
    await page.locator('#sound').click();
    await expect(page.locator('#sound')).toHaveText('Sound on');
    await page.waitForTimeout(3000);
    expect(errors).toEqual([]);
  });
});
