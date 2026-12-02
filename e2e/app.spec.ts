import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { founderTakeHome, loadPreset, openFresh, setExitValue, tab } from './helpers';

test.describe('cap table', () => {
  test('opens on the default scenario at the latest round', async ({ page }) => {
    await openFresh(page);
    await expect(page.getByRole('tab', { name: 'Series A', selected: true })).toBeVisible();
    await expect(page.locator('tfoot')).toContainText('100%');
  });

  test('adding and deleting a round updates the stages', async ({ page }) => {
    await openFresh(page);
    const pills = page.locator('.pills .pill');
    await expect(pills).toHaveCount(4); // Founding, SAFE, Seed, Series A

    await page.getByRole('button', { name: '+ Add priced round' }).click();
    await expect(pills).toHaveCount(5);
    await expect(pills.last()).toHaveText('Series B');

    await page.getByRole('button', { name: 'Delete Series B' }).click();
    await expect(pills).toHaveCount(4);
  });

  test('shows a clear error for an invalid SAFE and recovers when fixed', async ({ page }) => {
    await openFresh(page);
    const safeCard = page.locator('.card.round.safe').first();
    const cap = safeCard.getByLabel('Post-money cap');

    await cap.fill('400K'); // below the $500K investment
    await expect(page.getByRole('alert')).toContainText('cap must be larger than the investment');
    await expect(safeCard).toHaveClass(/has-error/);

    await cap.fill('6M');
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});

test.describe('exit waterfall', () => {
  // Solo founder: 8M shares; Series A $8M at $32M pre with a 15% pool.
  // Post: founder 65%, pool 15%, investor 20% (1x non-participating).
  test('pays the preference first in a small exit', async ({ page }) => {
    await openFresh(page);
    await loadPreset(page, 'Solo founder');
    await tab(page, 'Exit payouts').click();
    await setExitValue(page, '20M');
    // Investor takes $8M back (beats 20% x $20M = $4M); founder gets 65/80 of the remaining $12M.
    await expect(founderTakeHome(page)).toHaveText('$9.75M');
    await expect(page.locator('tr', { hasText: 'Series A lead' })).toContainText('Takes $8M pref');
  });

  test('investor converts in a big exit and everyone splits by ownership', async ({ page }) => {
    await openFresh(page);
    await loadPreset(page, 'Solo founder');
    await tab(page, 'Exit payouts').click();
    await setExitValue(page, '200M');
    await expect(founderTakeHome(page)).toHaveText('$130M'); // 65% of $200M
    await expect(page.locator('tr', { hasText: 'Series A lead' })).toContainText('Converted to common');
  });

  test('investor-friendly terms cost the founders money', async ({ page }) => {
    await openFresh(page);
    await loadPreset(page, 'Investor-friendly');
    await tab(page, 'Exit payouts').click();
    await expect(page.locator('.exit-controls').getByLabel('Exit value')).toHaveValue('40M');
    await expect(page.locator('tr', { hasText: 'Series A lead' })).toContainText('Pref + participates');
    const cost = page.locator('.tile', { hasText: 'Cost of preferences' }).locator('.tile-value');
    await expect(cost).not.toHaveText('$0');
  });
});

test.describe('share links', () => {
  test('a copied link reproduces the scenario and sale price in a fresh browser', async ({ page, browser }) => {
    await openFresh(page);
    await page.getByLabel('Founder 1 name').fill('Riley (CEO)');
    await tab(page, 'Exit payouts').click();
    await setExitValue(page, '75M');
    const takeHome = await founderTakeHome(page).textContent();
    const url = page.url();
    expect(url).toContain('#s=');

    // New context = no shared localStorage, so only the URL can carry the state.
    const other = await browser.newContext();
    const page2 = await other.newPage();
    await page2.goto(url);
    await expect(page2.getByLabel('Founder 1 name')).toHaveValue('Riley (CEO)');
    await tab(page2, 'Exit payouts').click();
    await expect(page2.locator('.exit-controls').getByLabel('Exit value')).toHaveValue('75M');
    await expect(founderTakeHome(page2)).toHaveText(takeHome!);
    await other.close();
  });

  test('a corrupted link falls back to the default scenario instead of crashing', async ({ page }) => {
    await openFresh(page, '/#s=not-a-real-scenario');
    await expect(page.locator('.pills .pill')).toHaveCount(4);
  });
});

test.describe('layout and accessibility', () => {
  test('the whole page scrolls; no panel traps the scroll (regression)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await openFresh(page);
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '+ Add priced round' }).click();
    const trapped = await page.locator('.editor').evaluate((el) => el.scrollHeight > el.clientHeight + 1);
    expect(trapped).toBe(false);
    await page.getByRole('button', { name: '+ Add SAFE' }).scrollIntoViewIfNeeded();
    await expect(page.getByRole('button', { name: '+ Add SAFE' })).toBeInViewport();
  });

  test('uses the full width of a large screen (regression)', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await openFresh(page);
    const width = await page.locator('.app').evaluate((el) => el.getBoundingClientRect().width);
    expect(width).toBeGreaterThan(1850);
  });

  test('fits a phone screen without sideways scrolling @mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openFresh(page);
    for (const name of ['Cap table', 'Dilution', 'Exit payouts', 'Learn']) {
      await tab(page, name).click();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `horizontal overflow on ${name}`).toBeLessThanOrEqual(0);
    }
  });

  test('tabs work from the keyboard', async ({ page }) => {
    await openFresh(page);
    await tab(page, 'Cap table').focus();
    await page.keyboard.press('ArrowRight');
    await expect(tab(page, 'Dilution')).toBeFocused();
    await expect(tab(page, 'Dilution')).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('End');
    await expect(tab(page, 'Learn')).toBeFocused();
    await page.keyboard.press('ArrowRight'); // wraps
    await expect(tab(page, 'Cap table')).toBeFocused();
  });

  test('dark theme choice survives a reload', async ({ page }) => {
    await openFresh(page);
    await page.getByLabel('Color theme').selectOption('dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  for (const view of ['Cap table', 'Dilution', 'Exit payouts', 'Learn']) {
    for (const theme of ['light', 'dark'] as const) {
      test(`no serious accessibility violations: ${view} (${theme})`, async ({ page }) => {
        await openFresh(page);
        await page.getByLabel('Color theme').selectOption(theme);
        await tab(page, view).click();
        const results = await new AxeBuilder({ page }).analyze();
        const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
        expect(serious.map((v) => `${v.id}: ${v.help} (${v.nodes.length} nodes)`)).toEqual([]);
      });
    }
  }
});
