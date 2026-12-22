import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(SCRIPT_DIR, '../..');
const BLENDER_SCRIPTS_DIR = path.join(ROOT_DIR, 'scripts/blender');
const TMP_DIR = path.join(BLENDER_SCRIPTS_DIR, 'tmp');
const OUTPUT_MODELS_DIR = path.join(ROOT_DIR, 'public/models');
const DRACO_DIR = path.join(ROOT_DIR, 'public/draco');

const MACOS_BLENDER_BIN = '/Applications/Blender.app/Contents/MacOS/Blender';
const REQUIRED_DRACO_FILES = [
  'draco_decoder.js',
  'draco_decoder.wasm',
  'draco_wasm_wrapper.js',
];

const MAX_TOTAL_BYTES = Math.floor(2.5 * 1024 * 1024);
const MAX_SINGLE_FILE_BYTES = 2 * 1024 * 1024;

const PIPELINE_TARGETS = [
  {
    id: 'museum-exterior',
    aliases: ['museum-exterior', 'exterior'],
    scriptFile: 'build_exterior.py',
    rawFile: 'museum-exterior.glb',
    outputFile: 'museum-exterior.glb',
  },
  {
    id: 'lobby-hub',
    aliases: ['lobby-hub', 'lobby'],
    scriptFile: 'build_lobby_hub.py',
    rawFile: 'lobby-hub.glb',
    outputFile: 'lobby-hub.glb',
  },
  {
    id: 'gallery-kit',
    aliases: ['gallery-kit', 'kit'],
    scriptFile: 'build_gallery_kit.py',
    rawFile: 'gallery-kit.glb',
    outputFile: 'gallery-kit.glb',
    maxFileBytes: 900 * 1024,
    preserveHierarchy: true,
  },
  {
    id: 'book-kit',
    aliases: ['book-kit', 'wishlist-book-kit', 'book'],
    scriptFile: 'build_wishlist_book_kit.py',
    rawFile: 'wishlist-book-kit.glb',
    outputFile: 'wishlist-book-kit.glb',
    maxFileBytes: 600 * 1024,
    preserveHierarchy: true,
  },
];

function log(message) {
  console.info(`[build:models] ${message}`);
}

function logWarn(message) {
  console.warn(`[build:models] WARNING: ${message}`);
}

function logError(message) {
  console.error(`[build:models] ERROR: ${message}`);
}

function formatBytes(bytes) {
  const kb = bytes / 1024;
  const mb = bytes / (1024 * 1024);
  return `${kb.toFixed(1)} KB (${mb.toFixed(2)} MB)`;
}

