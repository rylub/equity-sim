import { expect, type Page } from '@playwright/test';

/** Start every test from a clean slate: no saved scenario or theme from an earlier test. */
export async function openFresh(page: Page, path = '/') {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.goto(path);
  await expect(page.getByRole('heading', { name: 'Equity Sim' })).toBeVisible();
}

export async function loadPreset(page: Page, name: string) {
  const select = page.getByLabel('Load an example scenario');
  const value = await select.locator('option', { hasText: name }).getAttribute('value');
  await select.selectOption(value!);
}

export const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });

export async function setExitValue(page: Page, text: string) {
  const input = page.locator('.exit-controls').getByLabel('Exit value');
  await input.fill(text);
  await input.blur();
}

export const founderTakeHome = (page: Page) => page.locator('.tile.hero .tile-value');
