#!/usr/bin/env node
/**
 * Erzeugt dynamische Dev-Versionsmetadaten aus dem Git-Verlauf (`version.json`)
 * und aktualisiert die Cache-Version im Service Worker (`sw.js`).
 *
 * Verwendung:
 *   node scripts/update-version.mjs                  # Aktualisiert version.json & sw.js im Projektverzeichnis
 *   node scripts/update-version.mjs --out-dir _site  # Baut vollständiges GitHub-Pages-Artefakt in _site/
 */

import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '..');

function runGit(args, fallback = '') {
  try {
    return execSync(`git ${args}`, {
      cwd: ROOT_DIR,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return fallback;
  }
}

function parseRepoSlug(remoteUrl) {
  if (!remoteUrl) return '';
  const sshMatch = remoteUrl.match(/github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?$/i);
  return sshMatch ? sshMatch[1] : '';
}

function parseArgs(argv) {
  let outDir = null;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--out-dir' && argv[i + 1]) {
      outDir = resolve(ROOT_DIR, argv[i + 1]);
      i += 1;
    }
  }
  return { outDir };
}

function collectVersionMetadata() {
  const versionFile = join(ROOT_DIR, 'VERSION');
  const baseVersion = existsSync(versionFile)
    ? readFileSync(versionFile, 'utf8').trim() || '0.1.0'
    : '0.1.0';

  const commitCountRaw = runGit('rev-list --count HEAD', '0');
  const commitCount = Number.parseInt(commitCountRaw, 10) || 0;
  const commitSha = runGit('rev-parse --short=7 HEAD', 'local');
  const commitFullSha = runGit('rev-parse HEAD', '');
  const commitDate = runGit('log -1 --format=%cI', new Date().toISOString());
  const gitBranch = runGit('rev-parse --abbrev-ref HEAD', 'main');
  const branch =
    process.env.GITHUB_REF_NAME ||
    (gitBranch && gitBranch !== 'HEAD' ? gitBranch : 'main');
  const repository =
    process.env.GITHUB_REPOSITORY ||
    parseRepoSlug(runGit('remote get-url origin', ''));

  const channel = 'dev';
  const version = `${baseVersion}-${channel}.${commitCount}+${commitSha}`;
  const displayVersion = `v${baseVersion}-${channel}.${commitCount}`;

  return {
    version,
    displayVersion,
    baseVersion,
    channel,
    commitCount,
    commitSha,
    commitFullSha,
    commitDate,
    branch,
    repository,
  };
}

function stampServiceWorker(swPath, cacheVersion) {
  if (!existsSync(swPath)) {
    return false;
  }
  const source = readFileSync(swPath, 'utf8');
  const updated = source.replace(
    /const CACHE_VERSION = '[^']*';/,
    `const CACHE_VERSION = '${cacheVersion}';`
  );
  if (updated !== source) {
    writeFileSync(swPath, updated, 'utf8');
    return true;
  }
  return false;
}

function buildStaticSite(outDir, metadata) {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  const staticEntries = [
    'index.html',
    'manifest.webmanifest',
    'sw.js',
    '.nojekyll',
    'icons',
  ];

  for (const entry of staticEntries) {
    const src = join(ROOT_DIR, entry);
    if (existsSync(src)) {
      cpSync(src, join(outDir, entry), { recursive: true });
    }
  }

  writeFileSync(
    join(outDir, 'version.json'),
    `${JSON.stringify(metadata, null, 2)}\n`,
    'utf8'
  );
  stampServiceWorker(join(outDir, 'sw.js'), metadata.version);
}

const { outDir } = parseArgs(process.argv.slice(2));
const metadata = collectVersionMetadata();

if (outDir) {
  buildStaticSite(outDir, metadata);
  console.log(`GitHub-Pages-Artefakt gebaut in ${outDir}`);
} else {
  writeFileSync(
    join(ROOT_DIR, 'version.json'),
    `${JSON.stringify(metadata, null, 2)}\n`,
    'utf8'
  );
  stampServiceWorker(join(ROOT_DIR, 'sw.js'), metadata.version);
}

console.log(
  `Version: ${metadata.version} | Commit-Datum: ${metadata.commitDate} | Branch: ${metadata.branch}`
);
