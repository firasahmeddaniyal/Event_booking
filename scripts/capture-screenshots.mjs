import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';

const FRONTEND_URL = process.env.FRONTEND_URL ?? 'http://localhost:5173';
const OUT_DIR = path.resolve(process.cwd(), process.env.OUT_DIR ?? 'docs/screenshots');

async function launchBrowser() {
  for (const channel of ['chrome', 'msedge']) {
    try {
      return await chromium.launch({ channel, headless: true });
    } catch {
      // Try next browser channel
    }
  }
  return chromium.launch({ headless: true });
}

async function assertNoHorizontalOverflow(page, label) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  if (overflow.scrollWidth > overflow.innerWidth) {
    throw new Error(
      `Horizontal overflow on ${label}: scrollWidth=${overflow.scrollWidth} > innerWidth=${overflow.innerWidth}`,
    );
  }
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const browser = await launchBrowser();
  const pageErrors = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const page = await context.newPage();
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Auth screen (light mode)
    await page.goto(`${FRONTEND_URL}/auth`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: /Sign in to EventPass/i }).waitFor();
    await assertNoHorizontalOverflow(page, 'auth-desktop');
    await page.screenshot({ path: path.join(OUT_DIR, '01-auth-light.png'), fullPage: false });

    // 2. Sign in as Demo Guest
    await page.getByLabel(/^Email$/i).fill('demo@eventpass.dev');
    await page.getByLabel(/^Password$/i).fill('Demo1234!');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await page.getByRole('heading', { name: /Unforgettable moments/i }).waitFor();
    await page.getByText('Midnight Philharmonic Gala').waitFor();
    await page.getByRole('button', { name: 'Dismiss notification' }).first().click().catch(() => {});
    await page.waitForTimeout(300);
    await assertNoHorizontalOverflow(page, 'discover-desktop');
    await page.screenshot({ path: path.join(OUT_DIR, '02-discover-light.png'), fullPage: false });

    // 3. Toggle Dark Mode & capture Discover Dark
    await page.getByRole('button', { name: /Switch to dark mode/i }).click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, '03-discover-dark.png'), fullPage: false });

    // 4. Open Booking Sheet for Aurora Electronic Live, increment stepper, capture
    await page.getByRole('button', { name: /View details for Aurora Electronic Live/i }).click();
    await page.getByRole('dialog').waitFor();
    await page.getByRole('button', { name: /increase tickets/i }).click();
    await page.waitForTimeout(250);
    await page.screenshot({
      path: path.join(OUT_DIR, '04-booking-sheet-dark.png'),
      fullPage: false,
    });

    // 5. Confirm Booking, navigate to My Tickets, capture Light mode Wallet pass, then cancel to restore seats
    await page.getByRole('button', { name: /Confirm Booking/i }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });

    await page.getByRole('button', { name: /Switch to light mode/i }).click();
    await page.getByRole('link', { name: 'My Tickets' }).click();
    await page.getByRole('heading', { name: 'My Tickets' }).waitFor();
    await page.getByText('Aurora Electronic Live').first().waitFor();
    await page
      .getByRole('button', { name: 'Dismiss notification' })
      .first()
      .click()
      .catch(() => {});
    await page.waitForTimeout(300);
    await assertNoHorizontalOverflow(page, 'bookings-desktop');
    await page.screenshot({
      path: path.join(OUT_DIR, '05-my-bookings-light.png'),
      fullPage: false,
    });

    // Cancel the booking so seeded seats remain clean after script completes
    await page
      .getByRole('button', { name: /Cancel booking for Aurora Electronic Live/i })
      .first()
      .click();
    await page.getByRole('button', { name: /Confirm Cancel/i }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });

    // 6. Sign out and sign in as Admin -> capture Admin Console
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByRole('heading', { name: /Sign in to EventPass/i }).waitFor();
    await page.getByLabel(/^Email$/i).fill('admin@eventpass.dev');
    await page.getByLabel(/^Password$/i).fill('AdminPassword123!');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await page.getByRole('link', { name: 'Admin' }).click();
    await page.getByRole('heading', { name: 'Event Console' }).waitFor();
    await page
      .getByRole('button', { name: 'Dismiss notification' })
      .first()
      .click()
      .catch(() => {});
    await page.waitForTimeout(300);
    await assertNoHorizontalOverflow(page, 'admin-desktop');
    await page.screenshot({
      path: path.join(OUT_DIR, '06-admin-console-light.png'),
      fullPage: false,
    });

    // 7. Tablet viewport (768px) Discover check
    await page.getByRole('link', { name: 'Discover' }).click();
    await page.getByRole('heading', { name: /Unforgettable moments/i }).waitFor();
    await page.getByText('Midnight Philharmonic Gala').first().waitFor();
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(250);
    await assertNoHorizontalOverflow(page, 'discover-tablet-768');
    await page.screenshot({
      path: path.join(OUT_DIR, '07-discover-tablet-768.png'),
      fullPage: false,
    });

    // 8. Mobile viewport (375px) Discover check
    await page.setViewportSize({ width: 375, height: 812 });
    await page
      .getByRole('button', { name: 'Dismiss notification' })
      .first()
      .click()
      .catch(() => {});
    await page.waitForTimeout(250);
    await assertNoHorizontalOverflow(page, 'discover-mobile-375');
    await page.screenshot({
      path: path.join(OUT_DIR, '08-discover-mobile-375.png'),
      fullPage: false,
    });

    if (pageErrors.length > 0) {
      throw new Error(`Uncaught page errors observed:\n${pageErrors.join('\n')}`);
    }

    console.log(`Captured 8 screenshots and verified E2E user/admin flows in ${OUT_DIR}`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('Screenshot / E2E capture failed:', err);
  process.exit(1);
});
