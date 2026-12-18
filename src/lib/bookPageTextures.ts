import * as THREE from 'three';
import type { WishlistItem } from '@/data/wishlist.config';
import {
  BOOK_PAGE_TEX_HEIGHT,
  BOOK_PAGE_TEX_WIDTH,
  BOOK_TEXT_LEFT_X,
  LINES_PER_PAGE,
  getBookLineFont,
  getLineBandYNorm,
  getLineRuleY,
  type BookLineRole,
  type BookPageModel,
  type TextWidthMeasurer,
} from '@/lib/bookPagination';

export const PAGE_TEX_WIDTH = BOOK_PAGE_TEX_WIDTH;
export const PAGE_TEX_HEIGHT = BOOK_PAGE_TEX_HEIGHT;

export interface BookFontSet {
  serif: string;
  calligraphy: string;
  handwriting: string;
  sans: string;
}

export interface LeatherPbrTextures {
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface RenderBookPageOptions {
  fonts: BookFontSet;
  isLoading?: boolean;
  pendingDeleteId?: string | null;
  mirrored?: boolean;
}

export type PageHitResult =
  | { kind: 'toggle'; item: WishlistItem }
  | { kind: 'delete'; item: WishlistItem }
  | { kind: 'flip' };

function cleanCssFontVar(rawValue: string, fallback: string): string {
  const trimmed = rawValue.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

export function resolveBookFonts(): BookFontSet {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      serif: '"Playfair Display", Georgia, serif',
      calligraphy: '"Pinyon Script", cursive',
      handwriting: '"Dancing Script", cursive',
      sans: 'Inter, -apple-system, sans-serif',
    };
  }

  const rootStyle = getComputedStyle(document.documentElement);
  const playfair = cleanCssFontVar(
    rootStyle.getPropertyValue('--font-playfair-display'),
    '"Playfair Display"'
  );
  const instrument = cleanCssFontVar(
    rootStyle.getPropertyValue('--font-instrument-serif'),
    '"Instrument Serif"'
  );
  const calligraphy = cleanCssFontVar(
    rootStyle.getPropertyValue('--font-calligraphy'),
    '"Pinyon Script"'
  );
  const handwriting = cleanCssFontVar(
    rootStyle.getPropertyValue('--font-handwriting'),
    '"Dancing Script"'
  );
  const sans = cleanCssFontVar(
    rootStyle.getPropertyValue('--font-inter'),
    'Inter'
  );

  return {
    serif: `${playfair}, ${instrument}, Georgia, serif`,
    calligraphy: `${calligraphy}, cursive`,
    handwriting: `${handwriting}, cursive`,
    sans: `${sans}, -apple-system, sans-serif`,
  };
}

export async function waitForBookFonts(): Promise<BookFontSet> {
  const fonts = resolveBookFonts();
  if (typeof document === 'undefined' || !('fonts' in document)) {
    return fonts;
  }

  try {
    await document.fonts.ready;
    await Promise.allSettled([
      document.fonts.load(`500 64px ${fonts.serif}`, 'Our Story'),
      document.fonts.load(`400 56px ${fonts.calligraphy}`, 'Mulo & Windy'),
      document.fonts.load(`600 42px ${fonts.handwriting}`, 'Our Wishlist'),
      document.fonts.load(`400 34px ${fonts.handwriting}`, 'Archive note'),
    ]);
  } catch {
    // Fallback safely to resolved font families if document.fonts.load rejects.
  }

  return resolveBookFonts();
}

export function createBookTextMeasurer(): TextWidthMeasurer {
  let ctx: CanvasRenderingContext2D | null = null;

  return (text: string, font: string): number => {
    if (typeof document === 'undefined') {
      const sizeMatch = /(\d+(?:\.\d+)?)px/.exec(font);
      const px = sizeMatch ? Number(sizeMatch[1]) : 34;
      return text.length * px * 0.48;
    }

    if (!ctx) {
      const canvas = document.createElement('canvas');
      ctx = canvas.getContext('2d');
    }

    if (!ctx) {
      return text.length * 16;
    }

    ctx.font = font;
    return ctx.measureText(text).width;
  };
}

function configureColorTexture(
  canvas: HTMLCanvasElement,
  anisotropy = 8,
  mirrored = false
): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  if (mirrored) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.repeat.set(-1, 1);
    texture.offset.set(1, 0);
  }
  texture.needsUpdate = true;
  return texture;
}

