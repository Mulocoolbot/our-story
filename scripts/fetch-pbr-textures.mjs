import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(SCRIPT_DIR, '..');
const OUTPUT_DIR = path.join(ROOT_DIR, 'public/textures/pbr');

const USER_AGENT = 'our-story-museum-pipeline/1.0 (+https://polyhaven.com)';
const MAX_FILE_BYTES = 220 * 1024;
const MAX_TOTAL_BYTES = Math.floor(1.8 * 1024 * 1024);
const MIN_FILE_BYTES = 2 * 1024;
const MIN_STDEV = 1.5;
const BASE_WEBP_QUALITY = 82;
const MIN_WEBP_QUALITY = 72;

const TEXTURE_SETS = [
  {
    source: 'polyhaven',
    assetId: 'marble_01',
    label: 'Marble 01',
    authors: 'Rob Tuytel',
    resolution: 1024,
    maps: [
      { key: 'Diffuse', fileName: 'stone_albedo.webp', isRoughness: false },
      { key: 'nor_gl', fileName: 'stone_normal.webp', isRoughness: false },
      { key: 'Rough', fileName: 'stone_roughness.webp', isRoughness: true },
    ],
  },
  {
    source: 'polyhaven',
    assetId: 'plaster_grey_04',
    label: 'Plaster Grey 04',
    authors: 'Rob Tuytel',
    resolution: 1024,
    maps: [
      { key: 'Diffuse', fileName: 'plaster_albedo.webp', isRoughness: false },
      { key: 'nor_gl', fileName: 'plaster_normal.webp', isRoughness: false },
      { key: 'Rough', fileName: 'plaster_roughness.webp', isRoughness: true },
    ],
  },
  {
    source: 'ambientcg',
    assetId: 'Metal046B',
    label: 'Metal 046B (Brushed Brass)',
    authors: 'Lennart Demes (ambientCG)',
    zipUrl: 'https://ambientcg.com/get?file=Metal046B_1K-JPG.zip',
    resolution: 512,
    maps: [
      {
        zipEntry: 'Metal046B_1K-JPG_NormalGL.jpg',
        key: 'NormalGL',
        fileName: 'brass_normal.webp',
        isRoughness: false,
        webpQuality: 95,
      },
      {
        zipEntry: 'Metal046B_1K-JPG_Roughness.jpg',
        key: 'Roughness',
        fileName: 'brass_roughness.webp',
        isRoughness: true,
      },
    ],
  },
  {
    source: 'polyhaven',
    assetId: 'brown_leather',
    label: 'Brown Leather',
    authors: 'Rob Tuytel',
    resolution: 512,
    maps: [
      { key: 'nor_gl', fileName: 'leather_normal.webp', isRoughness: false },
      { key: 'Rough', fileName: 'leather_roughness.webp', isRoughness: true },
    ],
  },
];

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return res.json();
}

