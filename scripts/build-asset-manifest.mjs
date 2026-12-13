#!/usr/bin/env node
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, 'public');
const OUT_FILE = path.join(PUBLIC_DIR, 'assets-manifest.json');

function walk(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walk(full));
    } else if (entry.isFile() && entry.name !== 'assets-manifest.json') {
      out.push(full);
    }
  }
  return out;
}

function sha256Short(buf) {
  return createHash('sha256').update(buf).digest('hex').slice(0, 12);
}

const files = walk(PUBLIC_DIR);
const groups = {
  heroActive: [],
  clayDesktop: [],
  clayMobile: [],
  clayWebm: [],
  brandAndScenes: [],
  unusedOrLegacy: [],
};

const entries = {};
for (const abs of files) {
  const rel = '/' + path.relative(PUBLIC_DIR, abs).replaceAll('\\', '/');
  const buf = fs.readFileSync(abs);
  const hash = sha256Short(buf);
  const bytes = buf.length;
  entries[rel] = { bytes, hash };

  if (rel.startsWith('/hero/') && (rel.endsWith('.webp') || rel.endsWith('_depth.png'))) {
    groups.heroActive.push({ rel, bytes });
  } else if (rel.startsWith('/hero/') && rel.endsWith('.png')) {
    groups.unusedOrLegacy.push({ rel, bytes, reason: 'Superseded by active .webp cutout' });
  } else if (rel.startsWith('/frames/desktop/')) {
    groups.clayDesktop.push({ rel, bytes });
  } else if (rel.startsWith('/frames/mobile/')) {
    groups.clayMobile.push({ rel, bytes });
  } else if (rel.startsWith('/frames/webm/')) {
    groups.clayWebm.push({ rel, bytes });
  } else if (rel.startsWith('/models/')) {
    groups.unusedOrLegacy.push({ rel, bytes, reason: 'Legacy /scene-check model (excluded from APK bundle)' });
  } else if (rel.startsWith('/brand/') || rel.startsWith('/scenes/')) {
    groups.brandAndScenes.push({ rel, bytes });
  }
}

const sumMB = (list) => +(list.reduce((a, x) => a + x.bytes, 0) / 1048576).toFixed(3);

const manifest = {
  generatedAt: new Date().toISOString(),
  version: sha256Short(Buffer.from(JSON.stringify(entries))),
  totalsMB: {
    heroActive: sumMB(groups.heroActive),
    clayDesktop: sumMB(groups.clayDesktop),
    clayMobile: sumMB(groups.clayMobile),
    clayWebm: sumMB(groups.clayWebm),
    brandAndScenes: sumMB(groups.brandAndScenes),
    unusedOrLegacy: sumMB(groups.unusedOrLegacy),
    apkCoreBundleMobile: +(
      sumMB(groups.heroActive) +
      sumMB(groups.clayMobile) +
      sumMB(groups.clayWebm) +
      sumMB(groups.brandAndScenes)
    ).toFixed(3),
  },
  unusedOrLegacy: groups.unusedOrLegacy,
  files: entries,
};

fs.writeFileSync(OUT_FILE, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log('Asset manifest written:', path.relative(ROOT, OUT_FILE));
console.log('Totals (MB):', JSON.stringify(manifest.totalsMB, null, 2));