function probeBlenderBinary(candidate) {
  const result = spawnSync(candidate, ['--version'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (result.error || result.status !== 0) {
    return null;
  }
  const firstLine = (result.stdout || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);
  return firstLine || 'Blender (version unknown)';
}

function detectBlenderBinary() {
  const envBin = (process.env.BLENDER_BIN ?? '').trim();
  if (envBin) {
    const version = probeBlenderBinary(envBin);
    if (!version) {
      throw new Error(
        `BLENDER_BIN="${envBin}" could not be executed. Check the path or unset BLENDER_BIN to use auto-detection.`
      );
    }
    return { bin: envBin, version, source: 'BLENDER_BIN' };
  }

  if (fs.existsSync(MACOS_BLENDER_BIN)) {
    const version = probeBlenderBinary(MACOS_BLENDER_BIN);
    if (version) {
      return { bin: MACOS_BLENDER_BIN, version, source: 'macOS default' };
    }
  }

  const pathVersion = probeBlenderBinary('blender');
  if (pathVersion) {
    return { bin: 'blender', version: pathVersion, source: 'PATH' };
  }

  throw new Error(
    `Blender binary not found. Checked BLENDER_BIN, "${MACOS_BLENDER_BIN}", and "blender" on PATH. ` +
      'Install Blender 4.5 LTS or set BLENDER_BIN=/path/to/blender.'
  );
}

function resolveGltfTransformCommand() {
  const binName =
    process.platform === 'win32' ? 'gltf-transform.cmd' : 'gltf-transform';
  const localBin = path.join(ROOT_DIR, 'node_modules/.bin', binName);

  if (fs.existsSync(localBin)) {
    const probe = spawnSync(localBin, ['--version'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    if (!probe.error && probe.status === 0) {
      return {
        cmd: localBin,
        baseArgs: [],
        version: (probe.stdout || '').trim() || 'unknown',
      };
    }
  }

  const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const npxProbe = spawnSync(
    npxCmd,
    ['--no-install', 'gltf-transform', '--version'],
    {
      cwd: ROOT_DIR,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );
  if (!npxProbe.error && npxProbe.status === 0) {
    return {
      cmd: npxCmd,
      baseArgs: ['--no-install', 'gltf-transform'],
      version: (npxProbe.stdout || '').trim() || 'unknown',
    };
  }

  throw new Error(
    '@gltf-transform/cli is not available. Run `npm install -D @gltf-transform/cli` first.'
  );
}

function verifyDracoDecoderFiles() {
  const missing = REQUIRED_DRACO_FILES.filter((fileName) => {
    const filePath = path.join(DRACO_DIR, fileName);
    return !fs.existsSync(filePath) || fs.statSync(filePath).size === 0;
  });

  if (missing.length > 0) {
    throw new Error(
      `Missing or empty Draco decoder file(s) in public/draco/: ${missing.join(', ')}. ` +
        'Copy them from node_modules/three/examples/jsm/libs/draco/gltf/.'
    );
  }
}

function parseArgs(argv) {
  let checkOnly = false;
  let onlyTarget = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--check') {
      checkOnly = true;
    } else if (arg === '--only') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) {
        throw new Error(
          'Flag --only requires a target id (museum-exterior | lobby-hub | gallery-kit | book-kit).'
        );
      }
      onlyTarget = value.trim().toLowerCase();
      i += 1;
    } else if (arg.startsWith('--only=')) {
      onlyTarget = arg.slice('--only='.length).trim().toLowerCase();
    } else {
      throw new Error(`Unknown flag: ${arg}. Supported flags: --check, --only <id>.`);
    }
  }

  return { checkOnly, onlyTarget };
}

function selectTargets(onlyTarget) {
  if (!onlyTarget) {
    return PIPELINE_TARGETS;
  }
  const matched = PIPELINE_TARGETS.filter((target) =>
    target.aliases.includes(onlyTarget)
  );
  if (matched.length === 0) {
    const valid = PIPELINE_TARGETS.map((target) => target.id).join(', ');
    throw new Error(`Unknown target "${onlyTarget}". Valid targets: ${valid}.`);
  }
  return matched;
}

function runBlenderTarget(blenderBin, target) {
  const scriptPath = path.join(BLENDER_SCRIPTS_DIR, target.scriptFile);
  const rawGlbPath = path.join(TMP_DIR, target.rawFile);

  if (fs.existsSync(rawGlbPath)) {
    fs.unlinkSync(rawGlbPath);
  }

  log(`Exporting ${target.id} via ${target.scriptFile}...`);
  const result = spawnSync(
    blenderBin,
    [
      '--background',
      '--factory-startup',
      '--python-exit-code',
      '1',
      '--python',
      scriptPath,
      '--',
      '--output',
      rawGlbPath,
    ],
    {
      cwd: ROOT_DIR,
      stdio: 'inherit',
    }
  );

  if (result.error) {
    throw new Error(
      `Failed to launch Blender for ${target.id}: ${result.error.message}`
    );
  }
  if (result.status !== 0) {
    throw new Error(
      `Blender exited with status ${result.status} while building ${target.id}.`
    );
  }
  if (!fs.existsSync(rawGlbPath)) {
    throw new Error(
      `Expected raw GLB was not produced by ${target.scriptFile}: ${path.relative(ROOT_DIR, rawGlbPath)}`
    );
  }

  return rawGlbPath;
}

function compressGlbTarget(gltfTransform, rawGlbPath, target) {
  const finalGlbPath = path.join(OUTPUT_MODELS_DIR, target.outputFile);

  log(`Compressing ${target.outputFile} (Draco + WebP 1024px)...`);
  const optimizeArgs = [
    ...gltfTransform.baseArgs,
    'optimize',
    rawGlbPath,
    finalGlbPath,
    '--compress',
    'draco',
    '--texture-compress',
    'webp',
    '--texture-size',
    '1024',
    // Preserve TEXCOORD_0 (world-scale UVMap_Tile) and TEXCOORD_1 (UVMap_AO)
    // even before Three.js binds scanned CC0 PBR maps onto TEXCOORD_0 at runtime.
    '--prune-attributes',
    'false',
    '--palette',
    'false',
  ];
  if (target.preserveHierarchy) {
    // Keep modular kit nodes (pillar, frame bars/corners, spotlight, plaque) distinct
    // for independent runtime instantiation and gimbal rotation.
    optimizeArgs.push('--flatten', 'false', '--join', 'false');
  }

  const result = spawnSync(gltfTransform.cmd, optimizeArgs, {
    cwd: ROOT_DIR,
    stdio: 'inherit',
  });

  if (result.error) {
    throw new Error(
      `Failed to launch gltf-transform for ${target.id}: ${result.error.message}`
    );
  }
  if (result.status !== 0) {
    throw new Error(
      `gltf-transform exited with status ${result.status} while compressing ${target.outputFile}.`
    );
  }
  if (!fs.existsSync(finalGlbPath)) {
    throw new Error(
      `Expected compressed GLB was not produced: ${path.relative(ROOT_DIR, finalGlbPath)}`
    );
  }

  return finalGlbPath;
}

function printSizeReport(builtRecords, allTargets) {
  console.info('');
  log('--- GLB Size Report ---');

  const rawByOutput = new Map(
    builtRecords.map((record) => [record.outputFile, record.rawBytes])
  );

  let combinedBytes = 0;
  let hasSingleFileWarning = false;

  for (const target of allTargets) {
    const finalPath = path.join(OUTPUT_MODELS_DIR, target.outputFile);
    if (!fs.existsSync(finalPath)) {
      log(`  ${target.outputFile}: (not yet built)`);
      continue;
    }

    const finalBytes = fs.statSync(finalPath).size;
    combinedBytes += finalBytes;

    const rawBytes = rawByOutput.get(target.outputFile);
    if (typeof rawBytes === 'number' && rawBytes > 0) {
      const reductionPct = ((1 - finalBytes / rawBytes) * 100).toFixed(1);
      log(
        `  ${target.outputFile}: ${formatBytes(rawBytes)} -> ${formatBytes(finalBytes)} (-${reductionPct}%)`
      );
    } else {
      log(`  ${target.outputFile}: ${formatBytes(finalBytes)} (existing)`);
    }

    const targetLimitBytes = target.maxFileBytes ?? MAX_SINGLE_FILE_BYTES;
    if (finalBytes > targetLimitBytes) {
      hasSingleFileWarning = true;
      const msg =
        `${target.outputFile} exceeds its ${formatBytes(targetLimitBytes)} per-file limit ` +
        `(${formatBytes(finalBytes)}).`;
      if (typeof target.maxFileBytes === 'number') {
        throw new Error(msg);
      }
      logWarn(msg);
    }
  }

  log(`  TOTAL: ${formatBytes(combinedBytes)} / 2.50 MB budget`);
  console.info('');

  if (combinedBytes > MAX_TOTAL_BYTES) {
    throw new Error(
      `Combined GLB payload (${formatBytes(combinedBytes)}) exceeds the 2.50 MB budget.`
    );
  }

  if (!hasSingleFileWarning) {
    log('All GLB assets are within the size budget.');
  }
}

function main() {
  const { checkOnly, onlyTarget } = parseArgs(process.argv.slice(2));

  const blender = detectBlenderBinary();
  log(`Detected ${blender.version} via ${blender.source} (${blender.bin})`);

  const gltfTransform = resolveGltfTransformCommand();
  log(`Detected gltf-transform CLI v${gltfTransform.version}`);

  verifyDracoDecoderFiles();
  log(`Verified Draco decoder assets in public/draco/ (${REQUIRED_DRACO_FILES.join(', ')})`);

  if (checkOnly) {
    log('Pipeline environment check passed.');
    return;
  }

  const targets = selectTargets(onlyTarget);
  const missingScripts = targets
    .map((target) => path.join(BLENDER_SCRIPTS_DIR, target.scriptFile))
    .filter((scriptPath) => !fs.existsSync(scriptPath));

  if (missingScripts.length > 0) {
    const relativeList = missingScripts
      .map((scriptPath) => path.relative(ROOT_DIR, scriptPath))
      .join(', ');
    throw new Error(
      `Missing Blender build script(s): ${relativeList}. ` +
        'Add the script(s) and re-run `npm run build:models` (use `--check` to validate tooling only).'
    );
  }

  fs.mkdirSync(TMP_DIR, { recursive: true });
  fs.mkdirSync(OUTPUT_MODELS_DIR, { recursive: true });

  const builtRecords = [];
  for (const target of targets) {
    const rawGlbPath = runBlenderTarget(blender.bin, target);
    const rawBytes = fs.statSync(rawGlbPath).size;
    const finalGlbPath = compressGlbTarget(gltfTransform, rawGlbPath, target);
    const finalBytes = fs.statSync(finalGlbPath).size;

    builtRecords.push({
      outputFile: target.outputFile,
      rawBytes,
      finalBytes,
    });
  }

  printSizeReport(builtRecords, PIPELINE_TARGETS);
}

try {
  main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  logError(message);
  process.exit(1);
}
