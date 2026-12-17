import { BudgetSession } from '../types';
import { STORAGE_KEYS } from '../constants';

export function loadBudgetImagesMap(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.BUDGET_IMAGES);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, string[]>;
    }
  } catch {
    // Ignore parse error
  }
  return {};
}

export function saveBudgetImagesMap(map: Record<string, string[]>): boolean {
  try {
    const cleaned: Record<string, string[]> = {};
    for (const [id, imgs] of Object.entries(map)) {
      if (Array.isArray(imgs) && imgs.length > 0) {
        cleaned[id] = imgs;
      }
    }
    localStorage.setItem(STORAGE_KEYS.BUDGET_IMAGES, JSON.stringify(cleaned));
    return true;
  } catch {
    return false;
  }
}

export function attachLocalBudgetImages(sessions: BudgetSession[]): BudgetSession[] {
  const imagesMap = loadBudgetImagesMap();
  return sessions.map((session) => {
    const stored = imagesMap[session.id];
    if (stored && stored.length > 0) {
      return { ...session, images: stored };
    }
    return { ...session, images: Array.isArray(session.images) ? session.images : [] };
  });
}

export function persistBudgetTickets(list: BudgetSession[], preserveOtherImages = true): boolean {
  const existingMap = preserveOtherImages ? loadBudgetImagesMap() : {};
  const nextImagesMap: Record<string, string[]> = { ...existingMap };
  const activeIds = new Set<string>();

  const stripped = list.map((session) => {
    activeIds.add(session.id);
    if (Array.isArray(session.images) && session.images.length > 0) {
      nextImagesMap[session.id] = session.images;
    } else {
      delete nextImagesMap[session.id];
    }
    const { images: _ignored, ...rest } = session;
    return rest;
  });

  if (!preserveOtherImages) {
    for (const key of Object.keys(nextImagesMap)) {
      if (!activeIds.has(key)) delete nextImagesMap[key];
    }
  }

  if (!saveBudgetImagesMap(nextImagesMap)) {
    return false;
  }

  try {
    localStorage.setItem(STORAGE_KEYS.BUDGET_SESSIONS, JSON.stringify(stripped));
    return true;
  } catch {
    return false;
  }
}

export function loadInitialBudgetTickets(): BudgetSession[] {
  let list: BudgetSession[] = [];
  let hadInlineImages = false;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.BUDGET_SESSIONS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        list = parsed.map((item) => {
          if (Array.isArray(item?.images) && item.images.length > 0) {
            hadInlineImages = true;
          }
          return item;
        });
      }
    }
  } catch {
    // Fallback to empty list
  }

  // One-time migration if a previous unsaved draft existed in BUDGET_ACTIVE_SESSION
  let migratedDraft = false;
  try {
    const draftRaw = localStorage.getItem(STORAGE_KEYS.BUDGET_ACTIVE_SESSION);
    if (draftRaw) {
      const draft = JSON.parse(draftRaw) as BudgetSession;
      if (
        draft &&
        typeof draft.id === 'string' &&
        Array.isArray(draft.entries) &&
        (draft.budgetAmount > 0 || draft.entries.length > 0) &&
        !list.some((s) => s.id === draft.id)
      ) {
        list = [draft, ...list];
        migratedDraft = true;
      }
      localStorage.removeItem(STORAGE_KEYS.BUDGET_ACTIVE_SESSION);
    }
  } catch {
    // Ignore migration errors
  }

  const imagesMap = loadBudgetImagesMap();
  const merged = list.map((session) => {
    const inlineImgs = Array.isArray(session.images) ? session.images : [];
    const storedImgs = imagesMap[session.id] || [];
    return {
      ...session,
      images: inlineImgs.length > 0 ? inlineImgs : storedImgs,
    };
  });

  if (hadInlineImages || migratedDraft) {
    persistBudgetTickets(merged, true);
  }

  return merged;
}
