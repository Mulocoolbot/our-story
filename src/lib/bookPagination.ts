import type { WishlistItem, WishlistStatus } from '@/data/wishlist.config';

export const LINES_PER_PAGE = 14;
export const GAP_LINES_BETWEEN_ENTRIES = 1;

export const BOOK_PAGE_TEX_WIDTH = 1024;
export const BOOK_PAGE_TEX_HEIGHT = 1360;
export const BOOK_FIRST_RULE_Y = 236;
export const BOOK_LINE_STEP = 76;
export const BOOK_TEXT_LEFT_X = 134;
export const BOOK_DEFAULT_MAX_TEXT_WIDTH = 716;

export type BookPageKind =
  | 'front-cover'
  | 'inside-front-cover'
  | 'flyleaf-title'
  | 'content'
  | 'inside-back-cover'
  | 'back-cover';

export type BookLineRole = 'title' | 'location' | 'note' | 'signature';

export type TextWidthMeasurer = (text: string, font: string) => number;

export interface BookRenderedLine {
  lineIndex: number;
  entryId: string;
  role: BookLineRole;
  text: string;
  isEntryFirstLine: boolean;
  status: WishlistStatus;
}

export interface BookEntryRegion {
  entryId: string;
  pageIndex: number;
  pageNumber: number;
  startLine: number;
  endLine: number;
  yNormStart: number;
  yNormEnd: number;
  isContinuation: boolean;
}

export interface BookPageModel {
  pageIndex: number;
  pageKey: string;
  kind: BookPageKind;
  side: 'left' | 'right';
  pageNumber: number | null;
  lines: BookRenderedLine[];
  entryRegions: BookEntryRegion[];
}

export interface BookLeafModel {
  leafIndex: number;
  front: BookPageModel;
  back: BookPageModel;
}

export interface NextBlankSlot {
  pageIndex: number;
  pageNumber: number;
  lineIndex: number;
  yNorm: number;
}

export interface BookPaginationResult {
  pages: BookPageModel[];
  leaves: BookLeafModel[];
  contentPageCount: number;
  nextBlankSlot: NextBlankSlot;
}

interface ContentPageDraft {
  pageNumber: number;
  lines: BookRenderedLine[];
  entryRegions: BookEntryRegion[];
}

interface LineSpec {
  role: BookLineRole;
  text: string;
}

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function getBookLineFont(
  role: BookLineRole,
  handwritingFontFamily = '"Dancing Script", cursive'
): string {
  switch (role) {
    case 'title':
      return `600 40px ${handwritingFontFamily}`;
    case 'location':
      return `400 31px ${handwritingFontFamily}`;
    case 'note':
      return `400 34px ${handwritingFontFamily}`;
    case 'signature':
      return `400 28px ${handwritingFontFamily}`;
  }
}

export function getLineRuleY(lineIndex: number): number {
  return BOOK_FIRST_RULE_Y + lineIndex * BOOK_LINE_STEP;
}

export function getLineBandYNorm(
  startLine: number,
  endLine: number
): { yNormStart: number; yNormEnd: number } {
  const topPx = getLineRuleY(startLine) - BOOK_LINE_STEP * 0.82;
  const bottomPx = getLineRuleY(endLine) + BOOK_LINE_STEP * 0.18;

  return {
    yNormStart: clampUnit(topPx / BOOK_PAGE_TEX_HEIGHT),
    yNormEnd: clampUnit(bottomPx / BOOK_PAGE_TEX_HEIGHT),
  };
}

export function getLineCenterYNorm(lineIndex: number): number {
  const centerPx = getLineRuleY(lineIndex) - BOOK_LINE_STEP * 0.32;
  return clampUnit(centerPx / BOOK_PAGE_TEX_HEIGHT);
}

export function getSpreadIndexForPage(
  pageIndex: number,
  totalLeaves: number
): number {
  const maxSpread = Math.max(0, totalLeaves - 2);
  return Math.max(0, Math.min(maxSpread, Math.floor((pageIndex - 1) / 2)));
}

function splitOversizedWord(
  word: string,
  font: string,
  measureWidth: TextWidthMeasurer,
  maxTextWidth: number
): string[] {
  const chunks: string[] = [];
  let current = '';

  for (const ch of word) {
    const candidate = `${current}${ch}`;
    if (current.length > 0 && measureWidth(candidate, font) > maxTextWidth) {
      chunks.push(current);
      current = ch;
    } else {
      current = candidate;
    }
  }

  if (current.length > 0) {
    chunks.push(current);
  }

  return chunks;
}