function createSeededRandom(initialSeed: number): () => number {
  let seed = Math.max(1, initialSeed >>> 0);
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function hashString(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function paintLeatherBase(
  ctx: CanvasRenderingContext2D,
  seedValue: number,
  spineEdge: 'left' | 'right'
): void {
  const bgGrad = ctx.createLinearGradient(0, 0, PAGE_TEX_WIDTH, PAGE_TEX_HEIGHT);
  bgGrad.addColorStop(0, '#261A14');
  bgGrad.addColorStop(0.5, '#1D130F');
  bgGrad.addColorStop(1, '#150D0A');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, PAGE_TEX_WIDTH, PAGE_TEX_HEIGHT);

  const rand = createSeededRandom(seedValue);
  for (let i = 0; i < 4200; i++) {
    const x = rand() * PAGE_TEX_WIDTH;
    const y = rand() * PAGE_TEX_HEIGHT;
    const r = 0.8 + rand() * 1.8;
    ctx.fillStyle =
      rand() > 0.5 ? 'rgba(255, 236, 210, 0.025)' : 'rgba(0, 0, 0, 0.14)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  if (spineEdge === 'left') {
    const spineShadow = ctx.createLinearGradient(0, 0, 88, 0);
    spineShadow.addColorStop(0, 'rgba(8, 5, 4, 0.72)');
    spineShadow.addColorStop(0.45, 'rgba(38, 26, 20, 0.2)');
    spineShadow.addColorStop(0.75, 'rgba(8, 5, 4, 0.42)');
    spineShadow.addColorStop(1, 'rgba(8, 5, 4, 0)');
    ctx.fillStyle = spineShadow;
    ctx.fillRect(0, 0, 88, PAGE_TEX_HEIGHT);
  } else {
    const spineShadow = ctx.createLinearGradient(
      PAGE_TEX_WIDTH - 88,
      0,
      PAGE_TEX_WIDTH,
      0
    );
    spineShadow.addColorStop(0, 'rgba(8, 5, 4, 0)');
    spineShadow.addColorStop(0.25, 'rgba(8, 5, 4, 0.42)');
    spineShadow.addColorStop(0.55, 'rgba(38, 26, 20, 0.2)');
    spineShadow.addColorStop(1, 'rgba(8, 5, 4, 0.72)');
    ctx.fillStyle = spineShadow;
    ctx.fillRect(PAGE_TEX_WIDTH - 88, 0, 88, PAGE_TEX_HEIGHT);
  }

  ctx.save();
  ctx.strokeStyle = 'rgba(200, 169, 126, 0.34)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.strokeRect(56, 54, PAGE_TEX_WIDTH - 108, PAGE_TEX_HEIGHT - 108);
  ctx.restore();

  ctx.strokeStyle = 'rgba(166, 138, 100, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(72, 70, PAGE_TEX_WIDTH - 140, PAGE_TEX_HEIGHT - 140);
}

function paintCottonPaperBase(
  ctx: CanvasRenderingContext2D,
  side: 'left' | 'right',
  seedValue: number
): void {
  ctx.fillStyle = '#F4F2EE';
  ctx.fillRect(0, 0, PAGE_TEX_WIDTH, PAGE_TEX_HEIGHT);

  const rand = createSeededRandom(seedValue);
  for (let i = 0; i < 2400; i++) {
    const x = rand() * PAGE_TEX_WIDTH;
    const y = rand() * PAGE_TEX_HEIGHT;
    ctx.fillStyle =
      rand() > 0.5
        ? 'rgba(166, 138, 100, 0.035)'
        : 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(x, y, 2, 2);
  }

  if (side === 'left') {
    const gutter = ctx.createLinearGradient(
      PAGE_TEX_WIDTH - 110,
      0,
      PAGE_TEX_WIDTH,
      0
    );
    gutter.addColorStop(0, 'rgba(23, 15, 12, 0)');
    gutter.addColorStop(0.7, 'rgba(23, 15, 12, 0.08)');
    gutter.addColorStop(1, 'rgba(23, 15, 12, 0.26)');
    ctx.fillStyle = gutter;
    ctx.fillRect(PAGE_TEX_WIDTH - 110, 0, 110, PAGE_TEX_HEIGHT);
  } else {
    const gutter = ctx.createLinearGradient(0, 0, 110, 0);
    gutter.addColorStop(0, 'rgba(23, 15, 12, 0.26)');
    gutter.addColorStop(0.3, 'rgba(23, 15, 12, 0.08)');
    gutter.addColorStop(1, 'rgba(23, 15, 12, 0)');
    ctx.fillStyle = gutter;
    ctx.fillRect(0, 0, 110, PAGE_TEX_HEIGHT);
  }
}

export function createLeatherPbrTextures(): LeatherPbrTextures {
  const size = 512;
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  if (rCtx && bCtx) {
    rCtx.fillStyle = '#b8b8b8';
    rCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    const rand = createSeededRandom(1337);

    for (let i = 0; i < 6500; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const radius = 0.8 + rand() * 2.2;
      const isHighlight = rand() > 0.45;

      rCtx.fillStyle = isHighlight
        ? 'rgba(150, 150, 150, 0.28)'
        : 'rgba(218, 218, 218, 0.34)';
      rCtx.beginPath();
      rCtx.arc(x, y, radius, 0, Math.PI * 2);
      rCtx.fill();

      bCtx.fillStyle = isHighlight
        ? 'rgba(190, 190, 190, 0.34)'
        : 'rgba(68, 68, 68, 0.36)';
      bCtx.beginPath();
      bCtx.arc(x, y, radius, 0, Math.PI * 2);
      bCtx.fill();
    }

    bCtx.strokeStyle = 'rgba(55, 55, 55, 0.16)';
    bCtx.lineWidth = 1.2;
    for (let i = 0; i < 42; i++) {
      const x0 = rand() * size;
      const y0 = rand() * size;
      const len = 24 + rand() * 68;
      const ang = rand() * Math.PI * 2;
      bCtx.beginPath();
      bCtx.moveTo(x0, y0);
      bCtx.quadraticCurveTo(
        x0 + Math.cos(ang + 0.3) * len * 0.5,
        y0 + Math.sin(ang + 0.3) * len * 0.5,
        x0 + Math.cos(ang) * len,
        y0 + Math.sin(ang) * len
      );
      bCtx.stroke();
    }
  }

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);
  roughnessMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.needsUpdate = true;

  return {
    roughnessMap,
    bumpMap,
    dispose: () => {
      roughnessMap.dispose();
      bumpMap.dispose();
    },
  };
}

