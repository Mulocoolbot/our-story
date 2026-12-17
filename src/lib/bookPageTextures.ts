import * as THREE from 'three';
import type { WishlistItem } from '@/data/wishlist.config';

export const PAGE_TEX_WIDTH = 1024;
export const PAGE_TEX_HEIGHT = 1360;
export const ENTRIES_PER_PAGE = 3;

const FIRST_RULE_Y = 176;
const LINE_STEP = 56;
const LAST_RULE_Y = 1240;

const SLOT_START_Y = 192;
const SLOT_HEIGHT = 340;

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

export interface CreatePageTextureOptions {
  side: 'left' | 'right';
  pageNumber: number;
  items: readonly WishlistItem[];
  fonts: BookFontSet;
  isWritingBlank?: boolean;
  isLoading?: boolean;
  pendingDeleteId?: string | null;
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
      document.fonts.load(`600 42px ${fonts.handwriting}`, 'Mulo & Windy'),
      document.fonts.load(`400 32px ${fonts.handwriting}`, 'Archive note'),
    ]);
  } catch {
    // Fallback safely to resolved font families if document.fonts.load rejects.
  }

  return resolveBookFonts();
}

function configureColorTexture(
  canvas: HTMLCanvasElement,
  anisotropy = 8
): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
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

    // Deterministic micro-pebble grain for leather PBR
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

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

    // Subtle organic hide creases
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
      const shade = i % 6 === 0 ? 'rgba(65, 52, 38, 0.14)' : 'rgba(255, 252, 245, 0.28)';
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

    // Soft organic plume silhouette with small natural vane notches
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

    // Subtle tonal shading across right vane half
    ctx.clip();
    const halfShade = ctx.createLinearGradient(126, 0, 215, 0);
    halfShade.addColorStop(0, 'rgba(166, 138, 100, 0.06)');
    halfShade.addColorStop(1, 'rgba(128, 102, 68, 0.24)');
    ctx.fillStyle = halfShade;
    ctx.fillRect(126, 0, 130, height);

    // Delicate feather barb lines fanning from central rachis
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

    // Central rachis highlight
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

export function createFrontCoverTexture(fonts: BookFontSet): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_TEX_WIDTH;
  canvas.height = PAGE_TEX_HEIGHT;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Deep espresso leather gradient
    const bgGrad = ctx.createLinearGradient(0, 0, PAGE_TEX_WIDTH, PAGE_TEX_HEIGHT);
    bgGrad.addColorStop(0, '#261A14');
    bgGrad.addColorStop(0.5, '#1D130F');
    bgGrad.addColorStop(1, '#150D0A');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, PAGE_TEX_WIDTH, PAGE_TEX_HEIGHT);

    // Subtle micro-grain leather texture baked into diffuse albedo
    let seed = 4242;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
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

    // Left spine crease shadow
    const spineShadow = ctx.createLinearGradient(0, 0, 88, 0);
    spineShadow.addColorStop(0, 'rgba(8, 5, 4, 0.72)');
    spineShadow.addColorStop(0.45, 'rgba(38, 26, 20, 0.2)');
    spineShadow.addColorStop(0.75, 'rgba(8, 5, 4, 0.42)');
    spineShadow.addColorStop(1, 'rgba(8, 5, 4, 0)');
    ctx.fillStyle = spineShadow;
    ctx.fillRect(0, 0, 88, PAGE_TEX_HEIGHT);

    // Subtle recessed stitched border
    ctx.save();
    ctx.strokeStyle = 'rgba(200, 169, 126, 0.34)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    ctx.strokeRect(56, 54, PAGE_TEX_WIDTH - 108, PAGE_TEX_HEIGHT - 108);
    ctx.restore();

    // Inner hairline brass blind-deboss frame
    ctx.strokeStyle = 'rgba(166, 138, 100, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(72, 70, PAGE_TEX_WIDTH - 140, PAGE_TEX_HEIGHT - 140);

    // Center X shifted slightly right of spine crease
    const centerX = PAGE_TEX_WIDTH * 0.52;
    const titleY = PAGE_TEX_HEIGHT * 0.43;

    // Brass foil embossed "Our Story" (ONLY title + subtitle allowed on cover)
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

    // Minimal brass hairline divider with diamond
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

    // Calligraphy "Mulo & Windy"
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

  return configureColorTexture(canvas, 8);
}

