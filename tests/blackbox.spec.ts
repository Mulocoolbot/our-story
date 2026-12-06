import { expect, test, type Page } from '@playwright/test';

interface ErrorCollectors {
  consoleErrors: string[];
  pageErrors: string[];
  failedResponses: string[];
}

function attachErrorCollectors(page: Page): ErrorCollectors {
  const collectors: ErrorCollectors = {
    consoleErrors: [],
    pageErrors: [],
    failedResponses: [],
  };

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      collectors.consoleErrors.push(msg.text());
    }
  });

  page.on('pageerror', (err) => {
    collectors.pageErrors.push(err.message);
  });

  page.on('response', (res) => {
    if (res.status() >= 400) {
      collectors.failedResponses.push(`${res.status()} ${res.url()}`);
    }
  });

  return collectors;
}

function assertNoRuntimeErrors(collectors: ErrorCollectors) {
  expect(
    collectors.consoleErrors,
    `Unexpected console.error: ${collectors.consoleErrors.join(' | ')}`
  ).toEqual([]);
  expect(
    collectors.pageErrors,
    `Unexpected pageerror: ${collectors.pageErrors.join(' | ')}`
  ).toEqual([]);
  expect(
    collectors.failedResponses,
    `Unexpected HTTP >= 400 responses: ${collectors.failedResponses.join(' | ')}`
  ).toEqual([]);
}

async function enterExhibition(page: Page) {
  const enterButton = page.getByRole('button', { name: /Enter Exhibition/i });
  await expect(enterButton).toBeVisible();
  await enterButton.click();
  await expect(
    page.locator('section[aria-label="Exhibition Entrance"]')
  ).toBeHidden();
  await expect(page.getByText('OUR STORY', { exact: true })).toBeVisible();
}

