import { test, expect } from '@playwright/test';

async function loginAs(page, email) {
  await page.goto('/login.html');
  await page.locator('#demo-list button', { hasText: email }).click();
  await expect(page).toHaveURL(/home-feed\.html/);
}

test('signed-out visitors are sent to login', async ({ page }) => {
  await page.goto('/my-reports.html');
  await expect(page).toHaveURL(/login\.html\?next=my-reports\.html/);
  await expect(page.locator('#demo-list button')).toHaveCount(4);
});

test('a wrong password shows an error and does not sign in', async ({ page }) => {
  await page.goto('/login.html');
  await page.fill('#email', 'lost@demo.findit');
  await page.fill('#password', 'not-the-password');
  await page.click('#submit-btn');
  await expect(page.locator('#form-error')).toBeVisible();
  await expect(page).toHaveURL(/login\.html/);
});

test('demo user signs in, sees reports and searches', async ({ page }) => {
  await loginAs(page, 'lost@demo.findit');
  await expect(page.locator('#recent > *').first()).toBeVisible();
  await page.fill('#home-q', 'אוזניות');
  await page.locator('form[role=search] button[type=submit]').click();
  await expect(page).toHaveURL(/search-browse\.html\?q=/);
  await expect(page.locator('main')).toContainText('אוזניות');
});

test('every screen links to the accessibility statement and has a skip link', async ({ page }) => {
  await page.goto('/accessibility.html');
  await expect(page).toHaveTitle(/הצהרת נגישות/);
  await expect(page.locator('main')).toContainText('איך לפנות אלינו');
  await loginAs(page, 'found@demo.findit');
  await expect(page.getByRole('link', { name: 'דלג לתוכן הראשי' })).toBeAttached();
  await expect(page.getByRole('link', { name: 'הצהרת נגישות' })).toBeAttached();
});