export function createPageEdgeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#E8E1D3';
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 256; i += 3) {
      const shade =
        i % 6 === 0
          ? 'rgba(65, 52, 38, 0.14)'
          : 'rgba(255, 252, 245, 0.28)';
      ctx.fillStyle = shade;
      ctx.fillRect(0, i, 256, 1);
    }

    const edgeGrad = ctx.createLinearGradient(0, 0, 256, 0);
    edgeGrad.addColorStop(0, 'rgba(35, 24, 19, 0.18)');
    edgeGrad.addColorStop(0.5, 'rgba(35, 24, 19, 0)');
    edgeGrad.addColorStop(1, 'rgba(35, 24, 19, 0.14)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, 256, 256);
  }

  const texture = configureColorTexture(canvas, 4);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

export function createFeatherVaneTexture(): THREE.CanvasTexture {
  const width = 256;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, width, height);

    const plumeGrad = ctx.createLinearGradient(40, 20, 210, 440);
    plumeGrad.addColorStop(0, '#F5EFE3');
    plumeGrad.addColorStop(0.45, '#EAE0CF');
    plumeGrad.addColorStop(0.82, '#D4BC96');
    plumeGrad.addColorStop(1, '#B89A6E');

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(128, 16);
    ctx.bezierCurveTo(192, 68, 224, 152, 204, 228);
    ctx.lineTo(182, 236);
    ctx.lineTo(199, 252);
    ctx.bezierCurveTo(186, 326, 156, 398, 134, 442);
    ctx.lineTo(120, 442);
    ctx.bezierCurveTo(96, 394, 62, 316, 56, 222);
    ctx.lineTo(78, 212);
    ctx.lineTo(59, 196);
    ctx.bezierCurveTo(64, 118, 92, 54, 128, 16);
    ctx.closePath();
    ctx.fillStyle = plumeGrad;
    ctx.fill();

    ctx.clip();
    const halfShade = ctx.createLinearGradient(126, 0, 215, 0);
    halfShade.addColorStop(0, 'rgba(166, 138, 100, 0.06)');
    halfShade.addColorStop(1, 'rgba(128, 102, 68, 0.24)');
    ctx.fillStyle = halfShade;
    ctx.fillRect(126, 0, 130, height);

    ctx.strokeStyle = 'rgba(145, 118, 82, 0.42)';
    ctx.lineWidth = 1.4;
    for (let y = 46; y <= 410; y += 16) {
      const rx = 128 + Math.sin((y / height) * Math.PI) * 2;
      ctx.beginPath();
      ctx.moveTo(rx, y);
      ctx.quadraticCurveTo(rx - 36, y + 14, rx - 78, y + 36);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(rx, y + 4);
      ctx.quadraticCurveTo(rx + 36, y + 16, rx + 78, y + 34);
      ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = '#F7F2E8';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(128, 24);
    ctx.quadraticCurveTo(130, 240, 127, 468);
    ctx.stroke();
  }

  return configureColorTexture(canvas, 4);
}

