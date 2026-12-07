/**
 * Asset manifest schema and validation shared by the build validator and the
 * client loader. The manifest is intentionally data-only so it can be checked
 * without a browser or a Three.js context.
 */

export const ASSET_KINDS = ['gltf', 'texture', 'hdri', 'audio', 'map'] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

export interface AssetLod {
  /** Safe path relative to the assets root. */
  path: string;
  /** Approximate screen/coverage distance or LOD index used by the map kit. */
  distance?: number;
}

export interface AssetEntry {
  /** Stable identifier used by code and map definitions. */
  id: string;
  kind: AssetKind;
  /** Safe path relative to the assets root. */
  path: string;
  /** License identifier or short attribution. CC0/original assets only. */
  license: string;
  /** Optional creator/source credit. */
  credit?: string;
  /** Optional content hash for build/version verification. */
  hash?: string;
  /** Optional byte size for budget checks. */
  sizeBytes?: number;
  /** Optional LOD chain for GLTF/model assets. */
  lods?: AssetLod[];
}

export interface AssetManifest {
  version: number;
  /** Build/map asset pack version for client-server compatibility checks. */
  buildHash: string;
  assets: AssetEntry[];
}

export interface AssetValidationIssue {
  code: string;
  message: string;
  assetId?: string;
}

export interface AssetValidationResult {
  ok: boolean;
  issues: AssetValidationIssue[];
  manifest?: AssetManifest;
}

const KIND_SET = new Set<string>(ASSET_KINDS);

const EXTENSIONS: Record<AssetKind, readonly string[]> = {
  gltf: ['.glb', '.gltf'],
  texture: ['.ktx2', '.png', '.jpg', '.jpeg', '.webp'],
  hdri: ['.hdr', '.exr'],
  audio: ['.ogg', '.mp3', '.wav'],
  map: ['.json'],
};