function wrapInkText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines) {
        break;
      }
    }
  }

  if (lines.length < maxLines && current) {
    lines.push(current);
  }

  if (lines.length === maxLines && words.length > 1) {
    const joinedLength = lines.join(' ').split(/\s+/).length;
    if (joinedLength < words.length) {
      let last = lines[maxLines - 1];
      while (last.length > 3 && ctx.measureText(`${last}...`).width > maxWidth) {
        last = last.slice(0, -1).trimEnd();
      }
      lines[maxLines - 1] = `${last}...`;
    }
  }

  return lines;
}

export function createPageTexture({
  side,
  pageNumber,
  items,
  fonts,
  isWritingBlank = false,
  isLoading = false,
  pendingDeleteId = null,
}: CreatePageTextureOptions): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_TEX_WIDTH;
  canvas.height = PAGE_TEX_HEIGHT;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Archival warm cotton paper base
    ctx.fillStyle = '#F4F2EE';
    ctx.fillRect(0, 0, PAGE_TEX_WIDTH, PAGE_TEX_HEIGHT);

    // Soft natural paper fiber grain
    let seed = 7919 + pageNumber * 31;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 2400; i++) {
      const x = rand() * PAGE_TEX_WIDTH;
      const y = rand() * PAGE_TEX_HEIGHT;
      ctx.fillStyle =
        rand() > 0.5
          ? 'rgba(166, 138, 100, 0.035)'
          : 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(x, y, 2, 2);
    }

    // Center binding gutter shadow (on inner edge) & subtle outer edge shade
    if (side === 'left') {
      const gutter = ctx.createLinearGradient(PAGE_TEX_WIDTH - 110, 0, PAGE_TEX_WIDTH, 0);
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

    // Top corners ONLY: "Mulo & Windy" on one corner, bare page number ("01", "02") on opposite corner
    const headerY = 84;
    const formattedNumber = String(pageNumber).padStart(2, '0');
    ctx.textBaseline = 'middle';

    if (side === 'left') {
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

    // Fine top header separator
    ctx.strokeStyle = 'rgba(26, 26, 26, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(76, 126);
    ctx.lineTo(PAGE_TEX_WIDTH - 76, 126);
    ctx.stroke();

    // Horizontal ruled paper lines
    ctx.strokeStyle = 'rgba(26, 26, 26, 0.11)';
    ctx.lineWidth = 1.2;
    for (let y = FIRST_RULE_Y; y <= LAST_RULE_Y; y += LINE_STEP) {
      ctx.beginPath();
      ctx.moveTo(76, y);
      ctx.lineTo(PAGE_TEX_WIDTH - 76, y);
      ctx.stroke();
    }

    if (isWritingBlank) {
      return configureColorTexture(canvas, 8);
    }

    if (isLoading) {
      ctx.fillStyle = 'rgba(26, 26, 26, 0.08)';
      for (let slot = 0; slot < ENTRIES_PER_PAGE; slot++) {
        const y = SLOT_START_Y + slot * SLOT_HEIGHT;
        ctx.fillRect(88, y + 20, 32, 32);
        ctx.fillRect(148, y + 20, 480, 30);
        ctx.fillRect(148, y + 84, 620, 22);
        ctx.fillRect(148, y + 140, 420, 22);
      }
      return configureColorTexture(canvas, 8);
    }

    const visibleItems = items.slice(0, ENTRIES_PER_PAGE);

    if (visibleItems.length === 0) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `400 40px ${fonts.handwriting}`;
      ctx.fillStyle = 'rgba(35, 31, 29, 0.42)';
      ctx.fillText(
        'Tap the quill to ink a wish...',
        PAGE_TEX_WIDTH / 2,
        PAGE_TEX_HEIGHT * 0.46
      );
      return configureColorTexture(canvas, 8);
    }

    for (let i = 0; i < visibleItems.length; i++) {
      const item = visibleItems[i];
      const top = SLOT_START_Y + i * SLOT_HEIGHT;
      const isUnlocked = item.status === 'unlocked';

      // Subtle slot divider between entries
      if (i > 0) {
        ctx.strokeStyle = 'rgba(166, 138, 100, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(96, top - 18);
        ctx.lineTo(PAGE_TEX_WIDTH - 96, top - 18);
        ctx.stroke();
      }

      // Hairline ink checkbox on left margin
      const boxX = 86;
      const boxY = top + 16;
      const boxSize = 30;
      ctx.strokeStyle = isUnlocked ? '#8F724D' : 'rgba(35, 31, 29, 0.55)';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(boxX, boxY, boxSize, boxSize);

      if (isUnlocked) {
        ctx.fillStyle = 'rgba(166, 138, 100, 0.16)';
        ctx.fillRect(boxX, boxY, boxSize, boxSize);

        ctx.strokeStyle = '#6F5432';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(boxX + 6, boxY + 15);
        ctx.lineTo(boxX + 13, boxY + 23);
        ctx.lineTo(boxX + 25, boxY + 7);
        ctx.stroke();
      }

      // Micro delete mark at right margin of slot
      const isPendingDelete = pendingDeleteId === item.id;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      if (isPendingDelete) {
        ctx.font = `500 22px ${fonts.sans}`;
        ctx.fillStyle = '#8B261D';
        ctx.fillText('Remove?', PAGE_TEX_WIDTH - 86, top + 31);
      } else {
        ctx.strokeStyle = 'rgba(35, 31, 29, 0.34)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(PAGE_TEX_WIDTH - 106, top + 22);
        ctx.lineTo(PAGE_TEX_WIDTH - 88, top + 40);
        ctx.moveTo(PAGE_TEX_WIDTH - 88, top + 22);
        ctx.lineTo(PAGE_TEX_WIDTH - 106, top + 40);
        ctx.stroke();
      }

      // Title in Dancing Script sepia ink
      const titleX = 140;
      const titleBaselineY = top + 34;
      const maxTitleWidth = PAGE_TEX_WIDTH - 280;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `600 44px ${fonts.handwriting}`;
      ctx.fillStyle = isUnlocked ? 'rgba(35, 31, 29, 0.65)' : '#231F1D';

      const titleLines = wrapInkText(ctx, item.title, maxTitleWidth, 1);
      const renderedTitle = titleLines[0] ?? item.title;
      ctx.fillText(renderedTitle, titleX, titleBaselineY);

      if (isUnlocked) {
        const titleW = Math.min(maxTitleWidth, ctx.measureText(renderedTitle).width);
        ctx.strokeStyle = 'rgba(143, 114, 77, 0.85)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(titleX - 4, titleBaselineY + 2);
        ctx.lineTo(titleX + titleW + 6, titleBaselineY + 1);
        ctx.stroke();
      }

      // Subtle location + date/author ink line
      const metaParts: string[] = [];
      if (item.location) metaParts.push(item.location);
      if (isUnlocked && item.completedDate) metaParts.push(item.completedDate);
      if (item.createdBy) metaParts.push(`— ${item.createdBy}`);

      let nextBaselineY = top + 96;
      if (metaParts.length > 0) {
        ctx.font = `400 29px ${fonts.handwriting}`;
        ctx.fillStyle = 'rgba(122, 95, 61, 0.9)';
        ctx.fillText(metaParts.join('  ·  '), titleX, nextBaselineY);
        nextBaselineY += LINE_STEP;
      }

      // Target note wrapped across ruled lines
      if (item.targetNote) {
        ctx.font = `400 34px ${fonts.handwriting}`;
        ctx.fillStyle = 'rgba(35, 31, 29, 0.84)';
        const noteLines = wrapInkText(
          ctx,
          item.targetNote,
          PAGE_TEX_WIDTH - 228,
          metaParts.length > 0 ? 3 : 4
        );
        for (const line of noteLines) {
          ctx.fillText(line, titleX, nextBaselineY);
          nextBaselineY += LINE_STEP;
        }
      }
    }
  }

  return configureColorTexture(canvas, 8);
}

export function hitTestPageUV(
  u: number,
  v: number,
  items: readonly WishlistItem[]
): PageHitResult {
  const visibleItems = items.slice(0, ENTRIES_PER_PAGE);
  if (visibleItems.length === 0) {
    return { kind: 'flip' };
  }

  const xNorm = THREE.MathUtils.clamp(u, 0, 1);
  const yPx = (1 - THREE.MathUtils.clamp(v, 0, 1)) * PAGE_TEX_HEIGHT;

  for (let i = 0; i < visibleItems.length; i++) {
    const item = visibleItems[i];
    const top = SLOT_START_Y + i * SLOT_HEIGHT;

    if (yPx >= top - 8 && yPx <= top + 84) {
      if (xNorm >= 0.81 && xNorm <= 0.96) {
        return { kind: 'delete', item };
      }
      if (xNorm >= 0.05 && xNorm <= 0.78) {
        return { kind: 'toggle', item };
      }
    }
  }

  return { kind: 'flip' };
}