export function createFrontCoverTexture(
  fonts: BookFontSet,
  mirrored = false
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_TEX_WIDTH;
  canvas.height = PAGE_TEX_HEIGHT;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    paintLeatherBase(ctx, 4242, 'left');

    const centerX = PAGE_TEX_WIDTH * 0.52;
    const titleY = PAGE_TEX_HEIGHT * 0.43;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = `500 108px ${fonts.serif}`;
    ctx.fillStyle = 'rgba(8, 5, 4, 0.85)';
    ctx.fillText('Our Story', centerX, titleY + 3);

    const titleFoil = ctx.createLinearGradient(
      centerX - 240,
      titleY - 40,
      centerX + 240,
      titleY + 40
    );
    titleFoil.addColorStop(0, '#E8DCC6');
    titleFoil.addColorStop(0.5, '#F6EFE2');
    titleFoil.addColorStop(1, '#D1B386');
    ctx.fillStyle = titleFoil;
    ctx.fillText('Our Story', centerX, titleY);

    const dividerY = titleY + 86;
    ctx.strokeStyle = 'rgba(200, 169, 126, 0.58)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(centerX - 150, dividerY);
    ctx.lineTo(centerX - 16, dividerY);
    ctx.moveTo(centerX + 16, dividerY);
    ctx.lineTo(centerX + 150, dividerY);
    ctx.stroke();

    ctx.save();
    ctx.translate(centerX, dividerY);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#C8A97E';
    ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();

    const subY = dividerY + 96;
    ctx.font = `400 84px ${fonts.calligraphy}`;
    ctx.fillStyle = 'rgba(8, 5, 4, 0.8)';
    ctx.fillText('Mulo & Windy', centerX, subY + 2);

    const subFoil = ctx.createLinearGradient(
      centerX - 210,
      subY - 24,
      centerX + 210,
      subY + 24
    );
    subFoil.addColorStop(0, '#B9986B');
    subFoil.addColorStop(0.5, '#DEC298');
    subFoil.addColorStop(1, '#A68A64');
    ctx.fillStyle = subFoil;
    ctx.fillText('Mulo & Windy', centerX, subY);
  }

  return configureColorTexture(canvas, 8, mirrored);
}

export function createInsideCoverTexture(
  side: 'left' | 'right',
  mirrored = false
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_TEX_WIDTH;
  canvas.height = PAGE_TEX_HEIGHT;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const spineEdge = side === 'left' ? 'right' : 'left';
    paintLeatherBase(ctx, side === 'left' ? 5113 : 6229, spineEdge);
  }

  return configureColorTexture(canvas, 8, mirrored);
}

export function createBackCoverTexture(
  mirrored = false
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_TEX_WIDTH;
  canvas.height = PAGE_TEX_HEIGHT;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    paintLeatherBase(ctx, 9011, 'right');

    ctx.strokeStyle = 'rgba(166, 138, 100, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(42, 92);
    ctx.lineTo(42, 42);
    ctx.lineTo(92, 42);
    ctx.moveTo(42, PAGE_TEX_HEIGHT - 92);
    ctx.lineTo(42, PAGE_TEX_HEIGHT - 42);
    ctx.lineTo(92, PAGE_TEX_HEIGHT - 42);
    ctx.stroke();
  }

  return configureColorTexture(canvas, 8, mirrored);
}

