import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Start a war on a fixed seed and wait until the first match has ended (the replay is showing). */
async function playFirstMatch(page: Page, speed = 2): Promise<void> {
  await page.goto(`./?seed=6&speed=${speed}`);
  await page.getByRole('button', { name: 'Start the war' }).click();
  await expect(page.getByRole('button', { name: 'Match report' })).toBeVisible({ timeout: 60_000 });
}

async function serious(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map(
      (v) =>
        `${v.id}: ${v.nodes
          .map((n) => n.target.join(' '))
          .slice(0, 3)
          .join(' | ')}`,
    );
}

test.describe('after-action report', () => {
  test('opens after the replay, pauses the war, exports Markdown and resumes on close', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await playFirstMatch(page);
    await page.getByRole('button', { name: 'Match report' }).click();

    const dialog = page.getByRole('dialog', { name: /After-action report/ });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Season 1, Match 1');
    for (const heading of [
      'Doctrines',
      'Kill chain',
      'Every technique used',
      'Lessons for real defenders',
    ]) {
      await expect(dialog.getByRole('heading', { name: heading })).toBeVisible();
    }
    await expect(dialog.locator('.report-table tbody tr').first()).toBeVisible();
    await expect(dialog.locator('.mitre').first()).toBeVisible();
    await expect(page.locator('#play')).toHaveText('Play'); // opening a report pauses the war

    const download = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Export report (Markdown)' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('cyber-war-arena-report-s1-m1.md');
    const path = await file.path();
    const fs = await import('node:fs/promises');
    const text = await fs.readFile(path, 'utf8');
    expect(text).toContain('# After-action report: Season 1, Match 1');
    expect(text).toMatch(/MITRE T\d{4}/);

    expect(await serious(page), 'report dialog').toEqual([]);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page.locator('#play')).toHaveText('Pause'); // closing resumes the war
  });

  test('the highlights list has a Report button for each finished match', async ({ page }) => {
    test.setTimeout(90_000);
    await playFirstMatch(page, 4);
    const button = page.locator('#hls button.hl-report').first();
    await expect(button).toBeVisible();
    await button.click();
    await expect(page.getByRole('dialog', { name: /After-action report/ })).toBeVisible();
  });
});

test.describe('Learn and Stats pages', () => {
  test('Learn: every technique and defense has a card, with MITRE links, and Back returns', async ({
    page,
  }) => {
    await page.goto('./?seed=6');
    await page
      .getByRole('navigation', { name: 'Pages' })
      .getByRole('link', { name: 'Learn' })
      .click();
    await expect(page.getByRole('heading', { name: 'Learn', level: 2 })).toBeVisible();
    await expect(page.locator('#home')).toBeHidden();
    await expect(page.locator('#controls')).toBeHidden();
    await expect(page.getByRole('heading', { name: 'How the AI thinks' })).toBeVisible();
    // 4 doctrines + 12 techniques + 6 defenses
    await expect(page.locator('.learn-card')).toHaveCount(22);
    const link = page.getByRole('link', { name: /MITRE T1566/ });
    await expect(link).toHaveAttribute('href', 'https://attack.mitre.org/techniques/T1566/');
    await expect(link).toHaveAttribute('rel', /noopener/);
    expect(await serious(page), 'learn page').toEqual([]);

    await page.getByRole('link', { name: '← Back to the war' }).click();
    await expect(page.locator('#home')).toBeVisible();
    await expect(page.locator('#controls')).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Learn', level: 2 })).toBeVisible();
  });

  test('Stats: empty at first, then filled in after a match, and the war pauses meanwhile', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.goto('./?seed=6&speed=4');
    await page.goto('./?seed=6&speed=4#stats');
    await expect(page.locator('#viewContent')).toContainText('No finished matches yet');

    await page.goto('./?seed=6&speed=4');
    await page.getByRole('button', { name: 'Start the war' }).click();
    await expect(page.getByRole('button', { name: 'Match report' })).toBeVisible({
      timeout: 60_000,
    });
    await page
      .getByRole('navigation', { name: 'Pages' })
      .getByRole('link', { name: 'Stats' })
      .click();
    await expect(page.getByRole('heading', { name: 'Stats', level: 2 })).toBeVisible();
    await expect(page.locator('.stat-tile').first()).toBeVisible();
    await expect(page.locator('.stat-tiles')).toContainText('Matches played');
    await expect(page.locator('.heat-table tbody tr')).toHaveCount(3);
    await expect(page.locator('.stat-table tbody tr')).toHaveCount(4);
    expect(await serious(page), 'stats page').toEqual([]);

    await page.getByRole('link', { name: '← Back to the war' }).click();
    await expect(page.locator('#play')).toHaveText('Pause'); // the war resumes
  });
});