function issue(code: string, message: string, assetId?: string): AssetValidationIssue {
  return { code, message, assetId };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSafeRelativePath(value: string): boolean {
  if (!value || value.length > 240) return false;
  if (value.startsWith('/') || value.startsWith('\\')) return false;
  if (/^[A-Za-z]:/.test(value)) return false;
  if (value.includes('\\') || value.includes('\0')) return false;
  if (value.includes('//')) return false;
  const segments = value.split('/');
  if (segments.some((s) => s === '' || s === '.' || s === '..')) return false;
  return /^[A-Za-z0-9._/-]+$/.test(value);
}

function extensionOf(path: string): string {
  const index = path.lastIndexOf('.');
  return index < 0 ? '' : path.slice(index).toLowerCase();
}

function validatePath(
  value: unknown,
  kind: AssetKind,
  assetId: string,
  label: string,
  issues: AssetValidationIssue[],
): string | null {
  if (typeof value !== 'string' || !isSafeRelativePath(value)) {
    issues.push(issue('BAD_PATH', `${label} must be a safe relative path`, assetId));
    return null;
  }
  if (!EXTENSIONS[kind].includes(extensionOf(value))) {
    issues.push(
      issue(
        'BAD_EXTENSION',
        `${label} extension ${extensionOf(value) || '(none)'} is not valid for ${kind}`,
        assetId,
      ),
    );
  }
  return value;
}

/** Validate an untrusted manifest object (e.g. parsed JSON). */
export function validateAssetManifest(input: unknown): AssetValidationResult {
  const issues: AssetValidationIssue[] = [];

  if (!isRecord(input)) {
    return { ok: false, issues: [issue('BAD_ROOT', 'asset manifest must be an object')] };
  }

  const version = input.version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    issues.push(issue('BAD_VERSION', 'manifest.version must be a positive integer'));
  }

  const buildHash = input.buildHash;
  if (typeof buildHash !== 'string' || buildHash.trim().length === 0) {
    issues.push(issue('BAD_BUILD_HASH', 'manifest.buildHash must be a non-empty string'));
  }

  const rawAssets = input.assets;
  const assets: AssetEntry[] = [];
  if (!Array.isArray(rawAssets)) {
    issues.push(issue('BAD_ASSETS', 'manifest.assets must be an array'));
  } else {
    const ids = new Set<string>();
    const paths = new Set<string>();

    rawAssets.forEach((raw, index) => {
      if (!isRecord(raw)) {
        issues.push(issue('BAD_ASSET', `assets[${index}] must be an object`));
        return;
      }

      const id = raw.id;
      if (typeof id !== 'string' || !/^[A-Za-z0-9._:-]+$/.test(id) || id.length > 96) {
        issues.push(issue('BAD_ID', `assets[${index}].id is invalid`));
      } else if (ids.has(id)) {
        issues.push(issue('DUPLICATE_ID', `duplicate asset id "${id}"`, id));
      } else {
        ids.add(id);
      }

      const kind = raw.kind;
      if (typeof kind !== 'string' || !KIND_SET.has(kind)) {
        issues.push(issue('BAD_KIND', `assets[${index}].kind is invalid`, typeof id === 'string' ? id : undefined));
        return;
      }
      const assetKind = kind as AssetKind;
      const assetId = typeof id === 'string' ? id : `assets[${index}]`;

      const path = validatePath(raw.path, assetKind, assetId, 'path', issues);
      if (path) {
        if (paths.has(path)) {
          issues.push(issue('DUPLICATE_PATH', `duplicate asset path "${path}"`, assetId));
        }
        paths.add(path);
      }

      const license = raw.license;
      if (typeof license !== 'string' || license.trim().length === 0) {
        issues.push(issue('BAD_LICENSE', 'license must be a non-empty string', assetId));
      }

      if (raw.credit !== undefined && typeof raw.credit !== 'string') {
        issues.push(issue('BAD_CREDIT', 'credit must be a string when present', assetId));
      }
      if (raw.hash !== undefined && (typeof raw.hash !== 'string' || raw.hash.length === 0)) {
        issues.push(issue('BAD_HASH', 'hash must be a non-empty string when present', assetId));
      }
      if (
        raw.sizeBytes !== undefined &&
        (typeof raw.sizeBytes !== 'number' || !Number.isFinite(raw.sizeBytes) || raw.sizeBytes < 0)
      ) {
        issues.push(issue('BAD_SIZE', 'sizeBytes must be a non-negative number when present', assetId));
      }

      const lods: AssetLod[] = [];
      if (raw.lods !== undefined) {
        if (!Array.isArray(raw.lods)) {
          issues.push(issue('BAD_LODS', 'lods must be an array when present', assetId));
        } else {
          raw.lods.forEach((rawLod, lodIndex) => {
            if (!isRecord(rawLod)) {
              issues.push(issue('BAD_LOD', `lods[${lodIndex}] must be an object`, assetId));
              return;
            }
            const lodPath = validatePath(rawLod.path, assetKind, assetId, `lods[${lodIndex}].path`, issues);
            if (lodPath) {
              if (paths.has(lodPath)) {
                issues.push(issue('DUPLICATE_PATH', `duplicate asset path "${lodPath}"`, assetId));
              }
              paths.add(lodPath);
            }
            const distance = rawLod.distance;
            if (distance !== undefined && (typeof distance !== 'number' || !Number.isFinite(distance) || distance < 0)) {
              issues.push(issue('BAD_LOD_DISTANCE', 'lod distance must be a non-negative number', assetId));
            }
            if (lodPath) lods.push({ path: lodPath, distance: typeof distance === 'number' ? distance : undefined });
          });
        }
      }

      if (
        typeof id === 'string' &&
        typeof kind === 'string' &&
        KIND_SET.has(kind) &&
        typeof raw.path === 'string' &&
        typeof license === 'string'
      ) {
        assets.push({
          id,
          kind: assetKind,
          path: raw.path,
          license,
          credit: typeof raw.credit === 'string' ? raw.credit : undefined,
          hash: typeof raw.hash === 'string' ? raw.hash : undefined,
          sizeBytes: typeof raw.sizeBytes === 'number' ? raw.sizeBytes : undefined,
          lods: lods.length ? lods : undefined,
        });
      }
    });
  }

  if (issues.length > 0) return { ok: false, issues };

  return {
    ok: true,
    issues,
    manifest: {
      version: version as number,
      buildHash: (buildHash as string).trim(),
      assets,
    },
  };
}