export function createFlyleafTitleTexture(
  fonts: BookFontSet,
  mirrored = false
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_TEX_WIDTH;
  canvas.height = PAGE_TEX_HEIGHT;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    paintCottonPaperBase(ctx, 'right', 6421);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `500 92px ${fonts.handwriting}`;
    ctx.fillStyle = '#231F1D';
    ctx.fillText('Our Wishlist', PAGE_TEX_WIDTH * 0.52, PAGE_TEX_HEIGHT * 0.48);
  }

  return configureColorTexture(canvas, 8, mirrored);
}

function getLineInkStyle(
  role: BookLineRole,
  isUnlocked: boolean
): string {
  if (role === 'title') {
    return isUnlocked ? 'rgba(35, 31, 29, 0.56)' : '#231F1D';
  }
  if (role === 'location') {
    return isUnlocked ? 'rgba(116, 86, 52, 0.56)' : 'rgba(116, 86, 52, 0.9)';
  }
  if (role === 'signature') {
    return isUnlocked ? 'rgba(122, 95, 61, 0.52)' : 'rgba(122, 95, 61, 0.86)';
  }
  return isUnlocked ? 'rgba(35, 31, 29, 0.54)' : 'rgba(35, 31, 29, 0.86)';
}

function drawHandDrawnStrikethrough(
  ctx: CanvasRenderingContext2D,
  startX: number,
  width: number,
  baselineY: number,
  seedKey: string
): void {
  if (width <= 4) return;
  const seed = Number.parseInt(hashString(seedKey), 16) || 1;
  const rand = createSeededRandom(seed);

  const strikeY = baselineY - 12;
  const x0 = startX - 5;
  const x1 = startX + width + 7;
  const midX = (x0 + x1) * 0.5;
  const arcOffset = (rand() - 0.5) * 4.5;

  ctx.save();
  ctx.strokeStyle = 'rgba(116, 86, 52, 0.84)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, strikeY + (rand() - 0.5) * 2.5);
  ctx.quadraticCurveTo(midX, strikeY + arcOffset, x1, strikeY + (rand() - 0.5) * 2.5);
  ctx.stroke();
  ctx.restore();
}

