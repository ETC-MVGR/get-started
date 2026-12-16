export type ExperienceMode = 'world' | 'standard';

export const ETC_EXPERIENCE_MODE_KEY = 'etc_experience_mode_v1';

export function getSavedExperienceMode(): ExperienceMode | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ETC_EXPERIENCE_MODE_KEY);
    if (raw === 'world' || raw === 'standard') return raw;
    return null;
  } catch {
    return null;
  }
}

export function setSavedExperienceMode(mode: ExperienceMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ETC_EXPERIENCE_MODE_KEY, mode);
  } catch {
    // ignore storage restriction
  }
}
