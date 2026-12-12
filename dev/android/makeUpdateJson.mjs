#!/usr/bin/env node
// dev/android/makeUpdateJson.mjs
//
// 生成应用内更新用的 update.json：读 APK 的版本号，顺手算大小和 sha256，把发版说明拼成 notes。
// 所有发版都得跑这个，否则「检查更新」读到的是旧清单，用户永远等不到新版。
//
// 用法：
//   node dev/android/makeUpdateJson.mjs --apk <path> --out <dir> [--notes "一行一条"]
//        [--base https://github.com/Jokehjh/Joke-Android/releases/download/v0.2.13/]

import { createHash } from 'node:crypto';
import { readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

const args = process.argv.slice(2);
const flag = (name, fallback = '') => {
    const index = args.indexOf(`--${name}`);
    return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};

const apkPath = resolve(flag('apk'));
const outDir = resolve(flag('out', dirname(apkPath)));
const base = flag('base');
const notes = flag('notes').split('|').map(line => line.trim()).filter(Boolean);
const publishedAt = new Date().toISOString();

/** versionCode/versionName 直接读 apktool 太重，这里读 AndroidManifest 的编译结果不现实，
 *  所以从 build.gradle + package.json 拿，--apk 只用来算大小和哈希。 */
const root = resolve(dirname(new URL(import.meta.url).pathname), '../..');
const gradle = readFileSync(join(root, 'android/app/build.gradle'), 'utf8');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const versionCode = Number(/versionCode\s+(\d+)/.exec(gradle)?.[1]);
const version = pkg.version;

if (!Number.isFinite(versionCode) || !version) {
    console.error('[update] 读不到版本号，检查 android/app/build.gradle 与 package.json');
    process.exit(1);
}

const bytes = readFileSync(apkPath);
const sha256 = createHash('sha256').update(bytes).digest('hex');
const apkName = basename(apkPath);

const manifest = {
    version,
    versionCode,
    apk: base ? `${base}${apkName}` : apkName,
    size: statSync(apkPath).size,
    sha256,
    publishedAt,
    notes,
};

mkdirSync(outDir, { recursive: true });
const out = join(outDir, 'update.json');
writeFileSync(out, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`[update] ${out} → v${version} (${versionCode}) · ${(manifest.size / 1048576).toFixed(2)} MB`);