export function createContentPageTexture(
  page: BookPageModel,
  options: RenderBookPageOptions
): THREE.CanvasTexture {
  const { fonts, isLoading = false, pendingDeleteId = null, mirrored = false } =
    options;
  const pageNumber = page.pageNumber ?? 1;
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_TEX_WIDTH;
  canvas.height = PAGE_TEX_HEIGHT;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    paintCottonPaperBase(ctx, page.side, 7919 + pageNumber * 31);

    // Top corners ONLY: "Mulo & Windy" on one corner and bare digits ("01", "02", ...) on the opposite corner.
    const headerY = 84;
    const formattedNumber = String(pageNumber).padStart(2, '0');
    ctx.textBaseline = 'middle';

    if (page.side === 'left') {
      ctx.textAlign = 'left';
      ctx.font = `400 28px ${fonts.serif}`;
      ctx.fillStyle = 'rgba(26, 26, 26, 0.56)';
      ctx.fillText(formattedNumber, 76, headerY);

      ctx.textAlign = 'right';
      ctx.font = `400 38px ${fonts.calligraphy}`;
      ctx.fillStyle = 'rgba(143, 114, 77, 0.85)';
      ctx.fillText('Mulo & Windy', PAGE_TEX_WIDTH - 76, headerY + 2);
    } else {
      ctx.textAlign = 'left';
      ctx.font = `400 38px ${fonts.calligraphy}`;
      ctx.fillStyle = 'rgba(143, 114, 77, 0.85)';
      ctx.fillText('Mulo & Windy', 76, headerY + 2);

      ctx.textAlign = 'right';
      ctx.font = `400 28px ${fonts.serif}`;
      ctx.fillStyle = 'rgba(26, 26, 26, 0.56)';
      ctx.fillText(formattedNumber, PAGE_TEX_WIDTH - 76, headerY);
    }

    ctx.strokeStyle = 'rgba(26, 26, 26, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(76, 126);
    ctx.lineTo(PAGE_TEX_WIDTH - 76, 126);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(26, 26, 26, 0.11)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < LINES_PER_PAGE; i++) {
      const ruleY = getLineRuleY(i);
      ctx.beginPath();
      ctx.moveTo(76, ruleY);
      ctx.lineTo(PAGE_TEX_WIDTH - 76, ruleY);
      ctx.stroke();
    }

    if (isLoading && pageNumber === 1 && page.lines.length === 0) {
      ctx.fillStyle = 'rgba(26, 26, 26, 0.08)';
      for (const lineIdx of [0, 1, 2, 4, 5, 6, 8, 9]) {
        const y = getLineRuleY(lineIdx) - 34;
        if (lineIdx % 4 === 0) {
          ctx.fillRect(86, y, 28, 28);
          ctx.fillRect(BOOK_TEXT_LEFT_X, y + 2, 420, 24);
        } else {
          ctx.fillRect(BOOK_TEXT_LEFT_X, y + 4, 560, 18);
        }
      }
      return configureColorTexture(canvas, 8, mirrored);
    }

    for (const line of page.lines) {
      const ruleY = getLineRuleY(line.lineIndex);
      const baselineY = ruleY - 12;
      const isUnlocked = line.status === 'unlocked';

      if (line.isEntryFirstLine) {
        const boxX = 84;
        const boxY = ruleY - 38;
        const boxSize = 28;

        ctx.strokeStyle = isUnlocked ? '#8F724D' : 'rgba(35, 31, 29, 0.55)';
        ctx.lineWidth = 2.1;
        ctx.strokeRect(boxX, boxY, boxSize, boxSize);

        if (isUnlocked) {
          ctx.fillStyle = 'rgba(166, 138, 100, 0.16)';
          ctx.fillRect(boxX, boxY, boxSize, boxSize);

          ctx.strokeStyle = '#6F5432';
          ctx.lineWidth = 2.8;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(boxX + 6, boxY + 14);
          ctx.lineTo(boxX + 12, boxY + 21);
          ctx.lineTo(boxX + 23, boxY + 7);
          ctx.stroke();
        }

        const isPendingDelete = pendingDeleteId === line.entryId;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        if (isPendingDelete) {
          ctx.font = `500 21px ${fonts.sans}`;
          ctx.fillStyle = '#8B261D';
          ctx.fillText('Remove?', PAGE_TEX_WIDTH - 80, ruleY - 24);
        } else {
          ctx.strokeStyle = 'rgba(35, 31, 29, 0.34)';
          ctx.lineWidth = 1.9;
          ctx.beginPath();
          ctx.moveTo(PAGE_TEX_WIDTH - 102, ruleY - 32);
          ctx.lineTo(PAGE_TEX_WIDTH - 86, ruleY - 16);
          ctx.moveTo(PAGE_TEX_WIDTH - 86, ruleY - 32);
          ctx.lineTo(PAGE_TEX_WIDTH - 102, ruleY - 16);
          ctx.stroke();
        }
      }

      const drawX =
        line.role === 'signature' ? BOOK_TEXT_LEFT_X + 10 : BOOK_TEXT_LEFT_X;
      const font = getBookLineFont(line.role, fonts.handwriting);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = font;
      ctx.fillStyle = getLineInkStyle(line.role, isUnlocked);
      ctx.fillText(line.text, drawX, baselineY);

      if (isUnlocked && line.role !== 'signature') {
        const textWidth = ctx.measureText(line.text).width;
        drawHandDrawnStrikethrough(
          ctx,
          drawX,
          textWidth,
          baselineY,
          `${line.entryId}:${line.lineIndex}`
        );
      }
    }
  }

  return configureColorTexture(canvas, 8, mirrored);
}

export function renderBookPageTexture(
  page: BookPageModel,
  options: RenderBookPageOptions
): THREE.CanvasTexture {
  const mirrored = options.mirrored === true;

  switch (page.kind) {
    case 'front-cover':
      return createFrontCoverTexture(options.fonts, mirrored);
    case 'inside-front-cover':
    case 'inside-back-cover':
      return createInsideCoverTexture(page.side, mirrored);
    case 'flyleaf-title':
      return createFlyleafTitleTexture(options.fonts, mirrored);
    case 'back-cover':
      return createBackCoverTexture(mirrored);
    case 'content':
      return createContentPageTexture(page, options);
  }
}

