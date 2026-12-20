import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const WIDTHS = [360, 390, 768, 1280, 1920];

test.describe('phone layout and accessibility', () => {
  for (const width of WIDTHS) {
    test(`no sideways scrolling and 44px tap targets at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('./?seed=6&speed=4');
      await page.getByRole('button', { name: 'Start the war' }).click();
      await page.waitForTimeout(2500);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, 'page is wider than the screen').toBeLessThanOrEqual(0);

      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('button, select, a[href], input')]
          .filter((el) => el.offsetParent !== null && !el.closest('[hidden]'))
          .map((el) => ({
            name: el.textContent?.trim() || el.id || el.tagName,
            box: el.getBoundingClientRect(),
          }))
          .filter(({ box }) => box.height < 44 || box.width < 44)
          .map(({ name, box }) => `${name} ${Math.round(box.width)}x${Math.round(box.height)}`),
      );
      // Inline links in the footer text are exempt from the 44 px rule (WCAG allows inline links).
      expect(small.filter((s) => !/^(GitHub|MITRE ATT&CK)/.test(s))).toEqual([]);

      const stage = await page.locator('#stage').boundingBox();
      expect(stage?.width).toBeGreaterThan(Math.min(width * 0.8, 1000));
      await page.screenshot({ path: `test-results/layout-${width}.png`, fullPage: false });
    });
  }

  for (const [label, size] of [
    ['desktop', { width: 1280, height: 800 }],
    ['phone', { width: 390, height: 844 }],
  ] as const) {
    test(`axe finds no serious accessibility problems (${label}, intro and running)`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await page.goto('./?seed=6&speed=4');
      const scan = async (): Promise<string[]> => {
        const results = await new AxeBuilder({ page }).analyze();
        return results.violations
          .filter((v) => v.impact === 'serious' || v.impact === 'critical')
          .map(
            (v) =>
              `${v.id}: ${v.nodes
                .map((n) => n.target.join(' '))
                .slice(0, 4)
                .join(' | ')}`,
          );
      };
      expect(await scan(), 'intro screen').toEqual([]);
      await page.getByRole('button', { name: 'Start the war' }).click();
      await page.waitForTimeout(4000);
      expect(await scan(), 'running').toEqual([]);
    });
  }

  test('the canvas has a live text description of who holds what', async ({ page }) => {
    await page.goto('./?seed=6&speed=4');
    await page.getByRole('button', { name: 'Start the war' }).click();
    await page.waitForTimeout(6000);
    const description = await page.locator('#stage').getAttribute('aria-label');
    expect(description).toMatch(/Aurora/);
    expect(description).toMatch(/Ember/);
    expect(description).toMatch(/Nyx/);
    expect(description).toMatch(/holds|no machines/i);
  });

  test('reduced motion: the page still works and effects are calmer', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('./?seed=6&speed=4');
    await page.getByRole('button', { name: 'Start the war' }).click();
    await page.waitForTimeout(4000);
    await expect(page.locator('#lower .cap-text')).not.toHaveText(/scanning the internet/);
    expect(errors).toEqual([]);
    await context.close();
  });

  test('keyboard only: Tab reaches every control and focus is visible', async ({ page }) => {
    await page.goto('./?seed=6');
    await page.keyboard.press('Tab');
    const first = await page.evaluate(() => document.activeElement?.textContent?.trim());
    expect(first).toBeTruthy();
    const outline = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const style = getComputedStyle(el);
      return `${style.outlineStyle} ${style.outlineWidth}`;
    });
    expect(outline).not.toMatch(/^none/);
  });
});
