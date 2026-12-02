import { test } from '@playwright/test';
import { loadPreset, openFresh, tab } from './helpers';

// Regenerates the README images: npm run screenshots
test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });

test('exit waterfall @screenshots', async ({ page }) => {
  await openFresh(page);
  await loadPreset(page, 'Investor-friendly');
  await tab(page, 'Exit payouts').click();
  await page.locator('.results').screenshot({ path: 'docs/screenshots/exit.png' });
});

test('cap table @screenshots', async ({ page }) => {
  await openFresh(page);
  await page.screenshot({ path: 'docs/screenshots/cap-table.png' });
});

test('dilution @screenshots', async ({ page }) => {
  await openFresh(page);
  await tab(page, 'Dilution').click();
  await page.locator('.results').screenshot({ path: 'docs/screenshots/dilution.png' });
});

test('dark mode @screenshots', async ({ page }) => {
  await openFresh(page);
  await page.getByLabel('Color theme').selectOption('dark');
  await tab(page, 'Dilution').click();
  await page.screenshot({ path: 'docs/screenshots/dark.png' });
});
