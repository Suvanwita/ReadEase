import {
  DEFAULT_PROFILE_ID,
  DEFAULT_READING_PREFERENCES,
  normalizeReadingPreferences,
} from '@readease/adaptive-reader';
import { STORAGE_KEYS } from '@readease/shared';

/**
 * Validate and sanitize a single stored profile entry.
 * Returns null if the entry is corrupt or missing required fields.
 */
export function normalizeProfile(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!id || !name || id === DEFAULT_PROFILE_ID) return null;

  return {
    id,
    name: name.slice(0, 60),
    builtin: false,
    settings: normalizeReadingPreferences(raw.settings),
  };
}

/**
 * Sanitize the entire stored profiles array, deduplicating by ID and dropping corrupt entries.
 */
export function normalizeProfiles(rawList) {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set();
  const result = [];

  for (const item of rawList) {
    const clean = normalizeProfile(item);
    if (!clean || seen.has(clean.id)) continue;
    seen.add(clean.id);
    result.push(clean);
  }

  return result;
}

/**
 * Resolve a safe active profile ID, falling back to `default` if the stored ID no longer exists.
 */
export function resolveActiveProfileId(rawId, profiles) {
  if (typeof rawId !== 'string' || !rawId || rawId === DEFAULT_PROFILE_ID) {
    return DEFAULT_PROFILE_ID;
  }
  return profiles.some((p) => p.id === rawId) ? rawId : DEFAULT_PROFILE_ID;
}

/**
 * Load validated preferences, profiles, and active profile ID from Chrome Storage API.
 */
export async function loadPersonalizationState(storage = globalThis.chrome?.storage?.local) {
  if (!storage?.get) {
    return {
      preferences: { ...DEFAULT_READING_PREFERENCES },
      profiles: [],
      activeProfileId: DEFAULT_PROFILE_ID,
    };
  }

  try {
    const stored = await storage.get([
      STORAGE_KEYS.READING_PREFERENCES,
      STORAGE_KEYS.READING_PROFILES,
      STORAGE_KEYS.ACTIVE_PROFILE_ID,
    ]);

    const profiles = normalizeProfiles(stored?.[STORAGE_KEYS.READING_PROFILES]);
    const activeProfileId = resolveActiveProfileId(
      stored?.[STORAGE_KEYS.ACTIVE_PROFILE_ID],
      profiles
    );
    const preferences = normalizeReadingPreferences(stored?.[STORAGE_KEYS.READING_PREFERENCES]);

    return { preferences, profiles, activeProfileId };
  } catch {
    return {
      preferences: { ...DEFAULT_READING_PREFERENCES },
      profiles: [],
      activeProfileId: DEFAULT_PROFILE_ID,
    };
  }
}

export async function saveProfilesState(
  profiles,
  activeProfileId,
  storage = globalThis.chrome?.storage?.local
) {
  const cleanProfiles = normalizeProfiles(profiles);
  const safeActiveId = resolveActiveProfileId(activeProfileId, cleanProfiles);

  if (storage?.set) {
    await storage.set({
      [STORAGE_KEYS.READING_PROFILES]: cleanProfiles,
      [STORAGE_KEYS.ACTIVE_PROFILE_ID]: safeActiveId,
    });
  }

  return { profiles: cleanProfiles, activeProfileId: safeActiveId };
}