export function computeBookPageCacheKey(
  page: BookPageModel,
  options: RenderBookPageOptions
): string {
  const mirroredFlag = options.mirrored ? 'mirror' : 'normal';
  const fontSignature = hashString(
    `${options.fonts.serif}|${options.fonts.calligraphy}|${options.fonts.handwriting}|${options.fonts.sans}`
  );

  if (page.kind !== 'content') {
    return `${page.pageKey}:${page.kind}:${page.side}:${mirroredFlag}:${fontSignature}`;
  }

  const relevantPendingDelete =
    options.pendingDeleteId &&
    page.entryRegions.some(
      (region) => region.entryId === options.pendingDeleteId
    )
      ? options.pendingDeleteId
      : '';

  const showLoadingSkeleton =
    Boolean(options.isLoading) &&
    page.pageNumber === 1 &&
    page.lines.length === 0;

  const linesPayload = page.lines
    .map(
      (line) =>
        `${line.lineIndex}|${line.entryId}|${line.role}|${line.status}|${line.isEntryFirstLine ? 1 : 0}|${line.text}`
    )
    .join('\n');

  const contentHash = hashString(
    `${linesPayload}#del:${relevantPendingDelete}#load:${showLoadingSkeleton ? 1 : 0}`
  );

  return `${page.pageKey}:${page.side}:${page.pageNumber ?? 0}:${mirroredFlag}:${fontSignature}:${contentHash}`;
}

export class BookPageTextureCache {
  private readonly textures = new Map<string, THREE.CanvasTexture>();
  private readonly slotToCacheKey = new Map<string, string>();

  getOrCreate(
    page: BookPageModel,
    options: RenderBookPageOptions
  ): THREE.CanvasTexture {
    const slotKey = `${page.pageKey}:${options.mirrored ? 'mirror' : 'normal'}`;
    const cacheKey = computeBookPageCacheKey(page, options);

    const existingForSlot = this.slotToCacheKey.get(slotKey);
    if (existingForSlot === cacheKey) {
      const cached = this.textures.get(cacheKey);
      if (cached) {
        return cached;
      }
    }

    const existingDirect = this.textures.get(cacheKey);
    if (existingDirect) {
      if (existingForSlot && existingForSlot !== cacheKey) {
        const stale = this.textures.get(existingForSlot);
        if (stale) {
          stale.dispose();
          this.textures.delete(existingForSlot);
        }
      }
      this.slotToCacheKey.set(slotKey, cacheKey);
      return existingDirect;
    }

    if (existingForSlot) {
      const stale = this.textures.get(existingForSlot);
      if (stale) {
        stale.dispose();
      }
      this.textures.delete(existingForSlot);
    }

    const texture = renderBookPageTexture(page, options);
    this.textures.set(cacheKey, texture);
    this.slotToCacheKey.set(slotKey, cacheKey);
    return texture;
  }

  prune(validSlotKeys: ReadonlySet<string>): void {
    for (const [slotKey, cacheKey] of this.slotToCacheKey.entries()) {
      if (validSlotKeys.has(slotKey)) continue;
      const texture = this.textures.get(cacheKey);
      if (texture) {
        texture.dispose();
      }
      this.textures.delete(cacheKey);
      this.slotToCacheKey.delete(slotKey);
    }
  }

  get size(): number {
    return this.textures.size;
  }

  disposeAll(): void {
    for (const texture of this.textures.values()) {
      texture.dispose();
    }
    this.textures.clear();
    this.slotToCacheKey.clear();
  }
}

export function hitTestBookPageUV(
  u: number,
  v: number,
  page: BookPageModel,
  itemsById: ReadonlyMap<string, WishlistItem>
): PageHitResult {
  if (page.kind !== 'content' || page.entryRegions.length === 0) {
    return { kind: 'flip' };
  }

  const xNorm = THREE.MathUtils.clamp(u, 0, 1);
  const yNorm = 1 - THREE.MathUtils.clamp(v, 0, 1);

  for (const region of page.entryRegions) {
    if (yNorm < region.yNormStart || yNorm > region.yNormEnd) {
      continue;
    }

    const item = itemsById.get(region.entryId);
    if (!item) {
      continue;
    }

    if (!region.isContinuation) {
      const firstLineBand = getLineBandYNorm(region.startLine, region.startLine);
      if (
        yNorm >= firstLineBand.yNormStart &&
        yNorm <= firstLineBand.yNormEnd &&
        xNorm >= 0.83 &&
        xNorm <= 0.96
      ) {
        return { kind: 'delete', item };
      }
    }

    if (xNorm >= 0.05 && xNorm <= 0.82) {
      return { kind: 'toggle', item };
    }
  }

  return { kind: 'flip' };
}
