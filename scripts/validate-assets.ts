/**
 * Validate assets/manifest.json without adding a runtime dependency.
 * Checks schema safety and that declared files exist on disk.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateAssetManifest, type AssetValidationIssue } from '../src/shared/assets/manifest';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const assetsDir = join(root, 'assets');
const manifestPath = join(assetsDir, 'manifest.json');

function addFileChecks(
  path: string,
  assetId: string,
  label: string,
  issues: AssetValidationIssue[],
): void {
  const full = join(assetsDir, path);
  if (!full.startsWith(assetsDir)) {
    issues.push({ code: 'PATH_ESCAPE', message: `${label} escapes assets root`, assetId });
    return;
  }
  if (!existsSync(full)) {
    issues.push({ code: 'MISSING_FILE', message: `${label} not found: ${path}`, assetId });
    return;
  }
  if (!statSync(full).isFile()) {
    issues.push({ code: 'NOT_FILE', message: `${label} is not a file: ${path}`, assetId });
  }
}

function main(): void {
  if (!existsSync(manifestPath)) {
    console.error(`[assets] manifest not found: ${manifestPath}`);
    process.exitCode = 1;
    return;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch (error) {
    console.error(`[assets] invalid JSON in ${manifestPath}`, error);
    process.exitCode = 1;
    return;
  }

  const result = validateAssetManifest(parsed);
  const issues = [...result.issues];
  if (result.manifest) {
    for (const asset of result.manifest.assets) {
      addFileChecks(asset.path, asset.id, 'path', issues);
      for (const lod of asset.lods ?? []) {
        addFileChecks(lod.path, asset.id, 'lod path', issues);
      }
    }
  }

  if (issues.length > 0) {
    console.error(`[assets] ${issues.length} issue(s) in assets/manifest.json`);
    for (const item of issues) {
      const id = item.assetId ? ` (${item.assetId})` : '';
      console.error(`  - [${item.code}]${id} ${item.message}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(
    `[assets] manifest valid: ${result.manifest?.assets.length ?? 0} asset(s), build ${result.manifest?.buildHash ?? 'unknown'}`,
  );
}

main();
