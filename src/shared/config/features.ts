/**
 * Build/session feature flags for the Stage 2 pipeline.
 *
 * All flags default to false so the shipped legacy game remains the default
 * until the new map/renderer/asset paths are validated.
 *
 * Client usage:
 *   const flags = parseFeatureFlags(window.location.search);
 *
 * Supported query forms:
 *   ?features=newRenderer,mapSchemaV2
 *   ?feature=newRenderer&feature=lodSystem
 *   ?features=all
 *   ?features=all,-minimap
 *
 * Unknown flags are ignored; a leading "-" disables a flag.
 */

export const FEATURE_FLAG_NAMES = [
  'newRenderer',
  'assetPipeline',
  'mapSchemaV2',
  'spatialBroadphase',
  'lodSystem',
  'portalCulling',
  'minimap',
] as const;

export type FeatureFlag = (typeof FEATURE_FLAG_NAMES)[number];

export type FeatureFlags = Record<FeatureFlag, boolean>;

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  newRenderer: false,
  assetPipeline: false,
  mapSchemaV2: false,
  spatialBroadphase: false,
  lodSystem: false,
  portalCulling: false,
  minimap: false,
};

const FLAG_SET = new Set<string>(FEATURE_FLAG_NAMES);

function isFeatureFlag(name: string): name is FeatureFlag {
  return FLAG_SET.has(name);
}

/**
 * Parse feature flags from a URL search string without depending on `window`.
 * Passing an empty string returns the defaults.
 */
export function parseFeatureFlags(
  search: string,
  base: FeatureFlags = DEFAULT_FEATURE_FLAGS,
): FeatureFlags {
  const out: FeatureFlags = { ...base };
  const raw = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(raw);
  const tokens: string[] = [];

  for (const value of params.getAll('feature')) {
    tokens.push(...value.split(/[,\s]+/));
  }
  for (const value of params.getAll('features')) {
    tokens.push(...value.split(/[,\s]+/));
  }

  for (const tokenRaw of tokens) {
    const token = tokenRaw.trim();
    if (!token) continue;
    if (token === 'all') {
      for (const name of FEATURE_FLAG_NAMES) out[name] = true;
      continue;
    }
    if (token === 'none') {
      for (const name of FEATURE_FLAG_NAMES) out[name] = false;
      continue;
    }
    const disabled = token.startsWith('-');
    const name = disabled ? token.slice(1) : token;
    if (!isFeatureFlag(name)) continue;
    out[name] = !disabled;
  }

  return out;
}

/** Convenience helper for one-off checks. */
export function isFeatureEnabled(
  name: FeatureFlag,
  search: string,
  base: FeatureFlags = DEFAULT_FEATURE_FLAGS,
): boolean {
  return parseFeatureFlags(search, base)[name];
}