test.describe('Our Story — Sprint 0 Black-Box Suite', () => {
  test('TC-01: Clean Boot & Zero Errors', async ({ page }) => {
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });
    await expect(page.locator('canvas')).toBeVisible();
    await expect(
      page.locator('section[aria-label="Exhibition Entrance"]')
    ).toBeVisible();

    await page.waitForTimeout(800);
    assertNoRuntimeErrors(errors);
  });

  test('TC-02: Entry Overlay & Audio Unlock', async ({ page }) => {
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });
    const overlay = page.locator('section[aria-label="Exhibition Entrance"]');
    await expect(overlay).toBeVisible();

    await page.getByRole('button', { name: /Enter Exhibition/i }).click();

    await expect(overlay).toBeHidden();
    await expect(page.getByText('OUR STORY', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /audio galeri/i })).toContainText(
      'SOUND ON'
    );

    await page.waitForTimeout(500);
    assertNoRuntimeErrors(errors);
  });

  test('TC-03: WebGL Canvas Health', async ({ page }) => {
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });
    await enterExhibition(page);

    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();

    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThan(0);
    expect(box!.height).toBeGreaterThan(0);

    const bufferDims = await canvas.evaluate((el) => ({
      width: (el as HTMLCanvasElement).width,
      height: (el as HTMLCanvasElement).height,
    }));
    expect(bufferDims.width).toBeGreaterThan(0);
    expect(bufferDims.height).toBeGreaterThan(0);

    await expect(
      page.getByText('WebGL Context Interrupted')
    ).toHaveCount(0);
    assertNoRuntimeErrors(errors);
  });

  test('TC-04: Scroll Progression & Room Switch', async ({ page }) => {
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });
    await enterExhibition(page);

    await expect(page.getByText(/ROOM 00 \/ 01 — PROLOGUE FOYER/)).toBeVisible();

    const scrollPrompt = page.getByText('SCROLL TO WALK', { exact: true });
    await expect(scrollPrompt).toHaveCSS('opacity', '1');

    const progressBar = page.getByRole('progressbar', {
      name: /Progres perjalanan galeri/i,
    });
    const initialProgress = Number(
      await progressBar.getAttribute('aria-valuenow')
    );
    expect(initialProgress).toBe(0);

    for (let i = 0; i < 8; i++) {
      await page.mouse.wheel(0, 450);
      await page.waitForTimeout(180);
    }

    await expect(
      page.getByText(/ROOM 01 \/ 01 — SAMPLE EXHIBITION WING/)
    ).toBeVisible();

    const updatedProgress = Number(
      await progressBar.getAttribute('aria-valuenow')
    );
    expect(updatedProgress).toBeGreaterThanOrEqual(60);
    await expect(scrollPrompt).toHaveCSS('opacity', '0');

    assertNoRuntimeErrors(errors);
  });

  test('TC-05: Focus Inspect Mode', async ({ page }) => {
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });
    await enterExhibition(page);

    // Navigate smoothly to ~55% where Exhibit 01 (West Wall Frame) faces the camera
    const maxScroll = await page.evaluate(
      () => document.documentElement.scrollHeight - window.innerHeight
    );
    await page.mouse.wheel(0, Math.round(maxScroll * 0.55));

    const progressBar = page.getByRole('progressbar', {
      name: /Progres perjalanan galeri/i,
    });
    await expect
      .poll(async () => Number(await progressBar.getAttribute('aria-valuenow')))
      .toBeGreaterThanOrEqual(52);

    // Allow CameraRig damping to settle on Exhibit 01
    await page.waitForTimeout(1600);

    const canvas = page.locator('canvas');
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();

    const centerX = box!.x + box!.width / 2;
    const centerY = box!.y + box!.height / 2;

    let attempt = 0;
    await expect
      .poll(async () => {
        attempt += 1;
        await page.mouse.move(centerX + (attempt % 2) * 2, centerY);
        return page.evaluate(() => document.body.style.cursor);
      })
      .toBe('pointer');

    await page.mouse.click(centerX, centerY);

    const drawer = page.locator('aside[role="dialog"]');
    await expect(drawer).toBeVisible();
    await expect(drawer).toContainText('SLOT 01 — AWAITING MEMORY');
    await expect(drawer).toContainText('RM-01 / SLOT 01');

    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();

    const beforeScroll = Number(await progressBar.getAttribute('aria-valuenow'));

    await page.mouse.wheel(0, 500);
    await page.waitForTimeout(500);

    const afterScroll = Number(await progressBar.getAttribute('aria-valuenow'));
    expect(afterScroll).toBeGreaterThan(beforeScroll);

    assertNoRuntimeErrors(errors);
  });

  test('TC-06: Audio Toggle Control', async ({ page }) => {
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });
    await enterExhibition(page);

    const audioBtn = page.getByRole('button', { name: /audio galeri/i });
    await expect(audioBtn).toContainText('SOUND ON');
    await expect(audioBtn).toHaveAttribute('aria-pressed', 'true');

    await audioBtn.click();
    await expect(audioBtn).toContainText('SOUND OFF');
    await expect(audioBtn).toHaveAttribute('aria-pressed', 'false');

    await audioBtn.click();
    await expect(audioBtn).toContainText('SOUND ON');
    await expect(audioBtn).toHaveAttribute('aria-pressed', 'true');

    assertNoRuntimeErrors(errors);
  });

  test('TC-07: Wishlist Empty State & Sample Preview', async ({ page }) => {
    const errors = attachErrorCollectors(page);

    await page.goto('/wishlist', { waitUntil: 'load' });
    await expect(
      page.getByRole('heading', { name: 'THE FUTURE PAVILION' })
    ).toBeVisible();

    const stats = page.locator('dl[aria-label="Statistik Ledger Wishlist"]');
    await expect(stats).toContainText('TOTAL');
    await expect(stats).toContainText('00');
    await expect(
      page.getByText('LEDGER 000 — NO ENTRIES RECORDED YET')
    ).toBeVisible();

    const upcomingTab = page.getByRole('tab', { name: 'UPCOMING' });
    const unlockedTab = page.getByRole('tab', { name: 'UNLOCKED' });
    const allTab = page.getByRole('tab', { name: 'ALL' });

    await upcomingTab.click();
    await expect(upcomingTab).toHaveAttribute('aria-selected', 'true');
    await unlockedTab.click();
    await expect(unlockedTab).toHaveAttribute('aria-selected', 'true');
    await allTab.click();
    await expect(allTab).toHaveAttribute('aria-selected', 'true');

    await page.goto('/wishlist?preview=sample', { waitUntil: 'load' });
    await expect(page.getByText('PREVIEW MODE')).toBeVisible();

    const cards = page.locator('article');
    await expect(cards).toHaveCount(3);
    await expect(cards.nth(0)).toContainText('WL-001');
    await expect(cards.nth(1)).toContainText('WL-002');
    await expect(cards.nth(2)).toContainText('WL-003');

    await unlockedTab.click();
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText('WL-002');

    await upcomingTab.click();
    await expect(cards).toHaveCount(2);

    assertNoRuntimeErrors(errors);
  });

  test('TC-08: Route Round-Trip Stability', async ({ page }) => {
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });
    await enterExhibition(page);

    await page.mouse.wheel(0, 350);
    await page.waitForTimeout(300);

    await page.getByRole('link', { name: 'WISHLIST' }).click();
    await expect(page).toHaveURL(/\/wishlist$/);
    await expect(
      page.getByRole('heading', { name: 'THE FUTURE PAVILION' })
    ).toBeVisible();

    const overflowOnWishlist = await page.evaluate(
      () => document.documentElement.style.overflow
    );
    expect(overflowOnWishlist).not.toBe('hidden');

    await page
      .locator('header')
      .getByRole('link', { name: /RETURN TO MUSEUM/i })
      .click();
    await expect(page).toHaveURL(/\/$/);

    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThan(0);
    expect(box!.height).toBeGreaterThan(0);

    const progressBar = page.getByRole('progressbar', {
      name: /Progres perjalanan galeri/i,
    });
    const beforeReturnScroll = Number(
      await progressBar.getAttribute('aria-valuenow')
    );

    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(500);

    const afterReturnScroll = Number(
      await progressBar.getAttribute('aria-valuenow')
    );
    expect(afterReturnScroll).not.toBe(beforeReturnScroll);

    assertNoRuntimeErrors(errors);
  });

  test('TC-09: Responsive Overflow Check', async ({ page }) => {
    const errors = attachErrorCollectors(page);
    const viewports = [
      { name: 'Desktop', width: 1440, height: 900 },
      { name: 'Mobile', width: 390, height: 844 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      await page.goto('/', { waitUntil: 'load' });
      const overflowEntry = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      );
      expect(overflowEntry, `${vp.name} / entry overlay overflow`).toBe(true);

      await enterExhibition(page);
      const overflowMuseum = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      );
      expect(overflowMuseum, `${vp.name} / museum HUD overflow`).toBe(true);

      await page.goto('/wishlist', { waitUntil: 'load' });
      const overflowWishlist = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      );
      expect(overflowWishlist, `${vp.name} /wishlist overflow`).toBe(true);

      await page.goto('/wishlist?preview=sample', { waitUntil: 'load' });
      const overflowPreview = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      );
      expect(
        overflowPreview,
        `${vp.name} /wishlist?preview=sample overflow`
      ).toBe(true);
    }

    assertNoRuntimeErrors(errors);
  });
});
