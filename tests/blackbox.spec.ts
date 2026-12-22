import { expect, test, type Page } from '@playwright/test';

interface ErrorCollectors {
  consoleErrors: string[];
  shaderErrors: string[];
  pageErrors: string[];
  failedResponses: string[];
}

interface CanvasBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

const WING_A_ROW_CANDIDATES: ReadonlyArray<[number, number]> = [
  [0.5, 0.49],
  [0.44, 0.49],
  [0.56, 0.49],
  [0.5, 0.46],
  [0.5, 0.52],
];

const WING_B_ROW_CANDIDATES: ReadonlyArray<[number, number]> = [
  [0.5, 0.63],
  [0.44, 0.63],
  [0.56, 0.63],
  [0.5, 0.6],
  [0.5, 0.66],
];

const LEFT_EXHIBIT_CANDIDATES: ReadonlyArray<[number, number]> = [
  [0.18, 0.47],
  [0.12, 0.47],
  [0.24, 0.47],
  [0.08, 0.47],
  [0.32, 0.47],
  [0.15, 0.42],
  [0.15, 0.52],
  [0.06, 0.47],
];

const RIGHT_EXHIBIT_CANDIDATES: ReadonlyArray<[number, number]> = [
  [0.82, 0.47],
  [0.88, 0.47],
  [0.76, 0.47],
  [0.92, 0.47],
  [0.68, 0.47],
  [0.85, 0.42],
  [0.85, 0.52],
  [0.94, 0.47],
];

const CENTER_EXHIBIT_CANDIDATES: ReadonlyArray<[number, number]> = [
  [0.5, 0.47],
  [0.46, 0.47],
  [0.54, 0.47],
  [0.5, 0.42],
  [0.5, 0.52],
];