export function wrapTextToLines(
  text: string,
  font: string,
  measureWidth: TextWidthMeasurer,
  maxTextWidth: number
): string[] {
  const safeMaxWidth = Math.max(80, maxTextWidth);
  const paragraphs = text.split(/\r?\n/);
  const result: string[] = [];

  for (const paragraph of paragraphs) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      continue;
    }

    let currentLine = '';

    for (const word of words) {
      if (measureWidth(word, font) > safeMaxWidth) {
        if (currentLine.length > 0) {
          result.push(currentLine);
          currentLine = '';
        }
        const parts = splitOversizedWord(word, font, measureWidth, safeMaxWidth);
        for (let i = 0; i < parts.length - 1; i++) {
          result.push(parts[i]);
        }
        currentLine = parts[parts.length - 1] ?? '';
        continue;
      }

      const candidate = currentLine.length > 0 ? `${currentLine} ${word}` : word;
      if (currentLine.length === 0 || measureWidth(candidate, font) <= safeMaxWidth) {
        currentLine = candidate;
      } else {
        result.push(currentLine);
        currentLine = word;
      }
    }

    if (currentLine.length > 0) {
      result.push(currentLine);
    }
  }

  return result;
}

function buildEntryLineSpecs(
  item: WishlistItem,
  measureWidth: TextWidthMeasurer,
  maxTextWidth: number,
  handwritingFontFamily: string
): LineSpec[] {
  const specs: LineSpec[] = [];

  const titleText = item.title.trim() || 'Untitled wish';
  const titleFont = getBookLineFont('title', handwritingFontFamily);
  for (const line of wrapTextToLines(titleText, titleFont, measureWidth, maxTextWidth)) {
    specs.push({ role: 'title', text: line });
  }

  const locationText = item.location.trim();
  if (locationText.length > 0) {
    const locationFont = getBookLineFont('location', handwritingFontFamily);
    for (const line of wrapTextToLines(
      locationText,
      locationFont,
      measureWidth,
      maxTextWidth
    )) {
      specs.push({ role: 'location', text: line });
    }
  }

  const noteText = item.targetNote.trim();
  if (noteText.length > 0) {
    const noteFont = getBookLineFont('note', handwritingFontFamily);
    for (const line of wrapTextToLines(noteText, noteFont, measureWidth, maxTextWidth)) {
      specs.push({ role: 'note', text: line });
    }
  }

  const author = item.createdBy?.trim() || 'Mulo & Windy';
  const completedDate = item.completedDate?.trim();
  const signatureText =
    item.status === 'unlocked' && completedDate
      ? `— ${author} · ${completedDate}`
      : `— ${author}`;
  const signatureFont = getBookLineFont('signature', handwritingFontFamily);
  for (const line of wrapTextToLines(
    signatureText,
    signatureFont,
    measureWidth,
    Math.max(80, maxTextWidth - 10)
  )) {
    specs.push({ role: 'signature', text: line });
  }

  return specs;
}

function createEmptyDraft(pageNumber: number): ContentPageDraft {
  return {
    pageNumber,
    lines: [],
    entryRegions: [],
  };
}

