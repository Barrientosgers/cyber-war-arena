import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// A fake Ollama on localhost:11434, so these tests need no real model.
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

async function fakeOllama(page: Page, options: { models?: string[] } = {}): Promise<string[]> {
  const generateBodies: string[] = [];
  await page.route('http://localhost:11434/**', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (request.url().endsWith('/api/tags')) {
      return route.fulfill({
        headers: CORS,
        json: { models: (options.models ?? ['llama3.2:3b']).map((name) => ({ name })) },
      });
    }
    const body = request.postData() ?? '';
    generateBodies.push(body);
    const isSpeech = body.includes('AI commander');
    return route.fulfill({
      headers: CORS,
      json: {
        response: body.includes('"prompt"')
          ? isSpeech
            ? '"<b>Fake</b> speech from the local model."'
            : 'Fake recap from the local model. It was close.'
          : '',
      },
    });
  });
  return generateBodies;
}

test.describe('Optional local AI narrator (Ollama)', () => {
  test('is off by default: no requests to Ollama, and the setting is unchecked', async ({
    page,
  }) => {
    const requests: string[] = [];
    page.on('request', (r) => {
      if (r.url().includes(':11434')) requests.push(r.url());
    });
    await page.goto('./?speed=8');
    await page.getByRole('button', { name: 'Start the war' }).click();
    await expect(page.locator('#lower .tag', { hasText: 'Match over' })).toBeVisible({
      timeout: 60_000,
    });
    expect(requests).toEqual([]);
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByLabel('Local AI narrator (Ollama)')).not.toBeChecked();
  });

  test('when on, the speech and recap appear as plain text and the game plays on', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await fakeOllama(page);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('./?seed=6&speed=2');
    await page.getByRole('button', { name: 'Settings' }).click();
    const dialog = page.getByRole('dialog', { name: 'Settings' });
    await dialog.getByLabel('Local AI narrator (Ollama)').check();
    await expect(dialog.getByRole('status')).toContainText('Local AI narrator is on');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Start the war' }).click();

    await expect(page.locator('#cmd')).toContainText('Fake speech from the local model.', {
      timeout: 30_000,
    });
    // The markup the "model" sent is shown as nothing but text.
    expect(
      await page
        .locator('#cmd b')
        .filter({ hasText: /^Fake$/ })
        .count(),
    ).toBe(0);
    await expect(page.locator('#lower .tag', { hasText: 'Match over' })).toBeVisible({
      timeout: 90_000,
    });
    await expect(page.locator('#casters')).toContainText('Fake recap from the local model.', {
      timeout: 15_000,
    });
    expect(errors).toEqual([]);
  });

  test('the narrator never changes the war: same seed, same winner with it on or off', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const results: string[] = [];
    for (const narratorOn of [false, true]) {
      const context = await browser.newContext();
      const page = await context.newPage();
      await fakeOllama(page);
      await page.goto('./?seed=6&speed=8');
      if (narratorOn) {
        await page.getByRole('button', { name: 'Settings' }).click();
        const dialog = page.getByRole('dialog', { name: 'Settings' });
        await dialog.getByLabel('Local AI narrator (Ollama)').check();
        await expect(dialog.getByRole('status')).toContainText('is on');
        await page.keyboard.press('Escape');
      }
      await page.getByRole('button', { name: 'Start the war' }).click();
      await expect(page.locator('#lower .tag', { hasText: 'Match over' })).toBeVisible({
        timeout: 60_000,
      });
      results.push((await page.locator('#lower .cap-text').textContent()) ?? '');
      await context.close();
    }
    expect(results[1]).toBe(results[0]);
  });

  test('when Ollama is not reachable, the checkbox explains and the game is unchanged', async ({
    page,
  }) => {
    await page.route('http://localhost:11434/**', (route) => route.abort());
    await page.goto('./?speed=8');
    await page.getByRole('button', { name: 'Settings' }).click();
    const dialog = page.getByRole('dialog', { name: 'Settings' });
    // click(), not check(): on an error the game unchecks the box again right away.
    await dialog.getByLabel('Local AI narrator (Ollama)').click();
    await expect(dialog.getByRole('status')).toContainText('OLLAMA_ORIGINS');
    await expect(dialog.getByLabel('Local AI narrator (Ollama)')).not.toBeChecked();
  });

  test('tells you when the model is not installed', async ({ page }) => {
    await fakeOllama(page, { models: ['something-else'] });
    await page.goto('./?speed=8');
    await page.getByRole('button', { name: 'Settings' }).click();
    const dialog = page.getByRole('dialog', { name: 'Settings' });
    await dialog.getByLabel('Local AI narrator (Ollama)').click();
    await expect(dialog.getByRole('status')).toContainText('ollama pull llama3.2:3b');
  });

  test('stays on after a reload', async ({ page }) => {
    await fakeOllama(page);
    await page.goto('./?speed=8');
    await page.getByRole('button', { name: 'Start the war' }).click();
    await page.getByRole('button', { name: 'Settings' }).click();
    const dialog = page.getByRole('dialog', { name: 'Settings' });
    await dialog.getByLabel('Local AI narrator (Ollama)').check();
    await expect(dialog.getByRole('status')).toContainText('is on');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    await page.reload();
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByLabel('Local AI narrator (Ollama)')).toBeChecked();
  });
});
