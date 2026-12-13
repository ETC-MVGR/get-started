#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC_DIST = path.join(ROOT, 'dist');
const APK_DIST = path.join(ROOT, 'dist-apk');

if (!fs.existsSync(SRC_DIST)) {
  console.error('Missing dist/ directory. Run `npm run build` first.');
  process.exit(1);
}

fs.rmSync(APK_DIST, { recursive: true, force: true });

let keptBytes = 0;
let prunedBytes = 0;
let keptFiles = 0;
let prunedFiles = 0;

function shouldSkip(relUnix) {
  // Exclude heavy unused 3D models, unused PNG masters, and desktop-only Clay frames from APK bundle
  if (relUnix.startsWith('models/')) return true;
  if (relUnix.startsWith('frames/desktop/')) return true;
  if (relUnix === 'hero/arm_human.png' || relUnix === 'hero/arm_robotic.png') return true;
  return false;
}

function copyDir(srcDir, dstDir) {
  fs.mkdirSync(dstDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const dstPath = path.join(dstDir, entry.name);
    const relUnix = path.relative(SRC_DIST, srcPath).replaceAll('\\', '/');

    if (entry.isDirectory()) {
      if (relUnix === 'models' || relUnix === 'frames/desktop') {
        // Count pruned size cleanly without copying into APK webDir
        const walkBytes = (d) => {
          for (const sub of fs.readdirSync(d, { withFileTypes: true })) {
            const p = path.join(d, sub.name);
            if (sub.isDirectory()) walkBytes(p);
            else {
              prunedBytes += fs.statSync(p).size;
              prunedFiles += 1;
            }
          }
        };
        walkBytes(srcPath);
        continue;
      }
      copyDir(srcPath, dstPath);
    } else if (entry.isFile()) {
      const sz = fs.statSync(srcPath).size;
      if (shouldSkip(relUnix)) {
        prunedBytes += sz;
        prunedFiles += 1;
        continue;
      }
      fs.copyFileSync(srcPath, dstPath);
      keptBytes += sz;
      keptFiles += 1;
    }
  }
}

copyDir(SRC_DIST, APK_DIST);
console.log(
  `Prepared dist-apk/: ${keptFiles} files (${(keptBytes / 1048576).toFixed(2)} MB) kept, ` +
    `${prunedFiles} unused/desktop files (${(prunedBytes / 1048576).toFixed(2)} MB) pruned.`,
);