function attachErrorCollectors(page: Page): ErrorCollectors {
  const collectors: ErrorCollectors = {
    consoleErrors: [],
    shaderErrors: [],
    pageErrors: [],
    failedResponses: [],
  };

  page.on('console', (msg) => {
    const text = msg.text();
    if (/Shader Error|THREE\.WebGLProgram/i.test(text)) {
      collectors.shaderErrors.push(`[${msg.type()}] ${text}`);
    }
    if (msg.type() === 'error') {
      collectors.consoleErrors.push(text);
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
    collectors.shaderErrors,
    `Unexpected WebGL/GLSL shader error: ${collectors.shaderErrors.join(' | ')}`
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

function getHud(page: Page) {
  return page.locator(
    '[data-nav-mode][data-active-room][data-nearest-exhibit][data-exterior-progress]'
  );
}

async function getCanvasBox(page: Page): Promise<CanvasBox> {
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();

  let measured: CanvasBox | null = null;
  await expect
    .poll(
      async () => {
        const result = await canvas.evaluate((el) => {
          const htmlCanvas = el as HTMLCanvasElement;
          const rect = htmlCanvas.getBoundingClientRect();
          const styled =
            htmlCanvas.style.width.length > 0 &&
            htmlCanvas.style.height.length > 0;
          const targetWidth =
            document.documentElement.clientWidth || window.innerWidth;
          const targetHeight =
            document.documentElement.clientHeight || window.innerHeight;
          const sized =
            rect.width >= targetWidth - 4 &&
            rect.height >= targetHeight - 4;
          const hasBuffer = htmlCanvas.width > 0 && htmlCanvas.height > 0;

          if (!styled || !sized || !hasBuffer) {
            return null;
          }

          return {
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
          };
        });
        measured = result;
        return Boolean(result);
      },
      { timeout: 25_000, intervals: [100] }
    )
    .toBe(true);

  expect(measured).not.toBeNull();
  return measured!;
}

async function scrollCanvasWheel(
  page: Page,
  deltaY: number,
  steps = 1,
  delayMs = 120
) {
  const box = await getCanvasBox(page);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, deltaY);
    if (delayMs > 0) {
      await page.waitForTimeout(delayMs);
    }
  }
}

async function scrollExteriorToHub(page: Page) {
  const hud = getHud(page);
  const box = await getCanvasBox(page);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);

  await expect
    .poll(
      async () => {
        await page.mouse.wheel(0, 240);
        await page.mouse.wheel(0, 240);
        await page.waitForTimeout(80);
        return hud.evaluate((el) => ({
          mode: el.getAttribute('data-nav-mode') ?? '',
          progress: Number(el.getAttribute('data-exterior-progress') ?? '0'),
        }));
      },
      { timeout: 55_000, intervals: [150] }
    )
    .toMatchObject({ mode: 'hub' });

  // Drive exteriorProgress cleanly to 1.000 and let camera damping settle in front of Directory Map
  for (let i = 0; i < 2; i++) {
    await page.mouse.wheel(0, 240);
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(1100);
}

async function dragLookAround(
  page: Page,
  dx: number,
  dy: number,
  steps = 12
) {
  const box = await getCanvasBox(page);
  const startRx = dx > 0 ? 0.28 : dx < 0 ? 0.72 : 0.5;
  const startX = box.x + box.width * startRx;
  const startY = box.y + box.height * 0.5;

  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + dx, startY + dy, { steps });
  await page.mouse.up();
}

async function hoverAndClickCanvasPoint(
  page: Page,
  candidates: ReadonlyArray<[number, number]>,
  timeoutMs = 15_000
) {
  const box = await getCanvasBox(page);
  let idx = 0;
  let matchedX = box.x + box.width * candidates[0][0];
  let matchedY = box.y + box.height * candidates[0][1];

  await expect
    .poll(
      async () => {
        const [rx, ry] = candidates[idx % candidates.length];
        idx += 1;
        matchedX = box.x + box.width * rx;
        matchedY = box.y + box.height * ry;
        await page.mouse.move(matchedX, matchedY);
        await page.waitForTimeout(80);
        return page.evaluate(() => document.body.style.cursor);
      },
      { timeout: timeoutMs }
    )
    .toBe('pointer');

  await page.mouse.click(matchedX, matchedY);
}

async function enterWingFromHub(
  page: Page,
  wingId: 'wing-a-sample' | 'wing-b-sample'
) {
  const hud = getHud(page);
  const candidates =
    wingId === 'wing-a-sample' ? WING_A_ROW_CANDIDATES : WING_B_ROW_CANDIDATES;

  await hoverAndClickCanvasPoint(page, candidates);

  await expect
    .poll(async () => hud.getAttribute('data-nav-mode'), {
      timeout: 35_000,
    })
    .toBe('room');

  await expect(hud).toHaveAttribute('data-active-room', wingId);
  await page.waitForTimeout(450);
}

test.describe('Our Story — Sprint 2 Black-Box Suite', () => {
  test('TC-01: Direct 3D Boot & Zero Errors', async ({ page }) => {
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });

    const box = await getCanvasBox(page);
    expect(box.width).toBeGreaterThan(0);
    expect(box.height).toBeGreaterThan(0);

    const bufferDims = await page.locator('canvas').evaluate((el) => ({
      width: (el as HTMLCanvasElement).width,
      height: (el as HTMLCanvasElement).height,
    }));
    expect(bufferDims.width).toBeGreaterThan(0);
    expect(bufferDims.height).toBeGreaterThan(0);

    // No EntryOverlay dark screen blocking the 3D exterior
    await expect(
      page.locator('section[aria-label="Exhibition Entrance"]')
    ).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Enter Exhibition/i })).toHaveCount(0);
    await expect(page.getByText('WebGL Context Interrupted')).toHaveCount(0);

    await page.waitForTimeout(800);
    assertNoRuntimeErrors(errors);
  });

  test('TC-02: Ultra-Minimal Public HUD', async ({ page }) => {
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });
    await getCanvasBox(page);

    const hud = getHud(page);
    await expect(hud).toHaveAttribute('data-nav-mode', 'exterior');

    // No /wishlist link, no sidebar/nav menus, no RETURN TO HUB button in exterior
    await expect(page.locator('a[href="/wishlist"]')).toHaveCount(0);
    await expect(page.locator('nav')).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /RETURN TO HUB/i })
    ).toHaveCount(0);

    // Only audio toggle and minimal exterior scroll prompt
    await expect(
      page.getByRole('button', { name: /audio galeri/i })
    ).toBeVisible();
    await expect(page.getByText('SCROLL TO ENTER', { exact: true })).toBeVisible();

    assertNoRuntimeErrors(errors);
  });

  test('TC-03: First-Gesture Audio Unlock & Toggle', async ({ page }) => {
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });
    await getCanvasBox(page);

    // Trigger first gesture via wheel on canvas
    await scrollCanvasWheel(page, 120, 2, 100);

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

  test('TC-04: Exterior Scroll In to Hub & Scroll Out', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });
    const hud = getHud(page);
    await expect(hud).toHaveAttribute('data-nav-mode', 'exterior');

    const scrollPrompt = page.getByText('SCROLL TO ENTER', { exact: true });
    await expect(scrollPrompt).toHaveCSS('opacity', '1');

    // Scroll into Hub
    await scrollExteriorToHub(page);
    await expect(hud).toHaveAttribute('data-nav-mode', 'hub');
    await expect(scrollPrompt).toHaveCount(0);

    // Scroll back out to Exterior
    const box = await getCanvasBox(page);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect
      .poll(
        async () => {
          await page.mouse.wheel(0, -240);
          await page.waitForTimeout(100);
          return hud.getAttribute('data-nav-mode');
        },
        { timeout: 15_000 }
      )
      .toBe('exterior');

    await scrollCanvasWheel(page, -240, 8, 90);
    const extProgress = Number(await hud.getAttribute('data-exterior-progress'));
    expect(extProgress).toBeLessThanOrEqual(0.15);

    assertNoRuntimeErrors(errors);
  });

  test('TC-05: Fixed-Rail Drag Safety & Collision Integrity', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });
    await scrollExteriorToHub(page);

    const hud = getHud(page);
    await expect(hud).toHaveAttribute('data-nav-mode', 'hub');
    await expect(hud).toHaveAttribute('data-camera-zone', 'hub');
    await expect(hud).toHaveAttribute('data-camera-clipped', 'false');

    // Drag directly over the center of the canvas (over the 3D Directory Map)
    await dragLookAround(page, 140, 45, 14);
    await page.waitForTimeout(300);

    // Must NOT trigger an accidental click into a wing, open InspectDrawer, or clip
    await expect(hud).toHaveAttribute('data-nav-mode', 'hub');
    await expect(hud).toHaveAttribute('data-active-room', '');
    await expect(hud).toHaveAttribute('data-camera-zone', 'hub');
    await expect(hud).toHaveAttribute('data-camera-clipped', 'false');
    await expect(page.locator('aside[role="dialog"]')).toHaveCount(0);
    await expect(page.getByText('WebGL Context Interrupted')).toHaveCount(0);

    assertNoRuntimeErrors(errors);
  });

  test('TC-06: Interactive Hub 3D Map -> Walking Glide to Wing 01', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });
    await scrollExteriorToHub(page);

    const hud = getHud(page);
    await hoverAndClickCanvasPoint(page, WING_A_ROW_CANDIDATES);

    // Walking glide enters transitioning state then arrives in room
    await expect
      .poll(async () => hud.getAttribute('data-nav-mode'), {
        timeout: 35_000,
      })
      .toBe('room');

    await expect(hud).toHaveAttribute('data-active-room', 'wing-a-sample');
    await expect(
      page.getByRole('button', { name: /RETURN TO HUB/i })
    ).toBeVisible();
    await expect(page.getByText('WING 01 — SAMPLE ARCHIVE I')).toBeVisible();

    assertNoRuntimeErrors(errors);
  });

  test('TC-07: Strict Sequential Scroll in Wing 01', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });
    await scrollExteriorToHub(page);
    await enterWingFromHub(page, 'wing-a-sample');

    const hud = getHud(page);
    const progressBar = page.getByRole('progressbar', {
      name: /Progres perjalanan ruangan/i,
    });
    await expect(progressBar).toBeVisible();

    const box = await getCanvasBox(page);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);

    const seenExhibits: string[] = [];

    for (let step = 0; step < 12; step++) {
      const nearest = (await hud.getAttribute('data-nearest-exhibit')) ?? '';
      if (nearest && seenExhibits[seenExhibits.length - 1] !== nearest) {
        seenExhibits.push(nearest);
      }
      await page.mouse.wheel(0, 220);
      await page.waitForTimeout(100);
    }

    const finalNearest = (await hud.getAttribute('data-nearest-exhibit')) ?? '';
    if (finalNearest && seenExhibits[seenExhibits.length - 1] !== finalNearest) {
      seenExhibits.push(finalNearest);
    }

    expect(seenExhibits).toEqual([
      'wing-a-ex-01',
      'wing-a-ex-02',
      'wing-a-ex-03',
    ]);

    const finalProgress = Number(await progressBar.getAttribute('aria-valuenow'));
    expect(finalProgress).toBeGreaterThanOrEqual(95);

    assertNoRuntimeErrors(errors);
  });

  test('TC-08: Multi-Media Inspect Drawer & Escape', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });
    await scrollExteriorToHub(page);
    await enterWingFromHub(page, 'wing-a-sample');

    const hud = getHud(page);
    const drawer = page.locator('aside[role="dialog"]');
    const progressBar = page.getByRole('progressbar', {
      name: /Progres perjalanan ruangan/i,
    });

    // 1. Scroll to wing-a-ex-01 (left wall, IMAGE) and let adaptive yaw frame it
    const canvasBox = await getCanvasBox(page);
    await page.mouse.move(
      canvasBox.x + canvasBox.width / 2,
      canvasBox.y + canvasBox.height / 2
    );

    await expect
      .poll(
        async () => {
          await page.mouse.wheel(0, 140);
          await page.waitForTimeout(100);
          return hud.getAttribute('data-nearest-exhibit');
        },
        { timeout: 25_000, intervals: [120] }
      )
      .toBe('wing-a-ex-01');

    await page.waitForTimeout(800);
    await hoverAndClickCanvasPoint(page, LEFT_EXHIBIT_CANDIDATES);

    await expect(drawer).toBeVisible();
    await expect(drawer).toContainText('W1-01');
    await expect(drawer).toContainText('SLOT 01 — PORTRAIT ARCHIVE');
    await expect(drawer).toContainText('IMAGE');

    // Press Escape to close and resume scroll
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await page.waitForTimeout(450);

    const progressAfterEx1 = Number(
      await progressBar.getAttribute('aria-valuenow')
    );

    // 2. Scroll to wing-a-ex-02 (right wall, VIDEO) and let adaptive yaw frame it
    await page.mouse.move(
      canvasBox.x + canvasBox.width / 2,
      canvasBox.y + canvasBox.height / 2
    );

    await expect
      .poll(
        async () => {
          await page.mouse.wheel(0, 140);
          await page.waitForTimeout(100);
          return hud.getAttribute('data-nearest-exhibit');
        },
        { timeout: 25_000, intervals: [120] }
      )
      .toBe('wing-a-ex-02');

    const progressAtEx2 = Number(
      await progressBar.getAttribute('aria-valuenow')
    );
    expect(progressAtEx2).toBeGreaterThan(progressAfterEx1);

    await page.waitForTimeout(800);
    await hoverAndClickCanvasPoint(page, RIGHT_EXHIBIT_CANDIDATES);

    await expect(drawer).toBeVisible();
    await expect(drawer).toContainText('W1-02');
    await expect(drawer).toContainText('SLOT 02 — MOTION ARCHIVE');
    await expect(drawer).toContainText('VIDEO');

    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();

    // Verify scroll works again after closing InspectDrawer
    await scrollCanvasWheel(page, 220, 1, 120);
    const progressAfterClose = Number(
      await progressBar.getAttribute('aria-valuenow')
    );
    expect(progressAfterClose).toBeGreaterThan(progressAtEx2);

    assertNoRuntimeErrors(errors);
  });

  test('TC-09: Return to Hub & Enter Wing 02 — Dynamic Room Length', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });
    await scrollExteriorToHub(page);
    await enterWingFromHub(page, 'wing-a-sample');

    const hud = getHud(page);
    await page.getByRole('button', { name: /RETURN TO HUB/i }).click();

    await expect
      .poll(async () => hud.getAttribute('data-nav-mode'), {
        timeout: 35_000,
      })
      .toBe('hub');
    await expect(hud).toHaveAttribute('data-active-room', '');
    await page.waitForTimeout(700);

    // Enter Wing 02 (2 slots)
    await enterWingFromHub(page, 'wing-b-sample');
    await expect(page.getByText('WING 02 — SAMPLE ARCHIVE II')).toBeVisible();

    const box = await getCanvasBox(page);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);

    const progressBar = page.getByRole('progressbar', {
      name: /Progres perjalanan ruangan/i,
    });
    const seenWingBExhibits: string[] = [];

    for (let step = 0; step < 9; step++) {
      const nearest = (await hud.getAttribute('data-nearest-exhibit')) ?? '';
      if (nearest && seenWingBExhibits[seenWingBExhibits.length - 1] !== nearest) {
        seenWingBExhibits.push(nearest);
      }
      await page.mouse.wheel(0, 200);
      await page.waitForTimeout(100);
    }

    const finalNearest = (await hud.getAttribute('data-nearest-exhibit')) ?? '';
    if (
      finalNearest &&
      seenWingBExhibits[seenWingBExhibits.length - 1] !== finalNearest
    ) {
      seenWingBExhibits.push(finalNearest);
    }

    expect(seenWingBExhibits).toEqual(['wing-b-ex-01', 'wing-b-ex-02']);

    const finalProgress = Number(await progressBar.getAttribute('aria-valuenow'));
    expect(finalProgress).toBeGreaterThanOrEqual(95);

    assertNoRuntimeErrors(errors);
  });

  test('TC-10: Legacy /wishlist Route Redirect to /', async ({ page }) => {
    const errors = attachErrorCollectors(page);

    await page.goto('/wishlist', { waitUntil: 'load' });
    await expect(page).toHaveURL(/\/$/);
    await expect(
      page.getByRole('heading', { name: 'THE FUTURE PAVILION' })
    ).toHaveCount(0);

    await page.goto('/wishlist?preview=sample', { waitUntil: 'load' });
    await expect(page).toHaveURL(/\/$/);

    await getCanvasBox(page);
    const hud = getHud(page);
    await scrollCanvasWheel(page, 220, 3, 120);
    const progress = Number(await hud.getAttribute('data-exterior-progress'));
    expect(progress).toBeGreaterThan(0);

    assertNoRuntimeErrors(errors);
  });

  test('TC-11: Responsive Layout Audit — Desktop & Mobile', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = attachErrorCollectors(page);
    const viewports = [
      { name: 'Desktop', width: 1440, height: 900 },
      { name: 'Mobile', width: 390, height: 844 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      await page.goto('/', { waitUntil: 'load' });
      await getCanvasBox(page);

      await expect(
        page.getByRole('button', { name: /audio galeri/i })
      ).toBeVisible();
      await expect(
        page.getByText('SCROLL TO ENTER', { exact: true })
      ).toBeVisible();

      const exteriorFits = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      );
      expect(exteriorFits, `${vp.name} / exterior horizontal overflow`).toBe(
        true
      );

      await scrollExteriorToHub(page);
      const hubFits = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      );
      expect(hubFits, `${vp.name} / hub horizontal overflow`).toBe(true);

      await page.goto('/wishlist', { waitUntil: 'load' });
      const wishlistFits = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      );
      expect(wishlistFits, `${vp.name} /wishlist horizontal overflow`).toBe(
        true
      );
    }

    assertNoRuntimeErrors(errors);
  });

  test('TC-12: WebGL Cleanup & No Context Loss', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });
    await scrollExteriorToHub(page);

    // Wing 01 -> Hub -> Wing 02
    await enterWingFromHub(page, 'wing-a-sample');
    const hud = getHud(page);
    await page.getByRole('button', { name: /RETURN TO HUB/i }).click();
    await expect
      .poll(async () => hud.getAttribute('data-nav-mode'), {
        timeout: 35_000,
      })
      .toBe('hub');
    await page.waitForTimeout(600);

    await enterWingFromHub(page, 'wing-b-sample');
    await scrollCanvasWheel(page, 200, 2, 120);

    // Navigate away to /curator (unmounts Canvas & disposes GPU resources) and return
    await page.goto('/curator', { waitUntil: 'load' });
    await expect(
      page.getByRole('heading', { name: 'CURATOR ACCESS' })
    ).toBeVisible();

    await page.goto('/', { waitUntil: 'load' });
    await expect(page).toHaveURL(/\/$/);

    await getCanvasBox(page);
    const bufferDims = await page.locator('canvas').evaluate((el) => ({
      width: (el as HTMLCanvasElement).width,
      height: (el as HTMLCanvasElement).height,
    }));
    expect(bufferDims.width).toBeGreaterThan(0);
    expect(bufferDims.height).toBeGreaterThan(0);
    await expect(page.getByText('WebGL Context Interrupted')).toHaveCount(0);

    await scrollCanvasWheel(page, 220, 3, 120);
    assertNoRuntimeErrors(errors);
  });

  test('TC-13: Public Isolation — Zero Curator UI', async ({ page }) => {
    const errors = attachErrorCollectors(page);

    const museumHydrationPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/museum') && res.request().method() === 'GET'
    );
    const authHydrationPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/auth/me') && res.request().method() === 'GET'
    );

    await page.goto('/', { waitUntil: 'load' });
    await getCanvasBox(page);

    const [museumRes, authRes] = await Promise.all([
      museumHydrationPromise,
      authHydrationPromise,
    ]);
    expect(museumRes.status()).toBe(200);
    expect(authRes.status()).toBe(200);
    await page.waitForTimeout(500);

    await expect(
      page.getByRole('button', { name: /CURATOR STUDIO/i })
    ).toHaveCount(0);
    await expect(
      page.locator('aside[aria-label="Curator Studio"]')
    ).toHaveCount(0);
    await expect(page.locator('a[href="/curator"]')).toHaveCount(0);
    await expect(page.locator('a[href="/wishlist"]')).toHaveCount(0);

    assertNoRuntimeErrors(errors);
  });

  test('TC-14: Server-Side Write Protection — 401 Unauthorized', async ({
    page,
  }) => {
    const postRoom = await page.request.post('/api/rooms', {
      data: {
        code: 'WING 99',
        title: 'UNAUTHORIZED ROOM',
        locationTag: 'FLOOR 01 — TEST',
      },
    });
    expect(postRoom.status()).toBe(401);
    expect(await postRoom.json()).toEqual({ error: 'Unauthorized' });

    const patchRoom = await page.request.patch('/api/rooms/wing-a-sample', {
      data: { title: 'MUTATED' },
    });
    expect(patchRoom.status()).toBe(401);

    const deleteRoom = await page.request.delete('/api/rooms/wing-a-sample');
    expect(deleteRoom.status()).toBe(401);

    const postExhibit = await page.request.post('/api/exhibits', {
      data: {
        roomId: 'wing-a-sample',
        code: 'W1-99',
        title: 'UNAUTHORIZED EXHIBIT',
        mediaType: 'image',
        aspectRatio: '4:5',
      },
    });
    expect(postExhibit.status()).toBe(401);
    expect(await postExhibit.json()).toEqual({ error: 'Unauthorized' });

    const patchExhibit = await page.request.patch(
      '/api/exhibits/wing-a-ex-01',
      {
        data: { title: 'MUTATED' },
      }
    );
    expect(patchExhibit.status()).toBe(401);

    const deleteExhibit = await page.request.delete(
      '/api/exhibits/wing-a-ex-01'
    );
    expect(deleteExhibit.status()).toBe(401);

    const postUpload = await page.request.post('/api/upload', {
      multipart: {
        file: {
          name: 'probe.png',
          mimeType: 'image/png',
          buffer: Buffer.from('89504e470d0a1a0a', 'hex'),
        },
      },
    });
    expect(postUpload.status()).toBe(401);
    expect(await postUpload.json()).toEqual({ error: 'Unauthorized' });
  });

  test('TC-15: Hidden /curator Login Route & Auth Validation', async ({
    page,
  }) => {
    const errors = attachErrorCollectors(page);
    const viewports = [
      { name: 'Desktop', width: 1440, height: 900 },
      { name: 'Mobile', width: 390, height: 844 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/curator', { waitUntil: 'load' });

      await expect(
        page.getByText('PRIVATE ARCHIVE MANAGEMENT', { exact: true })
      ).toBeVisible();
      await expect(
        page.getByRole('heading', { name: 'CURATOR ACCESS' })
      ).toBeVisible();
      await expect(page.getByLabel('EMAIL ADDRESS')).toBeVisible();
      await expect(page.getByLabel('PASSWORD')).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'SIGN IN' })
      ).toBeVisible();
      await expect(
        page.getByRole('link', { name: 'RETURN TO MUSEUM' })
      ).toHaveAttribute('href', '/');

      const fitsViewport = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      );
      expect(fitsViewport, `${vp.name} /curator horizontal overflow`).toBe(
        true
      );
    }

    assertNoRuntimeErrors(errors);

    await page.getByLabel('EMAIL ADDRESS').fill('invalid.curator@example.com');
    await page.getByLabel('PASSWORD').fill('wrong-passphrase-123');

    const [loginResponse] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes('/api/auth/login') &&
          res.request().method() === 'POST'
      ),
      page.getByRole('button', { name: 'SIGN IN' }).click(),
    ]);

    expect(loginResponse.status()).toBe(401);

    const alert = page.locator('form p[role="alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText('Invalid credentials.');
    await expect(
      page.getByRole('button', { name: 'SIGN IN' })
    ).toBeEnabled();
    expect(errors.pageErrors).toEqual([]);
  });

  test('TC-16: Public Museum API & Fallback Readiness', async ({ page }) => {
    const museumRes = await page.request.get('/api/museum');
    expect(museumRes.status()).toBe(200);

    const museumJson = (await museumRes.json()) as {
      source?: string;
      rooms?: Array<{
        id?: string;
        code?: string;
        title?: string;
        exhibits?: unknown[];
      }>;
    };

    expect(['e2e-fixture', 'database']).toContain(museumJson.source);
    expect(Array.isArray(museumJson.rooms)).toBe(true);
    expect(museumJson.rooms!.length).toBeGreaterThanOrEqual(2);
    for (const room of museumJson.rooms!) {
      expect(typeof room.id).toBe('string');
      expect(typeof room.code).toBe('string');
      expect(typeof room.title).toBe('string');
      expect(Array.isArray(room.exhibits)).toBe(true);
    }

    const meRes = await page.request.get('/api/auth/me');
    expect(meRes.status()).toBe(200);
    expect(await meRes.json()).toEqual({
      authenticated: false,
      curator: null,
    });
  });

  test('TC-17: Zero Wall Clipping — Collision Integrity Audit', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });
    const canvasBox = await getCanvasBox(page);

    const hud = getHud(page);
    await expect(hud).toHaveAttribute('data-camera-zone', 'exterior');
    await expect(hud).toHaveAttribute('data-camera-clipped', 'false');

    // Exterior -> Hub
    await scrollExteriorToHub(page);
    await expect(hud).toHaveAttribute('data-camera-zone', 'hub');
    await expect(hud).toHaveAttribute('data-camera-clipped', 'false');

    // Hub -> Wing 01
    await enterWingFromHub(page, 'wing-a-sample');
    await expect(hud).toHaveAttribute('data-camera-zone', 'wing-a-sample');
    await expect(hud).toHaveAttribute('data-camera-clipped', 'false');

    // Scroll 0% -> 100% through Wing 01 and verify zero clipping along the rail
    await page.mouse.move(
      canvasBox.x + canvasBox.width / 2,
      canvasBox.y + canvasBox.height / 2
    );
    for (let step = 0; step < 12; step++) {
      await page.mouse.wheel(0, 220);
      await page.waitForTimeout(110);
      await expect(hud).toHaveAttribute('data-camera-zone', 'wing-a-sample');
      await expect(hud).toHaveAttribute('data-camera-clipped', 'false');
    }

    // Step back from room end to the viewing position in front of wing-a-ex-03 (left wall)
    const progressBar = page.getByRole('progressbar', {
      name: /Progres perjalanan ruangan/i,
    });
    await expect
      .poll(
        async () => {
          await page.mouse.wheel(0, -140);
          await page.waitForTimeout(100);
          const nearest = await hud.getAttribute('data-nearest-exhibit');
          const pct = Number(await progressBar.getAttribute('aria-valuenow'));
          return nearest === 'wing-a-ex-03' && pct <= 72;
        },
        { timeout: 35_000, intervals: [120] }
      )
      .toBe(true);
    await page.waitForTimeout(750);
    await hoverAndClickCanvasPoint(page, LEFT_EXHIBIT_CANDIDATES);

    const drawer = page.locator('aside[role="dialog"]');
    await expect(drawer).toBeVisible();
    await expect(hud).toHaveAttribute('data-camera-zone', 'wing-a-sample');
    await expect(hud).toHaveAttribute('data-camera-clipped', 'false');

    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await page.waitForTimeout(450);

    // Return to Hub -> Wing 02
    await page.getByRole('button', { name: /RETURN TO HUB/i }).click();
    await expect
      .poll(async () => hud.getAttribute('data-nav-mode'), {
        timeout: 35_000,
      })
      .toBe('hub');
    await expect(hud).toHaveAttribute('data-camera-zone', 'hub');
    await expect(hud).toHaveAttribute('data-camera-clipped', 'false');
    await page.waitForTimeout(500);

    await enterWingFromHub(page, 'wing-b-sample');
    await expect(hud).toHaveAttribute('data-camera-zone', 'wing-b-sample');
    await expect(hud).toHaveAttribute('data-camera-clipped', 'false');
    await expect(page.getByText('WebGL Context Interrupted')).toHaveCount(0);

    assertNoRuntimeErrors(errors);
  });

  test('TC-18: Mobile Pure Touch Vertical Scroll', async ({ browser }) => {
    test.setTimeout(120_000);
    const mobileContext = await browser.newContext({
      viewport: { width: 844, height: 390 },
      hasTouch: true,
      isMobile: true,
    });

    try {
      const page = await mobileContext.newPage();
      const errors = attachErrorCollectors(page);

      await page.goto('/', { waitUntil: 'load' });
      const box = await getCanvasBox(page);
      const hud = getHud(page);
      await expect(page.locator('[data-landscape-guard]')).toHaveAttribute(
        'data-landscape-guard',
        'hidden'
      );

      const initialProgress = Number(
        await hud.getAttribute('data-exterior-progress')
      );
      expect(initialProgress).toBeLessThanOrEqual(0.05);

      const cdp = await mobileContext.newCDPSession(page);
      const centerX = Math.round(box.x + box.width * 0.5);
      const startY = Math.round(box.y + box.height * 0.8);
      const endY = Math.round(box.y + box.height * 0.14);
      const steps = 12;

      // Three upward finger swipes in landscape to drive smooth forward movement along the exterior rail
      for (let swipe = 0; swipe < 3; swipe++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ x: centerX, y: startY }],
        });
        for (let s = 1; s <= steps; s++) {
          const y = Math.round(startY + ((endY - startY) * s) / steps);
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x: centerX, y }],
          });
          await page.waitForTimeout(18);
        }
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchEnd',
          touchPoints: [],
        });
        await page.waitForTimeout(220);
      }

      await page.waitForTimeout(550);

      const afterSwipeProgress = Number(
        await hud.getAttribute('data-exterior-progress')
      );
      expect(afterSwipeProgress).toBeGreaterThan(initialProgress + 0.08);
      await expect(hud).toHaveAttribute('data-camera-clipped', 'false');

      const fitsMobileViewport = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      );
      expect(fitsMobileViewport).toBe(true);
      await expect(page.getByText('WebGL Context Interrupted')).toHaveCount(0);

      assertNoRuntimeErrors(errors);
    } finally {
      await mobileContext.close();
    }
  });

  test('TC-19: Smart POV Visibility Culling & 1.5s Hysteresis', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });
    await scrollExteriorToHub(page);

    const hud = getHud(page);
    await enterWingFromHub(page, 'wing-a-sample');

    // Wait past the 1500ms hysteresis delay so out-of-POV zones are culled
    await page.waitForTimeout(2200);

    await expect
      .poll(
        async () => {
          const raw = (await hud.getAttribute('data-visible-zones')) ?? '';
          return raw.split(',').filter(Boolean);
        },
        { timeout: 10_000 }
      )
      .toContain('wing-a-sample');

    const culledZonesRaw =
      (await hud.getAttribute('data-visible-zones')) ?? '';
    const culledZones = culledZonesRaw.split(',').filter(Boolean);
    expect(culledZones).toContain('wing-a-sample');
    expect(culledZones).not.toContain('exterior');
    expect(culledZones).not.toContain('wing-b-sample');

    // Return to Hub and confirm Hub immediately becomes visible again
    await page.getByRole('button', { name: /RETURN TO HUB/i }).click();
    await expect
      .poll(async () => hud.getAttribute('data-nav-mode'), {
        timeout: 35_000,
      })
      .toBe('hub');

    const hubZonesRaw = (await hud.getAttribute('data-visible-zones')) ?? '';
    const hubZones = hubZonesRaw.split(',').filter(Boolean);
    expect(hubZones).toContain('hub');
    await expect(page.getByText('WebGL Context Interrupted')).toHaveCount(0);

    assertNoRuntimeErrors(errors);
  });

  test('TC-20: Zero Regression Security & Full Stability', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = attachErrorCollectors(page);

    const museumHydrationPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/museum') && res.request().method() === 'GET'
    );
    const authHydrationPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/auth/me') && res.request().method() === 'GET'
    );

    await page.goto('/', { waitUntil: 'load' });
    await getCanvasBox(page);

    await page.locator('canvas').evaluate((canvas) => {
      (
        window as unknown as { __lostCount?: number }
      ).__lostCount = 0;
      canvas.addEventListener('webglcontextlost', () => {
        (
          window as unknown as { __lostCount?: number }
        ).__lostCount =
          ((window as unknown as { __lostCount?: number }).__lostCount ?? 0) +
          1;
      });
    });

    const [museumRes, authRes] = await Promise.all([
      museumHydrationPromise,
      authHydrationPromise,
    ]);
    expect(museumRes.status()).toBe(200);
    expect(authRes.status()).toBe(200);

    // Public isolation checks
    await expect(
      page.getByRole('button', { name: /CURATOR STUDIO/i })
    ).toHaveCount(0);
    await expect(
      page.locator('aside[aria-label="Curator Studio"]')
    ).toHaveCount(0);
    await expect(page.locator('a[href="/curator"]')).toHaveCount(0);
    await expect(page.locator('a[href="/wishlist"]')).toHaveCount(0);

    // Unauthenticated API write protection checks
    const postRoom = await page.request.post('/api/rooms', {
      data: {
        code: 'WING 98',
        title: 'PROBE',
        locationTag: 'FLOOR 01 — PROBE',
      },
    });
    expect(postRoom.status()).toBe(401);

    const postExhibit = await page.request.post('/api/exhibits', {
      data: {
        roomId: 'wing-a-sample',
        code: 'W1-98',
        title: 'PROBE',
        mediaType: 'image',
        aspectRatio: '4:5',
      },
    });
    expect(postExhibit.status()).toBe(401);

    const postUpload = await page.request.post('/api/upload', {
      multipart: {
        file: {
          name: 'probe.png',
          mimeType: 'image/png',
          buffer: Buffer.from('89504e470d0a1a0a', 'hex'),
        },
      },
    });
    expect(postUpload.status()).toBe(401);

    // Scroll stability & zero context loss
    await scrollCanvasWheel(page, 220, 4, 120);
    const contextLostCount = await page.evaluate(
      () => (window as unknown as { __lostCount?: number }).__lostCount ?? 0
    );
    expect(contextLostCount).toBe(0);
    await expect(page.getByText('WebGL Context Interrupted')).toHaveCount(0);

    assertNoRuntimeErrors(errors);
  });

  test('TC-21: PWA Standalone Manifest & Mobile 100dvh Viewport', async ({
    browser,
    page,
  }) => {
    test.setTimeout(120_000);
    const pageErrors = attachErrorCollectors(page);

    const manifestRes = await page.request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    const manifestJson = (await manifestRes.json()) as {
      display?: string;
      orientation?: string;
      short_name?: string;
      start_url?: string;
      icons?: Array<{ src?: string }>;
    };
    expect(manifestJson.display).toBe('standalone');
    expect(manifestJson.orientation).toBe('landscape');
    expect(manifestJson.short_name).toBe('Our Story');
    expect(manifestJson.start_url).toBe('/');
    expect(
      manifestJson.icons?.some((icon) => icon.src === '/icon.svg')
    ).toBe(true);

    const iconRes = await page.request.get('/icon.svg');
    expect(iconRes.status()).toBe(200);
    assertNoRuntimeErrors(pageErrors);

    const mobileContext = await browser.newContext({
      viewport: { width: 844, height: 390 },
      hasTouch: true,
      isMobile: true,
    });

    try {
      const mobilePage = await mobileContext.newPage();
      const mobileErrors = attachErrorCollectors(mobilePage);

      await mobilePage.goto('/', { waitUntil: 'load' });
      const box = await getCanvasBox(mobilePage);
      expect(box.width).toBeGreaterThanOrEqual(800);
      expect(box.height).toBeGreaterThanOrEqual(370);
      await expect(
        mobilePage.locator('[data-landscape-guard]')
      ).toHaveAttribute('data-landscape-guard', 'hidden');

      const overflowCheck = await mobilePage.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(overflowCheck.scrollWidth).toBeLessThanOrEqual(
        overflowCheck.innerWidth
      );

      assertNoRuntimeErrors(mobileErrors);
    } finally {
      await mobileContext.close();
    }
  });

  test('TC-22: Frontal Center View & Dwell Plateau Sequential Check', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });
    await scrollExteriorToHub(page);
    await enterWingFromHub(page, 'wing-a-sample');

    const hud = getHud(page);
    const progressBar = page.getByRole('progressbar', {
      name: /Progres perjalanan ruangan/i,
    });
    await expect(progressBar).toBeVisible();

    const box = await getCanvasBox(page);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);

    const seenExhibits: string[] = [];
    const alignedExhibits = new Set<string>();

    for (let step = 0; step < 34; step++) {
      const nearest = (await hud.getAttribute('data-nearest-exhibit')) ?? '';
      const aligned = (await hud.getAttribute('data-exhibit-aligned')) ?? '';
      const clipped = (await hud.getAttribute('data-camera-clipped')) ?? '';
      expect(clipped).toBe('false');

      if (nearest && seenExhibits[seenExhibits.length - 1] !== nearest) {
        seenExhibits.push(nearest);
      }
      if (nearest && aligned === 'true') {
        alignedExhibits.add(nearest);
      }

      const pct = Number(await progressBar.getAttribute('aria-valuenow'));
      if (pct >= 96 && alignedExhibits.size >= 3) {
        break;
      }

      await page.mouse.wheel(0, 120);
      await page.waitForTimeout(260);
    }

    expect(seenExhibits).toEqual([
      'wing-a-ex-01',
      'wing-a-ex-02',
      'wing-a-ex-03',
    ]);
    expect(alignedExhibits.has('wing-a-ex-01')).toBe(true);
    expect(alignedExhibits.has('wing-a-ex-02')).toBe(true);
    expect(alignedExhibits.has('wing-a-ex-03')).toBe(true);

    assertNoRuntimeErrors(errors);
  });

  test('TC-23: Zero Empty Room Flash — Instant 0ms Pre-Render on Transition', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });
    await scrollExteriorToHub(page);

    const hud = getHud(page);
    await expect(hud).toHaveAttribute('data-nav-mode', 'hub');

    const beforeZones = (
      (await hud.getAttribute('data-visible-zones')) ?? ''
    )
      .split(',')
      .filter(Boolean);
    expect(beforeZones).not.toContain('wing-a-sample');

    await hoverAndClickCanvasPoint(page, WING_A_ROW_CANDIDATES);

    let capturedTransitionSnapshot: {
      navMode: string;
      zones: string[];
    } | null = null;

    await expect
      .poll(
        async () => {
          const navMode = (await hud.getAttribute('data-nav-mode')) ?? '';
          const zonesRaw =
            (await hud.getAttribute('data-visible-zones')) ?? '';
          const zones = zonesRaw.split(',').filter(Boolean);
          if (
            !capturedTransitionSnapshot &&
            (navMode === 'transitioning' || navMode === 'room')
          ) {
            capturedTransitionSnapshot = { navMode, zones };
          }
          return navMode;
        },
        { timeout: 15_000, intervals: [25] }
      )
      .toMatch(/^(transitioning|room)$/);

    expect(capturedTransitionSnapshot).not.toBeNull();
    expect(capturedTransitionSnapshot!.zones).toContain('wing-a-sample');
    expect(capturedTransitionSnapshot!.zones).toContain(
      'corridor-wing-a-sample'
    );
    expect(capturedTransitionSnapshot!.zones).toContain('hub');

    await expect
      .poll(async () => hud.getAttribute('data-nav-mode'), {
        timeout: 35_000,
      })
      .toBe('room');
    await expect(hud).toHaveAttribute('data-active-room', 'wing-a-sample');
    await expect(page.getByText('WebGL Context Interrupted')).toHaveCount(0);

    assertNoRuntimeErrors(errors);
  });

  test('TC-24: Wishlist API Strict Private Protection — 401', async ({
    page,
  }) => {
    const getList = await page.request.get('/api/wishlist');
    expect(getList.status()).toBe(401);

    const postItem = await page.request.post('/api/wishlist', {
      data: {
        title: 'Unauthorized Probe',
        location: 'Private Archive',
        category: 'place',
        targetNote: 'Should never be accepted without curator session.',
      },
    });
    expect(postItem.status()).toBe(401);

    const patchItem = await page.request.patch('/api/wishlist/nonexistent', {
      data: { status: 'unlocked' },
    });
    expect(patchItem.status()).toBe(401);

    const deleteItem = await page.request.delete('/api/wishlist/nonexistent');
    expect(deleteItem.status()).toBe(401);

    const getItem = await page.request.get('/api/wishlist/nonexistent');
    expect(getItem.status()).toBe(401);
  });

  test('TC-25: Public Isolation — Zero Wishlist Book Icon & /wishlist Redirect', async ({
    page,
  }) => {
    const errors = attachErrorCollectors(page);

    const authHydrationPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/auth/me') && res.request().method() === 'GET'
    );

    await page.goto('/', { waitUntil: 'load' });
    await getCanvasBox(page);
    const authRes = await authHydrationPromise;
    expect(authRes.status()).toBe(200);

    await expect(
      page.getByRole('button', { name: /Open Wishlist Ledger/i })
    ).toHaveCount(0);
    await expect(
      page.getByRole('dialog', { name: /Wishlist Ledger/i })
    ).toHaveCount(0);
    await expect(page.locator('a[href="/wishlist"]')).toHaveCount(0);

    await page.goto('/wishlist', { waitUntil: 'load' });
    await expect(page).toHaveURL(/\/$/);
    await getCanvasBox(page);
    await expect(
      page.getByRole('button', { name: /Open Wishlist Ledger/i })
    ).toHaveCount(0);
    await expect(
      page.getByRole('dialog', { name: /Wishlist Ledger/i })
    ).toHaveCount(0);

    assertNoRuntimeErrors(errors);
  });

  test('TC-26: Brand OpenGraph & Typography Metadata Integrity', async ({
    page,
  }) => {
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });
    await expect(page).toHaveTitle('Our Story — Mulo & Windy');

    const ogTitle = await page
      .locator('meta[property="og:title"]')
      .getAttribute('content');
    expect(ogTitle).toBe('Our Story — Mulo & Windy');

    const ogImage = await page
      .locator('meta[property="og:image"]')
      .getAttribute('content');
    expect(ogImage).toMatch(/\/brand\/og-cover\.jpg$/);

    const twitterCard = await page
      .locator('meta[name="twitter:card"]')
      .getAttribute('content');
    expect(twitterCard).toBe('summary_large_image');

    const twitterImage = await page
      .locator('meta[name="twitter:image"]')
      .getAttribute('content');
    expect(twitterImage).toMatch(/\/brand\/og-cover\.jpg$/);

    const fontVars = await page.evaluate(async () => {
      await document.fonts.ready;
      const styles = getComputedStyle(document.documentElement);
      return {
        calligraphy: styles.getPropertyValue('--font-calligraphy').trim(),
        handwriting: styles.getPropertyValue('--font-handwriting').trim(),
      };
    });
    expect(fontVars.calligraphy.length).toBeGreaterThan(0);
    expect(fontVars.handwriting.length).toBeGreaterThan(0);

    assertNoRuntimeErrors(errors);
  });

  test('TC-27: Zero Regression Full 27/27 Experience Audit', async ({
    browser,
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });
    await getCanvasBox(page);

    await page.locator('canvas').evaluate((canvas) => {
      (
        window as unknown as { __lostCount?: number }
      ).__lostCount = 0;
      canvas.addEventListener('webglcontextlost', () => {
        (
          window as unknown as { __lostCount?: number }
        ).__lostCount =
          ((window as unknown as { __lostCount?: number }).__lostCount ?? 0) +
          1;
      });
    });

    await expect(
      page.getByRole('button', { name: /CURATOR STUDIO/i })
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /Open Wishlist Ledger/i })
    ).toHaveCount(0);

    await scrollExteriorToHub(page);
    const hud = getHud(page);
    await expect(hud).toHaveAttribute('data-nav-mode', 'hub');

    await hoverAndClickCanvasPoint(page, WING_A_ROW_CANDIDATES);

    let preRenderZones: string[] = [];
    await expect
      .poll(
        async () => {
          const navMode = (await hud.getAttribute('data-nav-mode')) ?? '';
          if (
            preRenderZones.length === 0 &&
            (navMode === 'transitioning' || navMode === 'room')
          ) {
            preRenderZones = (
              (await hud.getAttribute('data-visible-zones')) ?? ''
            )
              .split(',')
              .filter(Boolean);
          }
          return navMode;
        },
        { timeout: 15_000, intervals: [25] }
      )
      .toMatch(/^(transitioning|room)$/);
    expect(preRenderZones).toContain('wing-a-sample');

    await expect
      .poll(async () => hud.getAttribute('data-nav-mode'), {
        timeout: 35_000,
      })
      .toBe('room');

    // Frontal center alignment & culling check inside Wing 01
    const box = await getCanvasBox(page);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    let sawAligned = false;
    for (let step = 0; step < 24; step++) {
      await expect(hud).toHaveAttribute('data-camera-clipped', 'false');
      if ((await hud.getAttribute('data-exhibit-aligned')) === 'true') {
        sawAligned = true;
        break;
      }
      await page.mouse.wheel(0, 120);
      await page.waitForTimeout(240);
    }
    expect(sawAligned).toBe(true);

    await page.waitForTimeout(2200);
    const culledZones = (
      (await hud.getAttribute('data-visible-zones')) ?? ''
    )
      .split(',')
      .filter(Boolean);
    expect(culledZones).toContain('wing-a-sample');
    expect(culledZones).not.toContain('wing-b-sample');

    const contextLostCount = await page.evaluate(
      () => (window as unknown as { __lostCount?: number }).__lostCount ?? 0
    );
    expect(contextLostCount).toBe(0);
    await expect(page.getByText('WebGL Context Interrupted')).toHaveCount(0);

    await page.goto('/curator', { waitUntil: 'load' });
    await expect(
      page.getByRole('heading', { name: 'CURATOR ACCESS' })
    ).toBeVisible();

    const mobileContext = await browser.newContext({
      viewport: { width: 844, height: 390 },
      hasTouch: true,
      isMobile: true,
    });

    try {
      const mobilePage = await mobileContext.newPage();
      const mobileErrors = attachErrorCollectors(mobilePage);

      await mobilePage.goto('/', { waitUntil: 'load' });
      const mobileBox = await getCanvasBox(mobilePage);
      expect(mobileBox.width).toBeGreaterThanOrEqual(800);
      expect(mobileBox.height).toBeGreaterThanOrEqual(370);
      await expect(
        mobilePage.locator('[data-landscape-guard]')
      ).toHaveAttribute('data-landscape-guard', 'hidden');

      const mobileHud = getHud(mobilePage);
      const initialProgress = Number(
        await mobileHud.getAttribute('data-exterior-progress')
      );

      const cdp = await mobileContext.newCDPSession(mobilePage);
      const centerX = Math.round(mobileBox.x + mobileBox.width * 0.5);
      const startY = Math.round(mobileBox.y + mobileBox.height * 0.8);
      const endY = Math.round(mobileBox.y + mobileBox.height * 0.14);

      for (let swipe = 0; swipe < 3; swipe++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ x: centerX, y: startY }],
        });
        for (let s = 1; s <= 12; s++) {
          const y = Math.round(startY + ((endY - startY) * s) / 12);
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x: centerX, y }],
          });
          await mobilePage.waitForTimeout(18);
        }
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchEnd',
          touchPoints: [],
        });
        await mobilePage.waitForTimeout(220);
      }
      await mobilePage.waitForTimeout(550);

      const afterProgress = Number(
        await mobileHud.getAttribute('data-exterior-progress')
      );
      expect(afterProgress).toBeGreaterThan(initialProgress + 0.03);

      const mobileOverflow = await mobilePage.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      );
      expect(mobileOverflow).toBe(true);
      assertNoRuntimeErrors(mobileErrors);
    } finally {
      await mobileContext.close();
    }

    assertNoRuntimeErrors(errors);
  });

  test('TC-28: Platform-Aware Landscape Fullscreen (Android vs iOS) & Manifest', async ({
    browser,
    page,
  }) => {
    test.setTimeout(120_000);
    const pageErrors = attachErrorCollectors(page);

    const manifestRes = await page.request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    const manifestJson = (await manifestRes.json()) as {
      orientation?: string;
      display?: string;
    };
    expect(manifestJson.orientation).toBe('landscape');
    expect(manifestJson.display).toBe('standalone');
    assertNoRuntimeErrors(pageErrors);

    // Android / default mobile portrait renders unblocked with Fullscreen button visible
    const androidPortraitContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });

    try {
      const androidPage = await androidPortraitContext.newPage();
      const androidErrors = attachErrorCollectors(androidPage);

      await androidPage.goto('/', { waitUntil: 'load' });
      await getCanvasBox(androidPage);
      await expect(
        androidPage.locator('[data-landscape-guard]')
      ).toHaveAttribute('data-landscape-guard', 'hidden');
      await expect(
        androidPage.getByRole('button', { name: /layar penuh/i })
      ).toBeVisible();

      const fitsAndroid = await androidPage.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      );
      expect(fitsAndroid).toBe(true);
      assertNoRuntimeErrors(androidErrors);
    } finally {
      await androidPortraitContext.close();
    }

    // Simulated iOS Safari portrait: unblocked initially, guard appears only after tapping Fullscreen
    const iosContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
    });

    try {
      const iosPage = await iosContext.newPage();
      const iosErrors = attachErrorCollectors(iosPage);

      await iosPage.goto('/', { waitUntil: 'load' });
      await getCanvasBox(iosPage);

      const guard = iosPage.locator('[data-landscape-guard]');
      await expect(guard).toHaveAttribute('data-landscape-guard', 'hidden');

      const fullscreenBtn = iosPage.getByRole('button', {
        name: /layar penuh/i,
      });
      await expect(fullscreenBtn).toBeVisible();
      await fullscreenBtn.click();

      await expect(guard).toHaveAttribute('data-landscape-guard', 'visible');
      await expect(
        iosPage.getByText('ROTATE DEVICE TO LANDSCAPE', { exact: true })
      ).toBeVisible();
      await expect(
        iosPage.getByText('OUR STORY IS BEST EXPERIENCED HORIZONTALLY', {
          exact: true,
        })
      ).toBeVisible();
      const cancelBtn = iosPage.getByRole('button', {
        name: /Cancel landscape fullscreen/i,
      });
      await expect(cancelBtn).toBeVisible();

      // Rotate iPhone viewport to landscape -> guard hides automatically
      await iosPage.setViewportSize({ width: 844, height: 390 });
      await expect(guard).toHaveAttribute('data-landscape-guard', 'hidden');

      const landscapeBox = await getCanvasBox(iosPage);
      expect(landscapeBox.width).toBeGreaterThanOrEqual(800);
      expect(landscapeBox.height).toBeGreaterThanOrEqual(370);
      const fitsLandscape = await iosPage.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      );
      expect(fitsLandscape).toBe(true);

      // Rotate back to portrait -> guard reappears, cancel button dismisses it
      await iosPage.setViewportSize({ width: 390, height: 844 });
      await expect(guard).toHaveAttribute('data-landscape-guard', 'visible');
      await cancelBtn.click();
      await expect(guard).toHaveAttribute('data-landscape-guard', 'hidden');

      assertNoRuntimeErrors(iosErrors);
    } finally {
      await iosContext.close();
    }
  });

  test('TC-29: Legacy Future Wishlist Portal Removed', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = attachErrorCollectors(page);

    await page.goto('/', { waitUntil: 'load' });
    await getCanvasBox(page);

    await expect(page.getByText(/THE FUTURE WISHLIST/i)).toHaveCount(0);
    await expect(page.getByText(/NEXT PAVILION/i)).toHaveCount(0);
    await expect(page.locator('a[href="/wishlist"]')).toHaveCount(0);

    await scrollExteriorToHub(page);
    await enterWingFromHub(page, 'wing-b-sample');

    const hud = getHud(page);
    const box = await getCanvasBox(page);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);

    const progressBar = page.getByRole('progressbar', {
      name: /Progres perjalanan ruangan/i,
    });

    for (let step = 0; step < 10; step++) {
      await page.mouse.wheel(0, 220);
      await page.waitForTimeout(110);
      const progress = Number(await progressBar.getAttribute('aria-valuenow'));
      if (progress >= 95) break;
    }

    const finalProgress = Number(await progressBar.getAttribute('aria-valuenow'));
    expect(finalProgress).toBeGreaterThanOrEqual(95);

    await expect(page).toHaveURL(/\/$/);
    await expect(hud).toHaveAttribute('data-camera-clipped', 'false');
    await expect(page.getByText(/THE FUTURE WISHLIST/i)).toHaveCount(0);
    await expect(page.getByText(/NEXT PAVILION/i)).toHaveCount(0);
    await expect(page.locator('a[href="/wishlist"]')).toHaveCount(0);

    assertNoRuntimeErrors(errors);
  });

  test('TC-30: Zero Regression Full 30/30 Suite', async ({
    browser,
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = attachErrorCollectors(page);

    // 1. Strict private protection on wishlist endpoints
    const getWishlist = await page.request.get('/api/wishlist');
    expect(getWishlist.status()).toBe(401);
    const postWishlist = await page.request.post('/api/wishlist', {
      data: { title: 'Unauthorized check' },
    });
    expect(postWishlist.status()).toBe(401);
    const patchWishlist = await page.request.patch(
      '/api/wishlist/nonexistent',
      { data: { status: 'unlocked' } }
    );
    expect(patchWishlist.status()).toBe(401);
    const deleteWishlist = await page.request.delete(
      '/api/wishlist/nonexistent'
    );
    expect(deleteWishlist.status()).toBe(401);

    // 2. Legacy /wishlist redirects to /
    await page.goto('/wishlist', { waitUntil: 'load' });
    await expect(page).toHaveURL(/\/$/);
    await getCanvasBox(page);

    // 3. Public isolation and legacy portal removal
    await expect(
      page.getByRole('button', { name: /CURATOR STUDIO/i })
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /Open Wishlist Ledger/i })
    ).toHaveCount(0);
    await expect(page.locator('a[href="/wishlist"]')).toHaveCount(0);
    await expect(page.getByText(/THE FUTURE WISHLIST/i)).toHaveCount(0);
    await expect(page.getByText(/NEXT PAVILION/i)).toHaveCount(0);

    // 4. WebGL context loss guard, collision integrity, pre-render, and culling
    await page.locator('canvas').evaluate((canvas) => {
      (
        window as unknown as { __lostCount30?: number }
      ).__lostCount30 = 0;
      canvas.addEventListener('webglcontextlost', () => {
        (
          window as unknown as { __lostCount30?: number }
        ).__lostCount30 =
          ((window as unknown as { __lostCount30?: number }).__lostCount30 ??
            0) + 1;
      });
    });

    await scrollExteriorToHub(page);
    const hud = getHud(page);
    await expect(hud).toHaveAttribute('data-nav-mode', 'hub');
    await hoverAndClickCanvasPoint(page, WING_A_ROW_CANDIDATES);

    await expect
      .poll(async () => hud.getAttribute('data-nav-mode'), {
        timeout: 35_000,
      })
      .toBe('room');
    await expect(hud).toHaveAttribute('data-camera-clipped', 'false');

    await page.waitForTimeout(2000);
    const visibleZones = (
      (await hud.getAttribute('data-visible-zones')) ?? ''
    )
      .split(',')
      .filter(Boolean);
    expect(visibleZones).toContain('wing-a-sample');
    expect(visibleZones).not.toContain('wing-b-sample');

    const lostCount = await page.evaluate(
      () => (window as unknown as { __lostCount30?: number }).__lostCount30 ?? 0
    );
    expect(lostCount).toBe(0);
    await expect(page.getByText('WebGL Context Interrupted')).toHaveCount(0);

    // 5. /curator route sanity
    await page.goto('/curator', { waitUntil: 'load' });
    await expect(
      page.getByRole('heading', { name: 'CURATOR ACCESS' })
    ).toBeVisible();
    const curatorFits = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    );
    expect(curatorFits).toBe(true);

    // 6. Mobile landscape guard hidden + touch scroll
    const mobileContext = await browser.newContext({
      viewport: { width: 844, height: 390 },
      hasTouch: true,
      isMobile: true,
    });

    try {
      const mobilePage = await mobileContext.newPage();
      const mobileErrors = attachErrorCollectors(mobilePage);

      await mobilePage.goto('/', { waitUntil: 'load' });
      await expect(
        mobilePage.locator('[data-landscape-guard]')
      ).toHaveAttribute('data-landscape-guard', 'hidden');

      const mobileBox = await getCanvasBox(mobilePage);
      const mobileHud = getHud(mobilePage);
      const initialProgress = Number(
        await mobileHud.getAttribute('data-exterior-progress')
      );

      const cdp = await mobileContext.newCDPSession(mobilePage);
      const centerX = Math.round(mobileBox.x + mobileBox.width * 0.5);
      const startY = Math.round(mobileBox.y + mobileBox.height * 0.8);
      const endY = Math.round(mobileBox.y + mobileBox.height * 0.14);

      for (let swipe = 0; swipe < 3; swipe++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ x: centerX, y: startY }],
        });
        for (let s = 1; s <= 12; s++) {
          const y = Math.round(startY + ((endY - startY) * s) / 12);
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x: centerX, y }],
          });
          await mobilePage.waitForTimeout(18);
        }
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchEnd',
          touchPoints: [],
        });
        await mobilePage.waitForTimeout(220);
      }
      await mobilePage.waitForTimeout(550);

      const afterProgress = Number(
        await mobileHud.getAttribute('data-exterior-progress')
      );
      expect(afterProgress).toBeGreaterThan(initialProgress + 0.03);
      const mobileOverflow = await mobilePage.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      );
      expect(mobileOverflow).toBe(true);
      assertNoRuntimeErrors(mobileErrors);
    } finally {
      await mobileContext.close();
    }

    assertNoRuntimeErrors(errors);
  });

  test('TC-31: Blender .glb & Local Draco Asset Delivery Integrity', async ({
    page,
  }) => {
    test.setTimeout(90_000);

    const exteriorRes = await page.request.get('/models/museum-exterior.glb');
    expect(exteriorRes.status()).toBe(200);
    const exteriorBuf = await exteriorRes.body();
    expect(exteriorBuf.length).toBeGreaterThan(1024);
    expect(exteriorBuf.subarray(0, 4).toString('ascii')).toBe('glTF');

    const hubRes = await page.request.get('/models/lobby-hub.glb');
    expect(hubRes.status()).toBe(200);
    const hubBuf = await hubRes.body();
    expect(hubBuf.length).toBeGreaterThan(1024);
    expect(hubBuf.subarray(0, 4).toString('ascii')).toBe('glTF');

    const combinedGlbBytes = exteriorBuf.length + hubBuf.length;
    expect(combinedGlbBytes).toBeLessThan(2_600_000);

    const dracoWasmRes = await page.request.get('/draco/draco_decoder.wasm');
    expect(dracoWasmRes.status()).toBe(200);
    const dracoWasmBuf = await dracoWasmRes.body();
    expect(dracoWasmBuf.length).toBeGreaterThan(1024);
    expect([...dracoWasmBuf.subarray(0, 4)]).toEqual([0x00, 0x61, 0x73, 0x6d]);

    const dracoJsRes = await page.request.get('/draco/draco_decoder.js');
    expect(dracoJsRes.status()).toBe(200);
    expect((await dracoJsRes.body()).length).toBeGreaterThan(1024);

    const dracoWrapperRes = await page.request.get(
      '/draco/draco_wasm_wrapper.js'
    );
    expect(dracoWrapperRes.status()).toBe(200);
    expect((await dracoWrapperRes.body()).length).toBeGreaterThan(1024);

    const errors = attachErrorCollectors(page);
    const fallbackWarnings: string[] = [];
    const externalDracoRequests: string[] = [];

    page.on('console', (msg) => {
      if (
        msg.type() === 'warning' &&
        msg.text().includes('[GlbErrorBoundary]')
      ) {
        fallbackWarnings.push(msg.text());
      }
    });

    page.on('request', (req) => {
      if (/gstatic\.com\/draco/i.test(req.url())) {
        externalDracoRequests.push(req.url());
      }
    });

    const exteriorLoaded = page.waitForResponse(
      (res) =>
        res.url().includes('/models/museum-exterior.glb') &&
        res.request().method() === 'GET'
    );
    const hubLoaded = page.waitForResponse(
      (res) =>
        res.url().includes('/models/lobby-hub.glb') &&
        res.request().method() === 'GET'
    );

    await page.goto('/', { waitUntil: 'load' });
    const [extResp, hubResp] = await Promise.all([exteriorLoaded, hubLoaded]);
    expect(extResp.status()).toBe(200);
    expect(hubResp.status()).toBe(200);

    await getCanvasBox(page);
    await page.waitForTimeout(800);

    expect(
      fallbackWarnings,
      `Unexpected GLB ErrorBoundary fallback: ${fallbackWarnings.join(' | ')}`
    ).toEqual([]);
    expect(
      externalDracoRequests,
      `Unexpected external Draco CDN requests: ${externalDracoRequests.join(' | ')}`
    ).toEqual([]);
    assertNoRuntimeErrors(errors);
  });

  test('TC-32: Zero Regression Full 32/32 Experience Audit', async ({
    browser,
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = attachErrorCollectors(page);
    const fallbackWarnings: string[] = [];
    const externalDracoRequests: string[] = [];

    page.on('console', (msg) => {
      if (
        msg.type() === 'warning' &&
        msg.text().includes('[GlbErrorBoundary]')
      ) {
        fallbackWarnings.push(msg.text());
      }
    });
    page.on('request', (req) => {
      if (/gstatic\.com\/draco/i.test(req.url())) {
        externalDracoRequests.push(req.url());
      }
    });

    // 1. Strict private protection on wishlist endpoints
    const getWishlist = await page.request.get('/api/wishlist');
    expect(getWishlist.status()).toBe(401);
    const postWishlist = await page.request.post('/api/wishlist', {
      data: { title: 'Unauthorized audit probe' },
    });
    expect(postWishlist.status()).toBe(401);
    const patchWishlist = await page.request.patch(
      '/api/wishlist/nonexistent',
      { data: { status: 'unlocked' } }
    );
    expect(patchWishlist.status()).toBe(401);
    const deleteWishlist = await page.request.delete(
      '/api/wishlist/nonexistent'
    );
    expect(deleteWishlist.status()).toBe(401);

    // 2. Load / and wait for both local Blender .glb assets
    const exteriorLoaded = page.waitForResponse(
      (res) =>
        res.url().includes('/models/museum-exterior.glb') &&
        res.request().method() === 'GET'
    );
    const hubLoaded = page.waitForResponse(
      (res) =>
        res.url().includes('/models/lobby-hub.glb') &&
        res.request().method() === 'GET'
    );

    await page.goto('/', { waitUntil: 'load' });
    const [extResp, hubResp] = await Promise.all([exteriorLoaded, hubLoaded]);
    expect(extResp.status()).toBe(200);
    expect(hubResp.status()).toBe(200);

    await getCanvasBox(page);

    await page.locator('canvas').evaluate((canvas) => {
      (
        window as unknown as { __lostCount32?: number }
      ).__lostCount32 = 0;
      canvas.addEventListener('webglcontextlost', () => {
        (
          window as unknown as { __lostCount32?: number }
        ).__lostCount32 =
          ((window as unknown as { __lostCount32?: number }).__lostCount32 ??
            0) + 1;
      });
    });

    // 3. Exterior .glb -> Hub .glb with collision guard
    await scrollExteriorToHub(page);
    const hud = getHud(page);
    await expect(hud).toHaveAttribute('data-nav-mode', 'hub');
    await expect(hud).toHaveAttribute('data-camera-clipped', 'false');

    // 4. Directory Map -> Wing A with instant 0ms pre-render
    await hoverAndClickCanvasPoint(page, WING_A_ROW_CANDIDATES);

    let preRenderZones: string[] = [];
    await expect
      .poll(
        async () => {
          const navMode = (await hud.getAttribute('data-nav-mode')) ?? '';
          if (
            preRenderZones.length === 0 &&
            (navMode === 'transitioning' || navMode === 'room')
          ) {
            preRenderZones = (
              (await hud.getAttribute('data-visible-zones')) ?? ''
            )
              .split(',')
              .filter(Boolean);
          }
          return navMode;
        },
        { timeout: 15_000, intervals: [25] }
      )
      .toMatch(/^(transitioning|room)$/);
    expect(preRenderZones).toContain('wing-a-sample');

    await expect
      .poll(async () => hud.getAttribute('data-nav-mode'), {
        timeout: 35_000,
      })
      .toBe('room');

    // 5. Frontal center view & collision guard inside Wing A
    const box = await getCanvasBox(page);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    let sawAligned = false;
    for (let step = 0; step < 24; step++) {
      await expect(hud).toHaveAttribute('data-camera-clipped', 'false');
      if ((await hud.getAttribute('data-exhibit-aligned')) === 'true') {
        sawAligned = true;
        break;
      }
      await page.mouse.wheel(0, 120);
      await page.waitForTimeout(240);
    }
    expect(sawAligned).toBe(true);

    // 6. Culling 1.5s hysteresis verification
    await page.waitForTimeout(2200);
    const culledZones = (
      (await hud.getAttribute('data-visible-zones')) ?? ''
    )
      .split(',')
      .filter(Boolean);
    expect(culledZones).toContain('wing-a-sample');
    expect(culledZones).not.toContain('exterior');
    expect(culledZones).not.toContain('wing-b-sample');

    const lostCount = await page.evaluate(
      () => (window as unknown as { __lostCount32?: number }).__lostCount32 ?? 0
    );
    expect(lostCount).toBe(0);
    await expect(page.getByText('WebGL Context Interrupted')).toHaveCount(0);

    // 7. /curator route sanity
    await page.goto('/curator', { waitUntil: 'load' });
    await expect(
      page.getByRole('heading', { name: 'CURATOR ACCESS' })
    ).toBeVisible();
    const curatorFits = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    );
    expect(curatorFits).toBe(true);

    // 8. Platform-aware Android/iOS fullscreen & touch scroll
    const androidContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    try {
      const androidPage = await androidContext.newPage();
      const androidErrors = attachErrorCollectors(androidPage);

      await androidPage.goto('/', { waitUntil: 'load' });
      await getCanvasBox(androidPage);
      await expect(
        androidPage.locator('[data-landscape-guard]')
      ).toHaveAttribute('data-landscape-guard', 'hidden');
      await expect(
        androidPage.getByRole('button', { name: /layar penuh/i })
      ).toBeVisible();
      const fitsAndroid = await androidPage.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      );
      expect(fitsAndroid).toBe(true);
      assertNoRuntimeErrors(androidErrors);
    } finally {
      await androidContext.close();
    }

    const iosContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
    });
    try {
      const iosPage = await iosContext.newPage();
      const iosErrors = attachErrorCollectors(iosPage);

      await iosPage.goto('/', { waitUntil: 'load' });
      await getCanvasBox(iosPage);
      const guard = iosPage.locator('[data-landscape-guard]');
      await expect(guard).toHaveAttribute('data-landscape-guard', 'hidden');

      await iosPage.getByRole('button', { name: /layar penuh/i }).click();
      await expect(guard).toHaveAttribute('data-landscape-guard', 'visible');
      await expect(
        iosPage.getByText('ROTATE DEVICE TO LANDSCAPE', { exact: true })
      ).toBeVisible();

      await iosPage.setViewportSize({ width: 844, height: 390 });
      await expect(guard).toHaveAttribute('data-landscape-guard', 'hidden');

      const iosBox = await getCanvasBox(iosPage);
      const iosHud = getHud(iosPage);
      const initialProgress = Number(
        await iosHud.getAttribute('data-exterior-progress')
      );

      const cdp = await iosContext.newCDPSession(iosPage);
      const centerX = Math.round(iosBox.x + iosBox.width * 0.5);
      const startY = Math.round(iosBox.y + iosBox.height * 0.8);
      const endY = Math.round(iosBox.y + iosBox.height * 0.14);

      for (let swipe = 0; swipe < 3; swipe++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ x: centerX, y: startY }],
        });
        for (let s = 1; s <= 12; s++) {
          const y = Math.round(startY + ((endY - startY) * s) / 12);
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x: centerX, y }],
          });
          await iosPage.waitForTimeout(18);
        }
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchEnd',
          touchPoints: [],
        });
        await iosPage.waitForTimeout(220);
      }
      await iosPage.waitForTimeout(550);

      const afterProgress = Number(
        await iosHud.getAttribute('data-exterior-progress')
      );
      expect(afterProgress).toBeGreaterThan(initialProgress + 0.03);
      const fitsIosLandscape = await iosPage.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      );
      expect(fitsIosLandscape).toBe(true);
      assertNoRuntimeErrors(iosErrors);
    } finally {
      await iosContext.close();
    }

    expect(
      fallbackWarnings,
      `Unexpected GLB ErrorBoundary fallback: ${fallbackWarnings.join(' | ')}`
    ).toEqual([]);
    expect(
      externalDracoRequests,
      `Unexpected external Draco CDN requests: ${externalDracoRequests.join(' | ')}`
    ).toEqual([]);
    assertNoRuntimeErrors(errors);
  });

  test('TC-33: Photorealistic PBR Texture Delivery & Zero Rendering Errors', async ({
    page,
  }) => {
    test.setTimeout(150_000);

    const requiredPbrFiles = [
      'stone_albedo.webp',
      'stone_normal.webp',
      'stone_roughness.webp',
      'plaster_albedo.webp',
      'plaster_normal.webp',
      'plaster_roughness.webp',
      'brass_normal.webp',
      'brass_roughness.webp',
      'leather_normal.webp',
      'leather_roughness.webp',
    ] as const;

    let totalPbrBytes = 0;
    for (const fileName of requiredPbrFiles) {
      const res = await page.request.get(`/textures/pbr/${fileName}`);
      expect(res.status(), `Expected 200 for /textures/pbr/${fileName}`).toBe(
        200
      );
      const buf = await res.body();
      expect(
        buf.length,
        `Expected > 1 KB for /textures/pbr/${fileName}`
      ).toBeGreaterThan(1024);
      expect(buf.subarray(0, 4).toString('ascii')).toBe('RIFF');
      expect(buf.subarray(8, 12).toString('ascii')).toBe('WEBP');
      totalPbrBytes += buf.length;
    }
    expect(totalPbrBytes).toBeLessThan(1_887_436);

    const errors = attachErrorCollectors(page);
    const webglWarnings: string[] = [];
    const fallbackWarnings: string[] = [];
    const fetchedPbr = new Set<string>();

    page.on('console', (msg) => {
      const text = msg.text();
      if (
        /THREE\.WebGLProgram|Shader Error|WebGL:\s*INVALID_/i.test(text)
      ) {
        webglWarnings.push(`[${msg.type()}] ${text}`);
      }
      if (msg.type() === 'warning' && text.includes('[GlbErrorBoundary]')) {
        fallbackWarnings.push(text);
      }
    });

    page.on('response', (res) => {
      const url = res.url();
      if (url.includes('/textures/pbr/') && res.status() === 200) {
        const match = /\/textures\/pbr\/([^/?#]+)/.exec(url);
        if (match) {
          fetchedPbr.add(match[1]);
        }
      }
    });

    await page.goto('/', { waitUntil: 'load' });
    await getCanvasBox(page);

    await page.locator('canvas').evaluate((canvas) => {
      (
        window as unknown as { __lostCount33?: number }
      ).__lostCount33 = 0;
      canvas.addEventListener('webglcontextlost', () => {
        (
          window as unknown as { __lostCount33?: number }
        ).__lostCount33 =
          ((window as unknown as { __lostCount33?: number }).__lostCount33 ??
            0) + 1;
      });
    });

    // Journey: Exterior -> Hub -> Wing A
    await scrollExteriorToHub(page);
    const hud = getHud(page);
    await expect(hud).toHaveAttribute('data-nav-mode', 'hub');
    await expect(hud).toHaveAttribute('data-camera-clipped', 'false');

    await enterWingFromHub(page, 'wing-a-sample');
    await expect(hud).toHaveAttribute('data-nav-mode', 'room');
    await expect(hud).toHaveAttribute('data-active-room', 'wing-a-sample');
    await expect(hud).toHaveAttribute('data-camera-clipped', 'false');

    await page.waitForTimeout(600);

    expect(fetchedPbr.has('stone_albedo.webp')).toBe(true);
    expect(fetchedPbr.has('plaster_albedo.webp')).toBe(true);
    expect(fetchedPbr.has('brass_normal.webp')).toBe(true);

    const lostCount = await page.evaluate(
      () => (window as unknown as { __lostCount33?: number }).__lostCount33 ?? 0
    );
    expect(lostCount).toBe(0);
    await expect(page.getByText('WebGL Context Interrupted')).toHaveCount(0);

    expect(
      fallbackWarnings,
      `Unexpected GLB ErrorBoundary fallback: ${fallbackWarnings.join(' | ')}`
    ).toEqual([]);
    expect(
      webglWarnings,
      `Unexpected WebGL shader warning/error: ${webglWarnings.join(' | ')}`
    ).toEqual([]);
    assertNoRuntimeErrors(errors);
  });

  test('TC-34: Motivated Lighting, Wall-Wash & Tyndall Dust Shader Integrity', async ({
    page,
  }) => {
    test.setTimeout(180_000);

    const errors = attachErrorCollectors(page);
    const webglWarnings: string[] = [];
    const fallbackWarnings: string[] = [];

    page.on('console', (msg) => {
      const text = msg.text();
      if (
        (msg.type() === 'warning' || msg.type() === 'error') &&
        /THREE\.WebGLProgram|Shader Error|WebGL:\s*INVALID_|GL_INVALID_/i.test(
          text
        )
      ) {
        webglWarnings.push(`[${msg.type()}] ${text}`);
      }
      if (msg.type() === 'warning' && text.includes('[GlbErrorBoundary]')) {
        fallbackWarnings.push(text);
      }
    });

    await page.goto('/', { waitUntil: 'load' });
    await getCanvasBox(page);

    await page.locator('canvas').evaluate((canvas) => {
      (window as unknown as { __lostCount34?: number }).__lostCount34 = 0;
      canvas.addEventListener('webglcontextlost', () => {
        (window as unknown as { __lostCount34?: number }).__lostCount34 =
          ((window as unknown as { __lostCount34?: number }).__lostCount34 ??
            0) + 1;
      });
    });

    const hud = getHud(page);

    // 1. Exterior: pillar floor uplights, uplight volumetric shafts, portal spill & Tyndall dust
    await expect(hud).toHaveAttribute('data-nav-mode', 'exterior');
    await page.waitForTimeout(500);

    // 2. Exterior -> Hub: skylight diffuser, volumetric shaft, floor pool, monument rail light & dust
    await scrollExteriorToHub(page);
    await expect(hud).toHaveAttribute('data-nav-mode', 'hub');
    await expect(hud).toHaveAttribute('data-camera-clipped', 'false');
    await page.waitForTimeout(500);

    // 3. Hub -> Wing A: track spotlights, cones, wall-wash scallops, floor pools & Tyndall dust
    await enterWingFromHub(page, 'wing-a-sample');
    await expect(hud).toHaveAttribute('data-nav-mode', 'room');
    await expect(hud).toHaveAttribute('data-active-room', 'wing-a-sample');

    const box = await getCanvasBox(page);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    let sawAligned = false;
    for (let step = 0; step < 24; step++) {
      await expect(hud).toHaveAttribute('data-camera-clipped', 'false');
      if ((await hud.getAttribute('data-exhibit-aligned')) === 'true') {
        sawAligned = true;
        break;
      }
      await page.mouse.wheel(0, 120);
      await page.waitForTimeout(240);
    }
    expect(sawAligned).toBe(true);
    await page.waitForTimeout(500);

    // 4. Return to Hub
    await page.getByRole('button', { name: /RETURN TO HUB/i }).click();
    await expect
      .poll(async () => hud.getAttribute('data-nav-mode'), {
        timeout: 35_000,
      })
      .toBe('hub');
    await expect(hud).toHaveAttribute('data-active-room', '');
    await page.waitForTimeout(700);

    // 5. Hub -> Wing B: verify second wing motivated lights & shaders
    await enterWingFromHub(page, 'wing-b-sample');
    await expect(hud).toHaveAttribute('data-nav-mode', 'room');
    await expect(hud).toHaveAttribute('data-active-room', 'wing-b-sample');
    await expect(hud).toHaveAttribute('data-camera-clipped', 'false');

    await scrollCanvasWheel(page, 120, 4, 140);
    await page.waitForTimeout(500);

    // 6. Final WebGL / shader / context-loss integrity checks
    const lostCount = await page.evaluate(
      () => (window as unknown as { __lostCount34?: number }).__lostCount34 ?? 0
    );
    expect(lostCount).toBe(0);
    await expect(page.getByText('WebGL Context Interrupted')).toHaveCount(0);

    expect(
      fallbackWarnings,
      `Unexpected GLB ErrorBoundary fallback: ${fallbackWarnings.join(' | ')}`
    ).toEqual([]);
    expect(
      webglWarnings,
      `Unexpected WebGL shader warning/error: ${webglWarnings.join(' | ')}`
    ).toEqual([]);
    assertNoRuntimeErrors(errors);
  });

  test('TC-35: Modular Gallery Kit .glb Integrity & Wing Rendering Check', async ({
    page,
  }) => {
    test.setTimeout(180_000);

    const kitRes = await page.request.get('/models/gallery-kit.glb');
    expect(kitRes.status()).toBe(200);
    const kitBuf = await kitRes.body();
    expect(kitBuf.length).toBeGreaterThan(1024);
    expect(kitBuf.length).toBeLessThan(950_000);
    expect(kitBuf.subarray(0, 4).toString('ascii')).toBe('glTF');

    const errors = attachErrorCollectors(page);
    const webglWarnings: string[] = [];
    const fallbackWarnings: string[] = [];
    const externalDracoRequests: string[] = [];
    let galleryKitStatus: number | null = null;

    page.on('console', (msg) => {
      const text = msg.text();
      if (
        (msg.type() === 'warning' || msg.type() === 'error') &&
        /THREE\.WebGLProgram|Shader Error|WebGL:\s*INVALID_|GL_INVALID_/i.test(
          text
        )
      ) {
        webglWarnings.push(`[${msg.type()}] ${text}`);
      }
      if (msg.type() === 'warning' && text.includes('[GlbErrorBoundary]')) {
        fallbackWarnings.push(text);
      }
    });

    page.on('request', (req) => {
      if (/gstatic\.com\/draco/i.test(req.url())) {
        externalDracoRequests.push(req.url());
      }
    });

    page.on('response', (res) => {
      if (
        res.url().includes('/models/gallery-kit.glb') &&
        res.request().method() === 'GET'
      ) {
        galleryKitStatus = res.status();
      }
    });

    await page.goto('/', { waitUntil: 'load' });
    await getCanvasBox(page);

    await page.locator('canvas').evaluate((canvas) => {
      (window as unknown as { __lostCount35?: number }).__lostCount35 = 0;
      canvas.addEventListener('webglcontextlost', () => {
        (window as unknown as { __lostCount35?: number }).__lostCount35 =
          ((window as unknown as { __lostCount35?: number }).__lostCount35 ??
            0) + 1;
      });
    });

    // 1. Exterior -> Hub -> Wing A
    await scrollExteriorToHub(page);
    const hud = getHud(page);
    await expect(hud).toHaveAttribute('data-nav-mode', 'hub');
    await expect(hud).toHaveAttribute('data-camera-clipped', 'false');

    await enterWingFromHub(page, 'wing-a-sample');
    await expect(hud).toHaveAttribute('data-nav-mode', 'room');
    await expect(hud).toHaveAttribute('data-active-room', 'wing-a-sample');

    // 2. Scroll to frontal alignment inside Wing A
    const box = await getCanvasBox(page);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    let sawAligned = false;
    for (let step = 0; step < 24; step++) {
      await expect(hud).toHaveAttribute('data-camera-clipped', 'false');
      if ((await hud.getAttribute('data-exhibit-aligned')) === 'true') {
        sawAligned = true;
        break;
      }
      await page.mouse.wheel(0, 120);
      await page.waitForTimeout(240);
    }
    expect(sawAligned).toBe(true);
    await page.waitForTimeout(450);

    // 3. Open InspectDrawer on aligned exhibit and close via Escape
    await hoverAndClickCanvasPoint(page, [
      ...CENTER_EXHIBIT_CANDIDATES,
      ...LEFT_EXHIBIT_CANDIDATES,
    ]);
    const drawer = page.locator('aside[role="dialog"]');
    await expect(drawer).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await page.waitForTimeout(350);

    // 4. Return to Hub -> Wing B
    await page.getByRole('button', { name: /RETURN TO HUB/i }).click();
    await expect
      .poll(async () => hud.getAttribute('data-nav-mode'), {
        timeout: 35_000,
      })
      .toBe('hub');
    await expect(hud).toHaveAttribute('data-active-room', '');
    await page.waitForTimeout(700);

    await enterWingFromHub(page, 'wing-b-sample');
    await expect(hud).toHaveAttribute('data-nav-mode', 'room');
    await expect(hud).toHaveAttribute('data-active-room', 'wing-b-sample');
    await expect(hud).toHaveAttribute('data-camera-clipped', 'false');

    await scrollCanvasWheel(page, 120, 4, 140);
    await expect(hud).toHaveAttribute('data-camera-clipped', 'false');

    // 5. Final asset delivery, WebGL, shader, fallback, and context-loss assertions
    expect(galleryKitStatus).toBe(200);
    const lostCount = await page.evaluate(
      () => (window as unknown as { __lostCount35?: number }).__lostCount35 ?? 0
    );
    expect(lostCount).toBe(0);
    await expect(page.getByText('WebGL Context Interrupted')).toHaveCount(0);

    expect(
      fallbackWarnings,
      `Unexpected GLB ErrorBoundary fallback: ${fallbackWarnings.join(' | ')}`
    ).toEqual([]);
    expect(
      externalDracoRequests,
      `Unexpected external Draco CDN requests: ${externalDracoRequests.join(' | ')}`
    ).toEqual([]);
    expect(
      webglWarnings,
      `Unexpected WebGL shader warning/error: ${webglWarnings.join(' | ')}`
    ).toEqual([]);
    assertNoRuntimeErrors(errors);
  });

  test('TC-36: Blender Wishlist Book .glb Integrity & Public Lazy-Isolation', async ({
    page,
  }) => {
    test.setTimeout(90_000);

    const bookKitRes = await page.request.get('/models/wishlist-book-kit.glb');
    expect(bookKitRes.status()).toBe(200);
    const bookKitBuf = await bookKitRes.body();
    expect(bookKitBuf.length).toBeGreaterThan(1024);
    expect(bookKitBuf.length).toBeLessThan(650_000);
    expect(bookKitBuf.subarray(0, 4).toString('ascii')).toBe('glTF');

    const errors = attachErrorCollectors(page);
    const wishlistBookKitRequests: string[] = [];
    const externalDracoRequests: string[] = [];
    const fallbackWarnings: string[] = [];
    const webglWarnings: string[] = [];

    page.on('console', (msg) => {
      const text = msg.text();
      if (
        (msg.type() === 'warning' || msg.type() === 'error') &&
        /THREE\.WebGLProgram|Shader Error|WebGL:\s*INVALID_|GL_INVALID_/i.test(
          text
        )
      ) {
        webglWarnings.push(`[${msg.type()}] ${text}`);
      }
      if (msg.type() === 'warning' && text.includes('[GlbErrorBoundary]')) {
        fallbackWarnings.push(text);
      }
    });

    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('/models/wishlist-book-kit.glb')) {
        wishlistBookKitRequests.push(url);
      }
      if (/gstatic\.com\/draco/i.test(url)) {
        externalDracoRequests.push(url);
      }
    });

    await page.goto('/', { waitUntil: 'load' });
    await getCanvasBox(page);

    await page.locator('canvas').evaluate((canvas) => {
      (window as unknown as { __lostCount36?: number }).__lostCount36 = 0;
      canvas.addEventListener('webglcontextlost', () => {
        (window as unknown as { __lostCount36?: number }).__lostCount36 =
          ((window as unknown as { __lostCount36?: number }).__lostCount36 ??
            0) + 1;
      });
    });

    await scrollExteriorToHub(page);
    const hud = getHud(page);
    await expect(hud).toHaveAttribute('data-nav-mode', 'hub');
    await page.waitForTimeout(800);

    expect(
      wishlistBookKitRequests,
      `Public visitor unexpectedly downloaded wishlist-book-kit.glb: ${wishlistBookKitRequests.join(' | ')}`
    ).toEqual([]);

    const lostCount = await page.evaluate(
      () => (window as unknown as { __lostCount36?: number }).__lostCount36 ?? 0
    );
    expect(lostCount).toBe(0);
    await expect(page.getByText('WebGL Context Interrupted')).toHaveCount(0);

    expect(
      fallbackWarnings,
      `Unexpected GLB ErrorBoundary fallback: ${fallbackWarnings.join(' | ')}`
    ).toEqual([]);
    expect(
      externalDracoRequests,
      `Unexpected external Draco CDN requests: ${externalDracoRequests.join(' | ')}`
    ).toEqual([]);
    expect(
      webglWarnings,
      `Unexpected WebGL shader warning/error: ${webglWarnings.join(' | ')}`
    ).toEqual([]);
    assertNoRuntimeErrors(errors);
  });

  test('TC-37: Editorial Preloader 00% -> 100% & Spatial Audio Transition Stability', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = attachErrorCollectors(page);
    const webAudioErrors: string[] = [];

    page.on('console', (msg) => {
      const text = msg.text();
      if (
        /AudioContext|BiquadFilter|InvalidStateError|NotAllowedError.*audio|Web Audio/i.test(
          text
        ) &&
        msg.type() === 'error'
      ) {
        webAudioErrors.push(text);
      }
    });

    await page.goto('/', { waitUntil: 'load' });

    const preloader = page.locator('[data-preloader-state]');
    await expect
      .poll(
        async () => {
          const count = await preloader.count();
          if (count === 0) return 'unmounted';
          return (await preloader.first().getAttribute('data-preloader-state')) ?? '';
        },
        { timeout: 15_000, intervals: [100] }
      )
      .toMatch(/^(done|unmounted)$/);

    await expect(
      page.locator('[data-preloader-state="loading"]')
    ).toHaveCount(0);

    const box = await getCanvasBox(page);
    expect(box.width).toBeGreaterThan(0);
    expect(box.height).toBeGreaterThan(0);

    await page.locator('canvas').evaluate((canvas) => {
      (window as unknown as { __lostCount37?: number }).__lostCount37 = 0;
      canvas.addEventListener('webglcontextlost', () => {
        (window as unknown as { __lostCount37?: number }).__lostCount37 =
          ((window as unknown as { __lostCount37?: number }).__lostCount37 ??
            0) + 1;
      });
    });

    const hud = getHud(page);
    await expect(hud).toHaveAttribute('data-nav-mode', 'exterior');

    // First gesture unlocks Web Audio / Howler without being blocked by preloader
    await scrollCanvasWheel(page, 120, 2, 100);

    const audioBtn = page.getByRole('button', { name: /audio galeri/i });
    await expect(audioBtn).toBeVisible();
    await expect(audioBtn).toContainText('SOUND ON');
    await expect(audioBtn).toHaveAttribute('aria-pressed', 'true');

    await audioBtn.click();
    await expect(audioBtn).toContainText('SOUND OFF');
    await expect(audioBtn).toHaveAttribute('aria-pressed', 'false');

    await audioBtn.click();
    await expect(audioBtn).toContainText('SOUND ON');
    await expect(audioBtn).toHaveAttribute('aria-pressed', 'true');

    // Zone transitions: Exterior -> Hub -> Wing A -> Return to Hub
    await scrollExteriorToHub(page);
    await expect(hud).toHaveAttribute('data-nav-mode', 'hub');

    await enterWingFromHub(page, 'wing-a-sample');
    await expect(hud).toHaveAttribute('data-nav-mode', 'room');
    await expect(hud).toHaveAttribute('data-active-room', 'wing-a-sample');

    await page.getByRole('button', { name: /RETURN TO HUB/i }).click();
    await expect
      .poll(async () => hud.getAttribute('data-nav-mode'), {
        timeout: 35_000,
      })
      .toBe('hub');
    await expect(hud).toHaveAttribute('data-active-room', '');

    // Confirm audio toggle remains responsive after full acoustic zone cycle
    await audioBtn.click();
    await expect(audioBtn).toContainText('SOUND OFF');
    await expect(audioBtn).toHaveAttribute('aria-pressed', 'false');

    await audioBtn.click();
    await expect(audioBtn).toContainText('SOUND ON');
    await expect(audioBtn).toHaveAttribute('aria-pressed', 'true');

    const lostCount = await page.evaluate(
      () => (window as unknown as { __lostCount37?: number }).__lostCount37 ?? 0
    );
    expect(lostCount).toBe(0);
    await expect(page.getByText('WebGL Context Interrupted')).toHaveCount(0);
    expect(
      webAudioErrors,
      `Unexpected Web Audio error: ${webAudioErrors.join(' | ')}`
    ).toEqual([]);
    assertNoRuntimeErrors(errors);
  });

  test('TC-38: Zero-Dummy Production Readiness & Empty-State Safety Audit', async ({
    page,
  }) => {
    test.setTimeout(90_000);

    // 1. Verify E2E mode serves explicit e2e-fixture source (never legacy sandbox)
    const museumRes = await page.request.get('/api/museum');
    expect(museumRes.status()).toBe(200);
    const museumJson = (await museumRes.json()) as {
      source?: string;
      rooms?: unknown[];
    };
    expect(museumJson.source).toBe('e2e-fixture');
    expect(museumJson.source).not.toBe('sandbox');
    expect(Array.isArray(museumJson.rooms)).toBe(true);
    expect(museumJson.rooms!.length).toBeGreaterThanOrEqual(2);

    // 2. Intercept /api/museum to simulate an empty production Neon database
    const errors = attachErrorCollectors(page);
    await page.route('**/api/museum', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Cache-Control': 'no-store' },
        body: JSON.stringify({ source: 'database', rooms: [] }),
      });
    });

    await page.goto('/', { waitUntil: 'load' });

    const preloader = page.locator('[data-preloader-state]');
    await expect
      .poll(
        async () => {
          const count = await preloader.count();
          if (count === 0) return 'unmounted';
          return (await preloader.first().getAttribute('data-preloader-state')) ?? '';
        },
        { timeout: 15_000, intervals: [100] }
      )
      .toMatch(/^(done|unmounted)$/);

    await getCanvasBox(page);
    await page.locator('canvas').evaluate((canvas) => {
      (window as unknown as { __lostCount38?: number }).__lostCount38 = 0;
      canvas.addEventListener('webglcontextlost', () => {
        (window as unknown as { __lostCount38?: number }).__lostCount38 =
          ((window as unknown as { __lostCount38?: number }).__lostCount38 ??
            0) + 1;
      });
    });

    const hud = getHud(page);
    await expect(hud).toHaveAttribute('data-nav-mode', 'exterior');

    // Scroll Exterior -> Empty Lobby Hub and verify zero clipping/errors
    await scrollExteriorToHub(page);
    await expect(hud).toHaveAttribute('data-nav-mode', 'hub');
    await expect(hud).toHaveAttribute('data-camera-zone', 'hub');
    await expect(hud).toHaveAttribute('data-camera-clipped', 'false');
    await expect(hud).toHaveAttribute('data-active-room', '');

    await dragLookAround(page, 120, 30, 10);
    await page.waitForTimeout(400);
    await expect(hud).toHaveAttribute('data-nav-mode', 'hub');
    await expect(hud).toHaveAttribute('data-camera-clipped', 'false');

    const lostCount = await page.evaluate(
      () => (window as unknown as { __lostCount38?: number }).__lostCount38 ?? 0
    );
    expect(lostCount).toBe(0);
    await expect(page.getByText('WebGL Context Interrupted')).toHaveCount(0);
    assertNoRuntimeErrors(errors);
  });
});
