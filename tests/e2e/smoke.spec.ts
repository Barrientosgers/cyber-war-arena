import { expect, test } from '@playwright/test';

// Smoke test: the page loads, shows the intro, draws something on the stage and logs no errors.
// (The full desktop + phone E2E suite with screenshots is added in Phase 6.)
for (const [name, viewport] of [
  ['desktop', { width: 1280, height: 800 }],
  ['phone', { width: 390, height: 844 }],
] as const) {
  test(`stage renders on ${name} without console errors`, async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.setViewportSize(viewport);
    await page.goto('./?seed=6&speed=4');
    await expect(page.getByRole('button', { name: 'Start the war' })).toBeVisible();
    await page.getByRole('button', { name: 'Start the war' }).click();
    await page.waitForTimeout(2500);

    // The canvas has real content: the stage is not a single flat color.
    const distinctColors = await page.evaluate(() => {
      const canvas = document.getElementById('stage') as HTMLCanvasElement;
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const seen = new Set<number>();
      for (let i = 0; i < data.length; i += 4 * 97)
        seen.add((data[i]! << 16) | (data[i + 1]! << 8) | data[i + 2]!);
      return seen.size;
    });
    expect(distinctColors).toBeGreaterThan(50);
    expect(errors).toEqual([]);
  });
}