export function paginateWishlistBook(
  items: readonly WishlistItem[],
  measureWidth: TextWidthMeasurer,
  maxTextWidth: number = BOOK_DEFAULT_MAX_TEXT_WIDTH,
  handwritingFontFamily = '"Dancing Script", cursive'
): BookPaginationResult {
  const contentDrafts: ContentPageDraft[] = [createEmptyDraft(1)];
  let currentContentIdx = 0;
  let currentLine = 0;

  const pushNextContentPage = () => {
    const nextPageNumber = contentDrafts.length + 1;
    contentDrafts.push(createEmptyDraft(nextPageNumber));
    currentContentIdx = contentDrafts.length - 1;
    currentLine = 0;
  };

  for (const item of items) {
    const lineSpecs = buildEntryLineSpecs(
      item,
      measureWidth,
      maxTextWidth,
      handwritingFontFamily
    );

    if (lineSpecs.length === 0) {
      continue;
    }

    if (currentLine >= LINES_PER_PAGE) {
      pushNextContentPage();
    }

    let regionStartLine = currentLine;
    let regionEndLine = currentLine;
    let isContinuation = false;
    let hasPlacedOnCurrentPage = false;

    const commitRegionOnCurrentPage = () => {
      if (!hasPlacedOnCurrentPage) return;
      const draft = contentDrafts[currentContentIdx];
      const { yNormStart, yNormEnd } = getLineBandYNorm(
        regionStartLine,
        regionEndLine
      );
      draft.entryRegions.push({
        entryId: item.id,
        pageIndex: 0,
        pageNumber: draft.pageNumber,
        startLine: regionStartLine,
        endLine: regionEndLine,
        yNormStart,
        yNormEnd,
        isContinuation,
      });
    };

    for (let i = 0; i < lineSpecs.length; i++) {
      if (currentLine >= LINES_PER_PAGE) {
        commitRegionOnCurrentPage();
        pushNextContentPage();
        regionStartLine = 0;
        regionEndLine = 0;
        isContinuation = true;
        hasPlacedOnCurrentPage = false;
      }

      const spec = lineSpecs[i];
      const draft = contentDrafts[currentContentIdx];
      draft.lines.push({
        lineIndex: currentLine,
        entryId: item.id,
        role: spec.role,
        text: spec.text,
        isEntryFirstLine: i === 0,
        status: item.status,
      });

      if (!hasPlacedOnCurrentPage) {
        regionStartLine = currentLine;
        hasPlacedOnCurrentPage = true;
      }
      regionEndLine = currentLine;
      currentLine += 1;
    }

    commitRegionOnCurrentPage();
    currentLine += GAP_LINES_BETWEEN_ENTRIES;
  }

  let nextBlankContentIdx = currentContentIdx;
  let nextBlankLineIndex = currentLine;

  if (currentLine >= LINES_PER_PAGE) {
    pushNextContentPage();
    nextBlankContentIdx = currentContentIdx;
    nextBlankLineIndex = 0;
  }

  // Ensure flyleaf-title (1) + content pages is even for symmetric double-sided leaves.
  if ((1 + contentDrafts.length) % 2 !== 0) {
    contentDrafts.push(createEmptyDraft(contentDrafts.length + 1));
  }

  const pages: BookPageModel[] = [
    {
      pageIndex: 0,
      pageKey: 'front-cover',
      kind: 'front-cover',
      side: 'right',
      pageNumber: null,
      lines: [],
      entryRegions: [],
    },
    {
      pageIndex: 1,
      pageKey: 'inside-front-cover',
      kind: 'inside-front-cover',
      side: 'left',
      pageNumber: null,
      lines: [],
      entryRegions: [],
    },
    {
      pageIndex: 2,
      pageKey: 'flyleaf-title',
      kind: 'flyleaf-title',
      side: 'right',
      pageNumber: null,
      lines: [],
      entryRegions: [],
    },
  ];

  for (let i = 0; i < contentDrafts.length; i++) {
    const draft = contentDrafts[i];
    const pageIndex = 3 + i;
    const regionsWithPageIndex = draft.entryRegions.map((region) => ({
      ...region,
      pageIndex,
    }));

    pages.push({
      pageIndex,
      pageKey: `content-${String(draft.pageNumber).padStart(2, '0')}`,
      kind: 'content',
      side: pageIndex % 2 === 0 ? 'right' : 'left',
      pageNumber: draft.pageNumber,
      lines: draft.lines,
      entryRegions: regionsWithPageIndex,
    });
  }

  const insideBackIndex = 3 + contentDrafts.length;
  pages.push(
    {
      pageIndex: insideBackIndex,
      pageKey: 'inside-back-cover',
      kind: 'inside-back-cover',
      side: 'right',
      pageNumber: null,
      lines: [],
      entryRegions: [],
    },
    {
      pageIndex: insideBackIndex + 1,
      pageKey: 'back-cover',
      kind: 'back-cover',
      side: 'left',
      pageNumber: null,
      lines: [],
      entryRegions: [],
    }
  );

  const leaves: BookLeafModel[] = [];
  for (let i = 0; i < pages.length; i += 2) {
    leaves.push({
      leafIndex: i / 2,
      front: pages[i],
      back: pages[i + 1],
    });
  }

  const nextBlankPageIndex = 3 + nextBlankContentIdx;

  return {
    pages,
    leaves,
    contentPageCount: contentDrafts.length,
    nextBlankSlot: {
      pageIndex: nextBlankPageIndex,
      pageNumber: contentDrafts[nextBlankContentIdx].pageNumber,
      lineIndex: nextBlankLineIndex,
      yNorm: getLineCenterYNorm(nextBlankLineIndex),
    },
  };
}