async function fetchBuffer(url) {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} downloading ${url}`);
  }
  const arrayBuffer = await res.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

function pickPolyHavenMapUrl(filesJson, mapKey) {
  const tier = filesJson?.[mapKey]?.['1k'];
  if (!tier) {
    throw new Error(`Poly Haven asset is missing 1k tier for map "${mapKey}"`);
  }
  const selected = tier.png?.url ?? tier.jpg?.url;
  if (!selected) {
    throw new Error(`No png/jpg URL found for 1k map "${mapKey}"`);
  }
  return selected;
}

async function encodeOptimizedWebp(
  sourceBuffer,
  resolution,
  isRoughness,
  initialQuality = BASE_WEBP_QUALITY
) {
  let lastBuffer = null;
  let usedQuality = initialQuality;

  for (let quality = initialQuality; quality >= MIN_WEBP_QUALITY; quality -= 2) {
    let pipeline = sharp(sourceBuffer).resize(resolution, resolution, {
      fit: 'cover',
      kernel: 'lanczos3',
    });

    if (isRoughness) {
      pipeline = pipeline.grayscale().toColourspace('srgb');
    }

    const encoded = await pipeline
      .webp({ quality, effort: 5, smartSubsample: !isRoughness })
      .toBuffer();

    lastBuffer = encoded;
    usedQuality = quality;
    if (encoded.length <= MAX_FILE_BYTES) {
      break;
    }
  }

  return { buffer: lastBuffer, quality: usedQuality };
}

async function verifyWebpOutput(filePath, expectedSize, fileName) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < MIN_FILE_BYTES) {
    throw new Error(`${fileName} is unexpectedly small (${buf.length} bytes)`);
  }
  if (buf.length >= MAX_FILE_BYTES) {
    throw new Error(
      `${fileName} exceeds per-file 220 KB target (${(buf.length / 1024).toFixed(1)} KB)`
    );
  }

  const image = sharp(buf);
  const metadata = await image.metadata();
  if (
    metadata.format !== 'webp' ||
    metadata.width !== expectedSize ||
    metadata.height !== expectedSize
  ) {
    throw new Error(
      `${fileName} metadata mismatch: expected ${expectedSize}x${expectedSize} webp, got ${metadata.width}x${metadata.height} ${metadata.format}`
    );
  }

  const stats = await image.stats();
  const maxStdev = Math.max(...stats.channels.map((ch) => ch.stdev));
  if (maxStdev <= MIN_STDEV) {
    throw new Error(
      `${fileName} appears flat/solid (max channel stdev=${maxStdev.toFixed(2)})`
    );
  }

  const md5 = crypto.createHash('md5').update(buf).digest('hex');
  return {
    bytes: buf.length,
    width: metadata.width,
    height: metadata.height,
    maxStdev,
    md5,
  };
}

async function processAndSaveMap(set, mapDef, rawBuffer, sourceUrl, pageUrl) {
  const { buffer: webpBuffer, quality } = await encodeOptimizedWebp(
    rawBuffer,
    set.resolution,
    mapDef.isRoughness,
    mapDef.webpQuality ?? BASE_WEBP_QUALITY
  );
  const outPath = path.join(OUTPUT_DIR, mapDef.fileName);
  fs.writeFileSync(outPath, webpBuffer);

  const info = await verifyWebpOutput(outPath, set.resolution, mapDef.fileName);
  return {
    source: set.source,
    assetId: set.assetId,
    label: set.label,
    authors: set.authors,
    mapKey: mapDef.key,
    fileName: mapDef.fileName,
    sourceUrl,
    pageUrl,
    quality,
    ...info,
  };
}

async function processPolyHavenSet(set) {
  console.info(
    `[fetch-pbr] Fetching Poly Haven metadata: ${set.assetId} (${set.label})`
  );
  const filesJson = await fetchJson(
    `https://api.polyhaven.com/files/${set.assetId}`
  );
  const pageUrl = `https://polyhaven.com/a/${set.assetId}`;
  const out = [];

  for (const mapDef of set.maps) {
    const sourceUrl = pickPolyHavenMapUrl(filesJson, mapDef.key);
    console.info(`[fetch-pbr] Downloading ${mapDef.fileName} from ${sourceUrl}`);
    const rawBuffer = await fetchBuffer(sourceUrl);
    out.push(await processAndSaveMap(set, mapDef, rawBuffer, sourceUrl, pageUrl));
  }

  return out;
}

async function processAmbientCgSet(set) {
  console.info(
    `[fetch-pbr] Downloading AmbientCG zip: ${set.assetId} (${set.label})`
  );
  const zipBuffer = await fetchBuffer(set.zipUrl);
  const tmpZip = path.join(
    os.tmpdir(),
    `our-story-${set.assetId}-${process.pid}.zip`
  );
  const pageUrl = `https://ambientcg.com/a/${set.assetId}`;
  const out = [];

  fs.writeFileSync(tmpZip, zipBuffer);
  try {
    for (const mapDef of set.maps) {
      console.info(
        `[fetch-pbr] Extracting ${mapDef.zipEntry} -> ${mapDef.fileName}`
      );
      const rawBuffer = execFileSync('unzip', ['-p', tmpZip, mapDef.zipEntry], {
        maxBuffer: 20 * 1024 * 1024,
      });
      out.push(
        await processAndSaveMap(set, mapDef, rawBuffer, set.zipUrl, pageUrl)
      );
    }
  } finally {
    if (fs.existsSync(tmpZip)) {
      fs.unlinkSync(tmpZip);
    }
  }

  return out;
}

async function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const results = [];
  for (const set of TEXTURE_SETS) {
    const setResults =
      set.source === 'ambientcg'
        ? await processAmbientCgSet(set)
        : await processPolyHavenSet(set);
    results.push(...setResults);
  }

  const totalBytes = results.reduce((sum, row) => sum + row.bytes, 0);

  console.info('');
  console.info('[fetch-pbr] --- Summary ---');
  for (const row of results) {
    const kb = (row.bytes / 1024).toFixed(1);
    console.info(
      `  ${row.fileName.padEnd(24)} ${row.width}x${row.height}  q=${row.quality}  ${kb.padStart(6)} KB  stdev=${row.maxStdev.toFixed(1).padStart(5)}  md5=${row.md5}  (${row.assetId}:${row.mapKey})`
    );
  }
  console.info(
    `[fetch-pbr] TOTAL: ${totalBytes} B (${(totalBytes / 1024).toFixed(1)} KB / ${(totalBytes / (1024 * 1024)).toFixed(2)} MB) — budget < 1.80 MB`
  );

  if (totalBytes >= MAX_TOTAL_BYTES) {
    throw new Error(
      `Total PBR folder size (${(totalBytes / (1024 * 1024)).toFixed(2)} MB) exceeds 1.80 MB budget`
    );
  }

  console.info('[fetch-pbr] All 10 CC0 PBR textures verified successfully.');
}

main().catch((err) => {
  console.error(
    `[fetch-pbr] ERROR: ${err instanceof Error ? err.message : String(err)}`
  );
  process.exit(1);
});