test.describe('Settings, share links and step mode', () => {
  test('the seed box starts a new season, and the share link carries that seed', async ({
    page,
  }) => {
    await page.goto('./?speed=8');
    await page.getByRole('button', { name: 'Settings' }).click();
    const dialog = page.getByRole('dialog', { name: 'Settings' });
    await expect(dialog).toBeVisible();

    await dialog.getByLabel('Seed').fill('abc');
    await dialog.getByRole('button', { name: 'Start new season with this seed' }).click();
    await expect(dialog.getByRole('status')).toContainText('whole number');

    await dialog.getByLabel('Seed').fill('777');
    await dialog.getByRole('button', { name: 'Start new season with this seed' }).click();
    await expect(dialog.getByRole('status')).toContainText('seed 777');
    await expect(dialog.getByLabel('Link to this season')).toHaveValue(/\?seed=777&speed=8$/);
    expect(await serious(page), 'settings dialog').toEqual([]);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('the same seed plays the same war: the first winner is identical', async ({ browser }) => {
    test.setTimeout(120_000);
    const winners: string[] = [];
    for (let run = 0; run < 2; run++) {
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto('./?seed=6&speed=8');
      await page.getByRole('button', { name: 'Start the war' }).click();
      const caption = page.locator('#lower .tag', { hasText: 'Match over' });
      await expect(caption).toBeVisible({ timeout: 60_000 });
      winners.push((await page.locator('#lower .cap-text').textContent()) ?? '');
      await context.close();
    }
    expect(winners[0]).toMatch(/won\. Kill chain/);
    expect(winners[1]).toBe(winners[0]);
  });

  test('settings are remembered, and Reset everything wipes them', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto('./?speed=8');
    await page.getByRole('button', { name: 'Start the war' }).click();
    await page.getByRole('button', { name: 'Settings' }).click();
    const dialog = page.getByRole('dialog', { name: 'Settings' });
    await dialog.getByLabel(/Reduced effects/).check();
    await dialog.getByLabel(/Show MITRE/).uncheck();
    await dialog.getByLabel('Sound volume').fill('40');
    await page.keyboard.press('Escape');

    await page.reload();
    await page.getByRole('button', { name: 'Continue the war' }).click();
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(dialog.getByLabel(/Reduced effects/)).toBeChecked();
    await expect(dialog.getByLabel(/Show MITRE/)).not.toBeChecked();
    await expect(dialog.getByLabel('Sound volume')).toHaveValue('40');

    const reset = dialog.locator('#resetAll');
    await reset.click();
    await expect(reset).toHaveText('Click again to erase everything');
    await reset.click();
    await page.waitForURL(/\/cyber-war-arena\/?$/);
    await expect(page.locator('.intro h2')).toContainText('Three AI nations');
    const keys = await page.evaluate(() => Object.keys(window.localStorage));
    expect(keys).toEqual([]);
  });

  test('the Step button pauses a running war and moves it forward one event', async ({ page }) => {
    await page.goto('./?seed=6&speed=1');
    await page.getByRole('button', { name: 'Start the war' }).click();
    await expect(page.locator('#play')).toHaveText('Pause');
    const step = page.getByRole('button', { name: 'Step to the next event' });
    for (let i = 0; i < 12; i++) await step.click();
    await expect(page.locator('#play')).toHaveText('Play');
    await expect(page.locator('#lower .cap-text')).not.toHaveText(/scanning the internet/);
  });
});
