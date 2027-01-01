/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { AlertTriangle, HandCoins, WalletCards, X } from 'lucide-react';
import { Header, ActiveTab } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { FloatingCalculator } from './components/CalculatorPopup';
import { AllocateTab } from './components/AllocateTab';
import { HistoryTab } from './components/HistoryTab';
import { BudgetTab } from './components/BudgetTab';
import { DebtFundTab } from './components/DebtFundTab';
import { SettingsTab } from './components/SettingsTab';
import { HubNavigationRequest, PersonalHubTab } from './components/hub/PersonalHubTab';
import { LoginScreen } from './components/LoginScreen';
import { PreLoginSplash } from './components/PreLoginSplash';
import { AuthErrorKind } from './components/AuthErrorNotice';
import {
  TetBanner,
  TetBlossomPetals,
  TetCornerMotifs,
  TetFooterBlessing,
  TetSectionBanner,
} from './components/TetDecorations';
import {
  AppTheme,
  applyAppTheme,
  isTetTheme,
  loadAppTheme,
  loadTetBannerDismissed,
  loadTetPetalsEnabled,
  saveAppTheme,
  saveTetBannerDismissed,
  saveTetPetalsEnabled,
} from './utils/theme';
import { AppSettings, AllocationRecord, BudgetSession, DebtFund, FundRule } from './types';
import { HubData, ReminderItem } from './types/hub';
import { APP_LOGO_URL, DEFAULT_SETTINGS, STORAGE_KEYS } from './constants';
import {
  DEFAULT_HUB_DATA,
  HUB_STORAGE_KEY,
  loadHubData,
  saveHubData,
} from './utils/hubStorage';
import {
  attachLocalBudgetImages,
  loadInitialBudgetTickets,
  persistBudgetTickets,
} from './utils/budgetStorage';
import { loadInitialDebtFunds, persistDebtFunds } from './utils/debtStorage';
import { safeGetLocalStorage, safeSetLocalStorage } from './utils/imageUtils';
import {
  AckedOccurrence,
  closeReminderNotifications,
  collectDueReminderNotifications,
  consumeAckFromUrlParams,
  consumeOpenRemindersFromSwCache,
  getNextPushInfo,
  makeDismissedKey,
  markReminderSlotFired,
  sendLockScreenNotification,
  syncAckedOccurrencesFromSwCache,
  syncFiredTagsFromSwCache,
} from './utils/reminders';
import {
  isBackgroundPushActive,
  refreshPushStatus,
  subscribePushStatus,
  syncRemindersToPushServer,
} from './utils/pushClient';
import {
  auth,
  FIREBASE_CONSOLE_UPGRADE_URL,
  isCurrentDomainAuthorizedSync,
  isQuotaExceededError,
  refreshAuthorizedDomains,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import {
  allocationRecordsCodec,
  budgetSessionsCodec,
  CloudUserProfile,
  CollectionCodec,
  deadlinesCodec,
  debtFundsCodec,
  docsCodec,
  ensureAndLoadUserProfile,
  eventsCodec,
  fetchUserCollection,
  notesCodec,
  remindersCodec,
  sanitizeId,
  serializeUserProfile,
  subscribeUserCollection,
  subscribeUserProfile,
  syncCollectionDiff,
  updateUserProfileDoc,
  uploadMissingCollectionItems,
} from './utils/cloudSync';

function loadInitialSettings(): AppSettings {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed.houseRent === 'number' && Array.isArray(parsed.funds)) {
        const hasIncidentals = parsed.funds.some((f: FundRule) => f.id === 'incidentals');
        const mergedFunds: FundRule[] = [];
        parsed.funds.forEach((f: FundRule) => {
          const def = DEFAULT_SETTINGS.funds.find((df) => df.id === f.id);
          let storage = f.storageLocation || def?.storageLocation || 'Khác';
          if (f.id === 'parents' && storage === 'MoMo') {
            storage = 'MoMo (Bố mẹ)';
          }
          if (f.id === 'savings' && storage === 'MoMo') {
            storage = 'MoMo (Tích lũy)';
          }

          if (!hasIncidentals && f.id === 'entertainment') {
            const pct = Number(f.percentage) || 0;
            const firstHalf = Math.ceil(pct / 2);
            const secondHalf = pct - firstHalf;
            const incDef = DEFAULT_SETTINGS.funds.find((df) => df.id === 'incidentals')!;
            mergedFunds.push({
              ...f,
              name: f.name === 'Vui chơi / phát sinh' ? 'Vui chơi' : f.name,
              description: def?.description || f.description,
              percentage: firstHalf,
              isQuickTransferTarget: false,
              storageLocation: storage,
            });
            mergedFunds.push({
              ...incDef,
              percentage: secondHalf,
              storageLocation: storage,
              isQuickTransferTarget: false,
            });
          } else {
            mergedFunds.push({
              ...f,
              isQuickTransferTarget: false,
              storageLocation: storage,
            });
          }
        });
        return {
          ...parsed,
          houseRentStorage: parsed.houseRentStorage || DEFAULT_SETTINGS.houseRentStorage || 'SHB',
          funds: mergedFunds,
        };
      }
    }
  } catch {
    // Fallback
  }
  return DEFAULT_SETTINGS;
}

function loadInitialRecords(): AllocationRecord[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.HISTORY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {
    // Fallback
  }
  return [];
}

function mapsEqual(a: Map<string, string> | undefined, b: Map<string, string>): boolean {
  if (!a || a.size !== b.size) return false;
  for (const [k, v] of b.entries()) {
    if (a.get(k) !== v) return false;
  }
  return true;
}

function hasCollectionDiff<T extends { id: string }>(
  codec: CollectionCodec<T>,
  items: T[],
  syncedMap: Map<string, string> | undefined
): boolean {
  if (!syncedMap) return items.length > 0;
  const seen = new Set<string>();
  for (const item of items.slice(0, 200)) {
    const id = sanitizeId(item.id);
    if (seen.has(id)) continue;
    seen.add(id);
    const serialized = JSON.stringify(codec.serialize(item).mutable);
    if (syncedMap.get(id) !== serialized) return true;
  }
  return seen.size !== syncedMap.size;
}

function mergeRemoteAndLocal<T extends { id: string }>(remote: T[], local: T[]): T[] {
  const byId = new Map<string, T>();
  for (const item of remote) {
    byId.set(sanitizeId(item.id), item);
  }
  for (const item of local) {
    const id = sanitizeId(item.id);
    if (!byId.has(id)) {
      byId.set(id, { ...item, id });
    }
  }
  return Array.from(byId.values());
}

function mergePendingAcks(
  items: ReminderItem[],
  pendingMap: Map<string, { occKey: string; at: number }>
): ReminderItem[] {
  if (pendingMap.size === 0) return items;
  const now = Date.now();
  const TTL_MS = 2 * 60_000;
  for (const [id, entry] of Array.from(pendingMap.entries())) {
    if (now - entry.at > TTL_MS) pendingMap.delete(id);
  }
  if (pendingMap.size === 0) return items;

  return items.map((rem) => {
    const pending = pendingMap.get(rem.id);
    if (!pending) return rem;
    const remoteOcc =
      rem.lastNotifiedFor && rem.lastNotifiedFor.startsWith('done:')
        ? rem.lastNotifiedFor.slice(5)
        : '';
    if (remoteOcc && remoteOcc >= pending.occKey) {
      pendingMap.delete(rem.id);
      return rem;
    }
    return { ...rem, lastNotifiedFor: makeDismissedKey(pending.occKey) };
  });
}

function sortRecords(list: AllocationRecord[]): AllocationRecord[] {
  return [...list].sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
}

function sortByUpdatedDesc<T extends { updatedAt?: string; createdAt?: string }>(list: T[]): T[] {
  return [...list].sort((a, b) =>
    (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')
  );
}

function sortByCreatedDesc<T extends { createdAt?: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

function mapAuthErrorToVietnamese(
  error: unknown
): { message: string; kind: AuthErrorKind } | null {
  const code = (error as { code?: string } | null)?.code || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return null;
  }
  if (code === 'auth/unauthorized-domain') {
    return {
      message: 'Tên miền hiện tại chưa được cấp phép đăng nhập Google.',
      kind: 'unauthorized-domain',
    };
  }
  if (code === 'auth/ios-standalone-popup') {
    return {
      message:
        'Không thể hoàn tất đăng nhập Google khi mở từ biểu tượng màn hình chính iPhone. Vui lòng mở trực tiếp đường dẫn bằng Safari để đăng nhập.',
      kind: 'ios-standalone',
    };
  }
  if (code === 'auth/popup-blocked') {
    return {
      message: 'Trình duyệt đang chặn cửa sổ đăng nhập. Vui lòng cho phép popup rồi thử lại.',
      kind: 'generic',
    };
  }
  if (code === 'auth/network-request-failed') {
    return {
      message: 'Không có kết nối mạng. Vui lòng kiểm tra internet rồi thử lại.',
      kind: 'generic',
    };
  }
  return {
    message: 'Không thể đăng nhập bằng Google. Vui lòng thử lại.',
    kind: 'generic',
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('tab') === 'hub') return 'hub';
    } catch {
      // ignore
    }
    return 'allocate';
  });
  const [hubNavRequest, setHubNavRequest] = useState<HubNavigationRequest | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('tab') === 'hub' && params.get('section') === 'reminders') {
        const rid = params.get('reminderId') || undefined;
        return { section: 'reminders', reminderId: rid, nonce: Date.now() };
      }
    } catch {
      // ignore
    }
    return null;
  });
  const [openedFromNotif, setOpenedFromNotif] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('tab') === 'hub' && params.get('section') === 'reminders';
    } catch {
      return false;
    }
  });
  const [settingsNavRequest, setSettingsNavRequest] = useState<{
    view: 'monthlyPresets';
    nonce: number;
  } | null>(null);
  const [isHistoryExpandedView, setIsHistoryExpandedView] = useState(false);

  // Auth & gate state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(
    () => typeof window !== 'undefined' && window.location.protocol === 'file:'
  );
  const [splashDone, setSplashDone] = useState(false);
  const [isGuest, setIsGuest] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.location.protocol === 'file:') return true;
    return safeGetLocalStorage(STORAGE_KEYS.GUEST_MODE) === '1';
  });
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorKind, setAuthErrorKind] = useState<AuthErrorKind | null>(null);
  const [isRecheckingDomain, setIsRecheckingDomain] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [quotaBannerDismissed, setQuotaBannerDismissed] = useState(false);

  // Local appearance & profile state
  const [loginBgUrl, setLoginBgUrl] = useState<string>(() =>
    safeGetLocalStorage(STORAGE_KEYS.LOGIN_BG)
  );
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string>(() =>
    safeGetLocalStorage(STORAGE_KEYS.USER_AVATAR)
  );
  const [displayName, setDisplayName] = useState<string>(() =>
    safeGetLocalStorage(STORAGE_KEYS.USER_DISPLAY_NAME)
  );
  const [appTheme, setAppTheme] = useState<AppTheme>(() => loadAppTheme());
  const [tetPetalsEnabled, setTetPetalsEnabled] = useState<boolean>(() => loadTetPetalsEnabled());
  const [tetBannerDismissed, setTetBannerDismissed] = useState<boolean>(() =>
    loadTetBannerDismissed()
  );

  useEffect(() => {
    applyAppTheme(appTheme);
  }, [appTheme]);

  const handleChangeAppTheme = useCallback((next: AppTheme) => {
    setAppTheme(next);
    saveAppTheme(next);
    if (isTetTheme(next)) {
      setTetBannerDismissed(false);
      saveTetBannerDismissed(false);
    }
  }, []);

  const handleChangeTetPetalsEnabled = useCallback((enabled: boolean) => {
    setTetPetalsEnabled(enabled);
    saveTetPetalsEnabled(enabled);
  }, []);

  const handleChangeTetBannerDismissed = useCallback((dismissed: boolean) => {
    setTetBannerDismissed(dismissed);
    saveTetBannerDismissed(dismissed);
  }, []);

  // App data state
  const [settings, setSettings] = useState<AppSettings>(() => loadInitialSettings());
  const [records, setRecords] = useState<AllocationRecord[]>(() => loadInitialRecords());
  const [budgetSection, setBudgetSection] = useState<'budget' | 'debt'>('budget');
  const [budgetSessions, setBudgetSessions] = useState<BudgetSession[]>(() =>
    loadInitialBudgetTickets()
  );
  const [debtFunds, setDebtFunds] = useState<DebtFund[]>(() =>
    loadInitialDebtFunds()
  );
  const [hubData, setHubData] = useState<HubData>(() => loadHubData());

  // Fresh refs for sync callbacks
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const recordsRef = useRef(records);
  recordsRef.current = records;
  const budgetSessionsRef = useRef(budgetSessions);
  budgetSessionsRef.current = budgetSessions;
  const debtFundsRef = useRef(debtFunds);
  debtFundsRef.current = debtFunds;
  const hubDataRef = useRef(hubData);
  hubDataRef.current = hubData;
  const displayNameRef = useRef(displayName);
  displayNameRef.current = displayName;
  const authUserRef = useRef(authUser);
  authUserRef.current = authUser;
  const remindersRef = useRef(hubData.reminders);
  remindersRef.current = hubData.reminders;
  const pendingLocalAcksRef = useRef<Map<string, { occKey: string; at: number }>>(new Map());
  const lastHandledOpenIdRef = useRef<string | null>(null);

  // Echo-write prevention & debounce tracking
  const syncReadyUidRef = useRef<string | null>(null);
  const syncedProfileRef = useRef<string | null>(null);
  const syncedMapsRef = useRef<Record<string, Map<string, string>>>({});
  const syncTimersRef = useRef<Record<string, number>>({});
  const activeWritesRef = useRef(0);

  const clearAllSyncTimers = useCallback(() => {
    for (const key of Object.keys(syncTimersRef.current)) {
      window.clearTimeout(syncTimersRef.current[key]);
    }
    syncTimersRef.current = {};
  }, []);

  const handleQuotaHit = useCallback(() => {
    setQuotaExceeded(true);
    setQuotaBannerDismissed(false);
    setIsSyncing(false);
  }, []);

  // Listen to Firebase Auth state (persists automatically across reloads until sign-out)
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
      return;
    }
    let settled = false;
    const markReady = () => {
      if (settled) return;
      settled = true;
      setAuthReady(true);
    };

    // Guard against hanging IndexedDB/storage inside iframes, private browsing, or slow networks
    const fallbackTimer = window.setTimeout(markReady, 4000);

    const unsub = onAuthStateChanged(
      auth,
      (user) => {
        setAuthUser(user);
        markReady();
        if (user) {
          setIsGuest(false);
          safeSetLocalStorage(STORAGE_KEYS.GUEST_MODE, '');
          setAuthError(null);
          setAuthErrorKind(null);
        }
      },
      () => {
        markReady();
      }
    );

    return () => {
      window.clearTimeout(fallbackTimer);
      unsub();
    };
  }, []);

  // Bootstrap & subscribe to Firestore when signed in with verified Google account
  useEffect(() => {
    const uid = authUser?.uid;
    const emailVerified = authUser?.emailVerified;

    syncReadyUidRef.current = null;
    clearAllSyncTimers();

    if (!uid || !authUser) {
      setIsSyncing(false);
      return;
    }

    if (!emailVerified) {
      setAuthError('Tài khoản Google chưa xác minh email nên dữ liệu tạm thời chỉ lưu trên máy.');
      setAuthErrorKind('generic');
      setIsSyncing(false);
      return;
    }

    let cancelled = false;
    const unsubscribers: Array<() => void> = [];

    const applyRemoteProfile = (profile: CloudUserProfile) => {
      setSettings(profile.settings);
      safeSetLocalStorage(STORAGE_KEYS.SETTINGS, JSON.stringify(profile.settings));

      setHubData((prev) => {
        const next: HubData = {
          ...prev,
          brand: profile.brand,
          pinHash: profile.pinHash,
        };
        saveHubData(next);
        return next;
      });

      setDisplayName(profile.displayName);
      safeSetLocalStorage(STORAGE_KEYS.USER_DISPLAY_NAME, profile.displayName);
    };

    const handleSnapshotError = (error: unknown) => {
      if (isQuotaExceededError(error)) {
        handleQuotaHit();
      }
    };

    const bootstrap = async () => {
      setIsSyncing(true);
      try {
        const initialProfile: CloudUserProfile = {
          displayName: displayNameRef.current || authUser.displayName || 'Người dùng',
          email: authUser.email || '',
          photoUrl: authUser.photoURL || '',
          brand: hubDataRef.current.brand,
          pinHash: hubDataRef.current.pinHash,
          settings: settingsRef.current,
        };

        // Always create/load parent /users/{uid} BEFORE reading any subcollection
        const { profile, serialized, isNewUser } = await ensureAndLoadUserProfile(
          uid,
          initialProfile
        );
        if (cancelled) return;

        syncedProfileRef.current = serialized;
        if (isNewUser) {
          if (!displayNameRef.current && profile.displayName) {
            setDisplayName(profile.displayName);
            safeSetLocalStorage(STORAGE_KEYS.USER_DISPLAY_NAME, profile.displayName);
          }
        } else {
          applyRemoteProfile(profile);
        }

        // Load all 8 subcollections deterministically before attaching outgoing sync
        const [
          recRes,
          budgetRes,
          debtRes,
          notesRes,
          deadlinesRes,
          eventsRes,
          remindersRes,
          docsRes,
        ] = await Promise.all([
          fetchUserCollection(uid, allocationRecordsCodec),
          fetchUserCollection(uid, budgetSessionsCodec),
          fetchUserCollection(uid, debtFundsCodec),
          fetchUserCollection(uid, notesCodec),
          fetchUserCollection(uid, deadlinesCodec),
          fetchUserCollection(uid, eventsCodec),
          fetchUserCollection(uid, remindersCodec),
          fetchUserCollection(uid, docsCodec),
        ]);
        if (cancelled) return;

        syncedMapsRef.current = {
          allocationRecords: recRes.syncedMap,
          budgetSessions: budgetRes.syncedMap,
          debtFunds: debtRes.syncedMap,
          notes: notesRes.syncedMap,
          deadlines: deadlinesRes.syncedMap,
          events: eventsRes.syncedMap,
          reminders: remindersRes.syncedMap,
          docs: docsRes.syncedMap,
        };

        // Upload any local-only records (new user migration or guest-to-Google upgrade)
        await Promise.all([
          uploadMissingCollectionItems(
            uid,
            allocationRecordsCodec,
            recordsRef.current,
            recRes.syncedMap,
            handleQuotaHit
          ),
          uploadMissingCollectionItems(
            uid,
            budgetSessionsCodec,
            budgetSessionsRef.current,
            budgetRes.syncedMap,
            handleQuotaHit
          ),
          uploadMissingCollectionItems(
            uid,
            debtFundsCodec,
            debtFundsRef.current,
            debtRes.syncedMap,
            handleQuotaHit
          ),
          uploadMissingCollectionItems(
            uid,
            notesCodec,
            hubDataRef.current.notes,
            notesRes.syncedMap,
            handleQuotaHit
          ),
          uploadMissingCollectionItems(
            uid,
            deadlinesCodec,
            hubDataRef.current.deadlines,
            deadlinesRes.syncedMap,
            handleQuotaHit
          ),
          uploadMissingCollectionItems(
            uid,
            eventsCodec,
            hubDataRef.current.events,
            eventsRes.syncedMap,
            handleQuotaHit
          ),
          uploadMissingCollectionItems(
            uid,
            remindersCodec,
            hubDataRef.current.reminders,
            remindersRes.syncedMap,
            handleQuotaHit
          ),
          uploadMissingCollectionItems(
            uid,
            docsCodec,
            hubDataRef.current.docs,
            docsRes.syncedMap,
            handleQuotaHit
          ),
        ]);
        if (cancelled) return;

        const mergedRecords = sortRecords(
          mergeRemoteAndLocal(recRes.items, recordsRef.current)
        );
        const mergedBudgets = attachLocalBudgetImages(
          sortByUpdatedDesc(mergeRemoteAndLocal(budgetRes.items, budgetSessionsRef.current))
        );
        const mergedDebts = sortByUpdatedDesc(
          mergeRemoteAndLocal(debtRes.items, debtFundsRef.current)
        );
        const mergedHub: HubData = {
          ...hubDataRef.current,
          brand: isNewUser ? hubDataRef.current.brand : profile.brand,
          pinHash: isNewUser ? hubDataRef.current.pinHash : profile.pinHash,
          notes: sortByUpdatedDesc(mergeRemoteAndLocal(notesRes.items, hubDataRef.current.notes)),
          deadlines: sortByCreatedDesc(
            mergeRemoteAndLocal(deadlinesRes.items, hubDataRef.current.deadlines)
          ),
          events: sortByCreatedDesc(
            mergeRemoteAndLocal(eventsRes.items, hubDataRef.current.events)
          ),
          reminders: sortByCreatedDesc(
            mergePendingAcks(
              mergeRemoteAndLocal(remindersRes.items, hubDataRef.current.reminders),
              pendingLocalAcksRef.current
            )
          ),
          docs: sortByCreatedDesc(mergeRemoteAndLocal(docsRes.items, hubDataRef.current.docs)),
        };

        setRecords(mergedRecords);
        safeSetLocalStorage(STORAGE_KEYS.HISTORY, JSON.stringify(mergedRecords));

        setBudgetSessions(mergedBudgets);
        persistBudgetTickets(mergedBudgets, true);

        setDebtFunds(mergedDebts);
        persistDebtFunds(mergedDebts);

        setHubData(mergedHub);
        saveHubData(mergedHub);

        // Attach real-time listeners (read-only; never write inside callbacks)
        unsubscribers.push(
          subscribeUserProfile(
            uid,
            (nextProfile, nextSerialized) => {
              if (cancelled || nextSerialized === syncedProfileRef.current) return;
              syncedProfileRef.current = nextSerialized;
              applyRemoteProfile(nextProfile);
            },
            handleSnapshotError
          ),
          subscribeUserCollection(
            uid,
            allocationRecordsCodec,
            (items, nextMap) => {
              if (cancelled || mapsEqual(syncedMapsRef.current.allocationRecords, nextMap)) return;
              syncedMapsRef.current.allocationRecords = nextMap;
              const sorted = sortRecords(items);
              setRecords(sorted);
              safeSetLocalStorage(STORAGE_KEYS.HISTORY, JSON.stringify(sorted));
            },
            handleSnapshotError
          ),
          subscribeUserCollection(
            uid,
            budgetSessionsCodec,
            (items, nextMap) => {
              if (cancelled || mapsEqual(syncedMapsRef.current.budgetSessions, nextMap)) return;
              syncedMapsRef.current.budgetSessions = nextMap;
              const withImages = attachLocalBudgetImages(sortByUpdatedDesc(items));
              setBudgetSessions(withImages);
              persistBudgetTickets(withImages, true);
            },
            handleSnapshotError
          ),
          subscribeUserCollection(
            uid,
            debtFundsCodec,
            (items, nextMap) => {
              if (cancelled || mapsEqual(syncedMapsRef.current.debtFunds, nextMap)) return;
              syncedMapsRef.current.debtFunds = nextMap;
              const sorted = sortByUpdatedDesc(items);
              setDebtFunds(sorted);
              persistDebtFunds(sorted);
            },
            handleSnapshotError
          ),
          subscribeUserCollection(
            uid,
            notesCodec,
            (items, nextMap) => {
              if (cancelled || mapsEqual(syncedMapsRef.current.notes, nextMap)) return;
              syncedMapsRef.current.notes = nextMap;
              const sorted = sortByUpdatedDesc(items);
              setHubData((prev) => {
                const next = { ...prev, notes: sorted };
                saveHubData(next);
                return next;
              });
            },
            handleSnapshotError
          ),
          subscribeUserCollection(
            uid,
            deadlinesCodec,
            (items, nextMap) => {
              if (cancelled || mapsEqual(syncedMapsRef.current.deadlines, nextMap)) return;
              syncedMapsRef.current.deadlines = nextMap;
              const sorted = sortByCreatedDesc(items);
              setHubData((prev) => {
                const next = { ...prev, deadlines: sorted };
                saveHubData(next);
                return next;
              });
            },
            handleSnapshotError
          ),
          subscribeUserCollection(
            uid,
            eventsCodec,
            (items, nextMap) => {
              if (cancelled || mapsEqual(syncedMapsRef.current.events, nextMap)) return;
              syncedMapsRef.current.events = nextMap;
              const sorted = sortByCreatedDesc(items);
              setHubData((prev) => {
                const next = { ...prev, events: sorted };
                saveHubData(next);
                return next;
              });
            },
            handleSnapshotError
          ),
          subscribeUserCollection(
            uid,
            remindersCodec,
            (items, nextMap) => {
              if (cancelled || mapsEqual(syncedMapsRef.current.reminders, nextMap)) return;
              syncedMapsRef.current.reminders = nextMap;
              const sorted = sortByCreatedDesc(
                mergePendingAcks(items, pendingLocalAcksRef.current)
              );
              setHubData((prev) => {
                const next = { ...prev, reminders: sorted };
                saveHubData(next);
                return next;
              });
            },
            handleSnapshotError
          ),
          subscribeUserCollection(
            uid,
            docsCodec,
            (items, nextMap) => {
              if (cancelled || mapsEqual(syncedMapsRef.current.docs, nextMap)) return;
              syncedMapsRef.current.docs = nextMap;
              const sorted = sortByCreatedDesc(items);
              setHubData((prev) => {
                const next = { ...prev, docs: sorted };
                saveHubData(next);
                return next;
              });
            },
            handleSnapshotError
          )
        );

        syncReadyUidRef.current = uid;
      } catch (error) {
        if (!cancelled) {
          if (isQuotaExceededError(error)) {
            handleQuotaHit();
          } else {
            console.error('Cloud sync bootstrap failed:', error);
          }
        }
      } finally {
        if (!cancelled) {
          setIsSyncing(false);
        }
      }
    };

    void bootstrap();

    return () => {
      cancelled = true;
      syncReadyUidRef.current = null;
      clearAllSyncTimers();
      for (const unsub of unsubscribers) {
        try {
          unsub();
        } catch {
          // Ignore cleanup errors
        }
      }
      setIsSyncing(false);
    };
  }, [authUser, clearAllSyncTimers, handleQuotaHit]);

  // Helper to run debounced outgoing diff sync for a subcollection
  const scheduleCollectionSync = useCallback(
    <T extends { id: string }>(codec: CollectionCodec<T>, items: T[]) => {
      const uid = authUserRef.current?.uid;
      if (!uid || syncReadyUidRef.current !== uid || quotaExceeded) return;
      const syncedMap = syncedMapsRef.current[codec.name];
      if (!hasCollectionDiff(codec, items, syncedMap)) return;

      const prevTimer = syncTimersRef.current[codec.name];
      if (prevTimer) window.clearTimeout(prevTimer);

      syncTimersRef.current[codec.name] = window.setTimeout(() => {
        delete syncTimersRef.current[codec.name];
        if (syncReadyUidRef.current !== uid) return;
        const targetMap = syncedMapsRef.current[codec.name] || new Map<string, string>();
        syncedMapsRef.current[codec.name] = targetMap;
        activeWritesRef.current += 1;
        setIsSyncing(true);
        void syncCollectionDiff(uid, codec, items, targetMap, handleQuotaHit).finally(() => {
          activeWritesRef.current = Math.max(0, activeWritesRef.current - 1);
          if (activeWritesRef.current === 0) setIsSyncing(false);
        });
      }, 450);
    },
    [handleQuotaHit, quotaExceeded]
  );

  // Outgoing profile sync
  useEffect(() => {
    const uid = authUser?.uid;
    if (!uid || syncReadyUidRef.current !== uid || quotaExceeded) return;

    const nextProfile: CloudUserProfile = {
      displayName: displayName || authUser.displayName || 'Người dùng',
      email: authUser.email || '',
      photoUrl: authUser.photoURL || '',
      brand: hubData.brand,
      pinHash: hubData.pinHash,
      settings,
    };
    const serialized = JSON.stringify(serializeUserProfile(nextProfile));
    if (serialized === syncedProfileRef.current) return;

    const prevTimer = syncTimersRef.current.profile;
    if (prevTimer) window.clearTimeout(prevTimer);

    syncTimersRef.current.profile = window.setTimeout(() => {
      delete syncTimersRef.current.profile;
      if (syncReadyUidRef.current !== uid) return;
      activeWritesRef.current += 1;
      setIsSyncing(true);
      void updateUserProfileDoc(uid, nextProfile)
        .then((savedSerialized) => {
          syncedProfileRef.current = savedSerialized;
        })
        .catch((error) => {
          if (isQuotaExceededError(error)) {
            handleQuotaHit();
          } else {
            console.error('Profile sync failed:', error);
          }
        })
        .finally(() => {
          activeWritesRef.current = Math.max(0, activeWritesRef.current - 1);
          if (activeWritesRef.current === 0) setIsSyncing(false);
        });
    }, 400);
  }, [authUser, displayName, handleQuotaHit, hubData.brand, hubData.pinHash, quotaExceeded, settings]);

  // Outgoing subcollection sync effects
  useEffect(() => {
    scheduleCollectionSync(allocationRecordsCodec, records);
  }, [records, scheduleCollectionSync]);

  useEffect(() => {
    scheduleCollectionSync(budgetSessionsCodec, budgetSessions);
  }, [budgetSessions, scheduleCollectionSync]);

  useEffect(() => {
    scheduleCollectionSync(debtFundsCodec, debtFunds);
  }, [debtFunds, scheduleCollectionSync]);

  useEffect(() => {
    scheduleCollectionSync(notesCodec, hubData.notes);
  }, [hubData.notes, scheduleCollectionSync]);

  useEffect(() => {
    scheduleCollectionSync(deadlinesCodec, hubData.deadlines);
  }, [hubData.deadlines, scheduleCollectionSync]);

  useEffect(() => {
    scheduleCollectionSync(eventsCodec, hubData.events);
  }, [hubData.events, scheduleCollectionSync]);

  useEffect(() => {
    scheduleCollectionSync(remindersCodec, hubData.reminders);
  }, [hubData.reminders, scheduleCollectionSync]);

  useEffect(() => {
    scheduleCollectionSync(docsCodec, hubData.docs);
  }, [hubData.docs, scheduleCollectionSync]);

  const handleSelectTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    setIsHistoryExpandedView(false);
    if (typeof window !== 'undefined' && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const updateHubData = useCallback((updater: (prev: HubData) => HubData) => {
    setHubData((prev) => {
      const next = updater(prev);
      saveHubData(next);
      return next;
    });
  }, []);

  const applyAckedOccurrences = useCallback(
    (acks: AckedOccurrence[]) => {
      if (!acks || acks.length === 0) return;
      const bestById = new Map<string, string>();
      const now = Date.now();
      for (const ack of acks) {
        if (!ack.reminderId || !ack.occKey) continue;
        const prevOcc = bestById.get(ack.reminderId);
        if (!prevOcc || ack.occKey > prevOcc) {
          bestById.set(ack.reminderId, ack.occKey);
        }
        const existingPending = pendingLocalAcksRef.current.get(ack.reminderId);
        if (!existingPending || ack.occKey >= existingPending.occKey) {
          pendingLocalAcksRef.current.set(ack.reminderId, { occKey: ack.occKey, at: now });
        }
        void closeReminderNotifications(ack.reminderId, ack.occKey);
      }
      if (bestById.size === 0) return;

      const applyToList = (list: ReminderItem[]) => {
        let changed = false;
        const nextReminders = list.map((rem) => {
          const ackOcc = bestById.get(rem.id);
          if (!ackOcc) return rem;
          const curOcc =
            rem.lastNotifiedFor && rem.lastNotifiedFor.startsWith('done:')
              ? rem.lastNotifiedFor.slice(5)
              : '';
          if (curOcc && curOcc >= ackOcc) return rem;
          changed = true;
          return { ...rem, lastNotifiedFor: makeDismissedKey(ackOcc) };
        });
        return { changed, nextReminders };
      };

      const syncSnapshot = applyToList(remindersRef.current);
      updateHubData((prev) => {
        const res = applyToList(prev.reminders);
        return res.changed ? { ...prev, reminders: res.nextReminders } : prev;
      });

      // Immediately push done state to background push server without waiting for debounce
      if (syncSnapshot.changed) {
        void syncRemindersToPushServer(syncSnapshot.nextReminders, { force: true });
      }
    },
    [updateHubData]
  );

  const openRemindersFromNotif = useCallback((reminderId?: string, openId?: string) => {
    if (openId && lastHandledOpenIdRef.current === openId) {
      return;
    }
    if (openId) {
      lastHandledOpenIdRef.current = openId;
    }
    setOpenedFromNotif(true);
    setActiveTab('hub');
    setIsHistoryExpandedView(false);
    setHubNavRequest({
      section: 'reminders',
      reminderId: reminderId && reminderId.trim() ? reminderId.trim() : undefined,
      nonce: Date.now(),
    });
  }, []);

  // Immediately capture cold-start notification tap acks + deep-link query params + SW open cache
  // Runs unconditionally (even while Firebase auth is still resolving) so PUSH_OPEN_REMINDERS is never dropped.
  useEffect(() => {
    const urlAck = consumeAckFromUrlParams();
    if (urlAck) {
      applyAckedOccurrences([urlAck]);
    }
    try {
      const params = new URLSearchParams(window.location.search);
      if (
        params.has('tab') ||
        params.has('section') ||
        params.has('reminderId') ||
        params.has('openId')
      ) {
        const openId = params.get('openId') || undefined;
        if (params.get('tab') === 'hub' && params.get('section') === 'reminders') {
          openRemindersFromNotif(params.get('reminderId') || undefined, openId);
        } else if (params.get('tab') === 'hub') {
          setActiveTab('hub');
        }
        params.delete('tab');
        params.delete('section');
        params.delete('reminderId');
        params.delete('openId');
        const nextSearch = params.toString();
        const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
        window.history.replaceState(null, '', nextUrl);
      }
    } catch {
      // ignore
    }

    const checkPendingOpenCache = () => {
      void consumeOpenRemindersFromSwCache().then((pending) => {
        if (pending) {
          openRemindersFromNotif(pending.reminderId, pending.openId);
        }
      });
    };

    checkPendingOpenCache();
    void syncAckedOccurrencesFromSwCache().then((acks) => {
      if (acks.length > 0) applyAckedOccurrences(acks);
    });

    const onNotifAck = (event: Event) => {
      const detail = (event as CustomEvent<{ reminderId?: unknown; occKey?: unknown }>).detail;
      if (
        detail &&
        typeof detail.reminderId === 'string' &&
        typeof detail.occKey === 'string'
      ) {
        applyAckedOccurrences([{ reminderId: detail.reminderId, occKey: detail.occKey }]);
      }
    };
    const onNotifOpenReminders = (event: Event) => {
      const detail = (
        event as CustomEvent<{ reminderId?: unknown; openId?: unknown }>
      ).detail;
      const reminderId =
        detail && typeof detail.reminderId === 'string' ? detail.reminderId : undefined;
      const openId =
        detail && typeof detail.openId === 'string' ? detail.openId : undefined;
      openRemindersFromNotif(reminderId, openId);
    };
    const onNotifReset = (event: Event) => {
      const detail = (event as CustomEvent<{ reminderId?: unknown }>).detail;
      if (detail && typeof detail.reminderId === 'string') {
        pendingLocalAcksRef.current.delete(detail.reminderId);
      }
    };
    const handleGlobalPushOpen = (data: unknown) => {
      if (!data || typeof data !== 'object') return;
      const msg = data as { type?: unknown; reminderId?: unknown; openId?: unknown };
      if (msg.type === 'PUSH_OPEN_REMINDERS') {
        openRemindersFromNotif(
          typeof msg.reminderId === 'string' ? msg.reminderId : undefined,
          typeof msg.openId === 'string' ? msg.openId : undefined
        );
        // Clear persisted open intent so subsequent focus event doesn't re-trigger
        void consumeOpenRemindersFromSwCache();
      }
    };

    const onGlobalSwMessage = (event: MessageEvent) => handleGlobalPushOpen(event.data);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onGlobalSwMessage);
    }

    let openChannel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        openChannel = new BroadcastChannel('qltc_push_events');
        openChannel.onmessage = (event) => handleGlobalPushOpen(event.data);
      } catch {
        openChannel = null;
      }
    }

    const onWakeForOpen = () => {
      if (document.visibilityState === 'visible') {
        checkPendingOpenCache();
      }
    };

    window.addEventListener('qltc:notif_ack', onNotifAck);
    window.addEventListener('qltc:notif_open_reminders', onNotifOpenReminders);
    window.addEventListener('qltc:notif_reset', onNotifReset);
    window.addEventListener('focus', checkPendingOpenCache);
    window.addEventListener('pageshow', checkPendingOpenCache);
    document.addEventListener('visibilitychange', onWakeForOpen);
    return () => {
      window.removeEventListener('qltc:notif_ack', onNotifAck);
      window.removeEventListener('qltc:notif_open_reminders', onNotifOpenReminders);
      window.removeEventListener('qltc:notif_reset', onNotifReset);
      window.removeEventListener('focus', checkPendingOpenCache);
      window.removeEventListener('pageshow', checkPendingOpenCache);
      document.removeEventListener('visibilitychange', onWakeForOpen);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onGlobalSwMessage);
      }
      if (openChannel) {
        openChannel.close();
      }
    };
  }, [applyAckedOccurrences, openRemindersFromNotif]);

  // Skip splash wait once auth is ready when launched directly from a lock-screen notification
  useEffect(() => {
    if (authReady && openedFromNotif && !splashDone) {
      setSplashDone(true);
    }
  }, [authReady, openedFromNotif, splashDone]);

  // Background Web Push status + SW fired/ack sync + automatic schedule upload
  useEffect(() => {
    if (!authUser && !isGuest) return;

    void syncAckedOccurrencesFromSwCache().then((acks) => {
      if (acks.length > 0) applyAckedOccurrences(acks);
      void refreshPushStatus().then((snap) => {
        if (snap.status === 'active') {
          void syncRemindersToPushServer(remindersRef.current);
        }
      });
    });

    const handlePushMessage = (data: unknown) => {
      if (!data || typeof data !== 'object') return;
      const msg = data as { type?: unknown; tag?: unknown; reminderId?: unknown; occKey?: unknown };
      if (msg.type === 'PUSH_FIRED' && typeof msg.tag === 'string') {
        markReminderSlotFired(msg.tag);
      } else if (
        msg.type === 'PUSH_ACK' &&
        typeof msg.reminderId === 'string' &&
        typeof msg.occKey === 'string'
      ) {
        applyAckedOccurrences([{ reminderId: msg.reminderId, occKey: msg.occKey }]);
      }
    };

    const onSwMessage = (event: MessageEvent) => handlePushMessage(event.data);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel('qltc_push_events');
        channel.onmessage = (event) => handlePushMessage(event.data);
      } catch {
        channel = null;
      }
    }

    const onOnline = () => {
      void syncAckedOccurrencesFromSwCache().then((acks) => {
        if (acks.length > 0) applyAckedOccurrences(acks);
        void refreshPushStatus().then((snap) => {
          if (snap.status === 'active') {
            void syncRemindersToPushServer(remindersRef.current);
          }
        });
      });
    };
    window.addEventListener('online', onOnline);

    return () => {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
      if (channel) {
        channel.close();
      }
      window.removeEventListener('online', onOnline);
    };
  }, [applyAckedOccurrences, authUser, isGuest]);

  useEffect(() => {
    if (!authUser && !isGuest) return;
    const timer = window.setTimeout(() => {
      if (isBackgroundPushActive()) {
        void syncRemindersToPushServer(hubData.reminders);
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [authUser, hubData.reminders, isGuest]);

  // Global reminder scheduler: fires each pre/due/repeat slot once and re-arms exact timer
  useEffect(() => {
    if (!authUser && !isGuest) return;

    let exactTimer: number | null = null;
    let disposed = false;
    let checking = false;

    const getFallbackGraceMs = () =>
      isBackgroundPushActive() && navigator.onLine !== false ? 95_000 : 0;

    const runCheck = async () => {
      if (disposed || checking) return;
      checking = true;
      try {
        const [, acks] = await Promise.all([
          syncFiredTagsFromSwCache(),
          syncAckedOccurrencesFromSwCache(),
        ]);
        if (disposed) return;
        if (acks.length > 0) {
          applyAckedOccurrences(acks);
          return;
        }
        const current = remindersRef.current;
        if (!current || current.length === 0) return;

        const dueList = collectDueReminderNotifications(
          current,
          Date.now(),
          getFallbackGraceMs()
        );
        for (const item of dueList) {
          void sendLockScreenNotification(item.title, item.body, item.tag, {
            reminderId: item.reminderId,
            occKey: item.occKey,
            repeat: item.repeat,
          });
        }
      } finally {
        checking = false;
      }
    };

    const scheduleNext = () => {
      if (exactTimer !== null) {
        window.clearTimeout(exactTimer);
        exactTimer = null;
      }
      if (disposed) return;

      const current = remindersRef.current;
      if (!current || current.length === 0) return;

      const now = Date.now();
      const graceMs = getFallbackGraceMs();
      let nearestDelay = Infinity;
      for (const rem of current) {
        if (rem.deletedAt || !rem.enabled) continue;
        const info = getNextPushInfo(rem, now);
        if (info && info.targetMs + graceMs > now) {
          const delay = info.targetMs + graceMs - now;
          if (delay < nearestDelay) {
            nearestDelay = delay;
          }
        }
      }

      if (nearestDelay < 24 * 60 * 60_000) {
        exactTimer = window.setTimeout(() => {
          void runCheck().then(scheduleNext);
        }, Math.max(250, nearestDelay + 250));
      }
    };

    const checkAndRearm = () => {
      void runCheck().then(scheduleNext);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkAndRearm();
      }
    };

    const unsubscribePush = subscribePushStatus(() => {
      scheduleNext();
    });

    checkAndRearm();
    const intervalId = window.setInterval(checkAndRearm, 15_000);

    window.addEventListener('focus', checkAndRearm);
    window.addEventListener('pageshow', checkAndRearm);
    window.addEventListener('online', checkAndRearm);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      disposed = true;
      unsubscribePush();
      if (exactTimer !== null) window.clearTimeout(exactTimer);
      window.clearInterval(intervalId);
      window.removeEventListener('focus', checkAndRearm);
      window.removeEventListener('pageshow', checkAndRearm);
      window.removeEventListener('online', checkAndRearm);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [applyAckedOccurrences, authUser, hubData.reminders, isGuest]);

  const handleUpdateSettings = (newSettings: AppSettings) => {
    setSettings(newSettings);
    safeSetLocalStorage(STORAGE_KEYS.SETTINGS, JSON.stringify(newSettings));
  };

  const handleSaveRecord = (newRecord: AllocationRecord) => {
    setRecords((prev) => {
      const updated = [newRecord, ...prev.filter((r) => r.id !== newRecord.id)];
      safeSetLocalStorage(STORAGE_KEYS.HISTORY, JSON.stringify(updated));
      return updated;
    });
  };

  const handleUpdateRecord = (updatedRecord: AllocationRecord) => {
    setRecords((prev) => {
      const updated = prev.map((r) => (r.id === updatedRecord.id ? updatedRecord : r));
      safeSetLocalStorage(STORAGE_KEYS.HISTORY, JSON.stringify(updated));
      return updated;
    });
  };

  const handleDeleteRecord = (id: string) => {
    setRecords((prev) => {
      const updated = prev.filter((r) => r.id !== id);
      safeSetLocalStorage(STORAGE_KEYS.HISTORY, JSON.stringify(updated));
      return updated;
    });
  };

  const handleClearAllRecords = () => {
    setRecords([]);
    safeSetLocalStorage(STORAGE_KEYS.HISTORY, '');
  };

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    setAuthErrorKind(null);
    try {
      await signInWithGoogle();
    } catch (error) {
      const mapped = mapAuthErrorToVietnamese(error);
      if (mapped) {
        setAuthError(mapped.message);
        setAuthErrorKind(mapped.kind);
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleRecheckDomain = async () => {
    setIsRecheckingDomain(true);
    try {
      await refreshAuthorizedDomains(true);
      if (isCurrentDomainAuthorizedSync()) {
        setAuthError(null);
        setAuthErrorKind(null);
      } else {
        setAuthError('Tên miền vẫn chưa được tìm thấy trong danh sách cấp phép. Vui lòng đợi vài giây rồi thử lại.');
        setAuthErrorKind('unauthorized-domain');
      }
    } finally {
      setIsRecheckingDomain(false);
    }
  };

  const handleEnterGuest = () => {
    safeSetLocalStorage(STORAGE_KEYS.GUEST_MODE, '1');
    setIsGuest(true);
    setAuthError(null);
    setAuthErrorKind(null);
  };

  const handleChangeLoginBg = (nextUrl: string): boolean => {
    const ok = safeSetLocalStorage(STORAGE_KEYS.LOGIN_BG, nextUrl);
    if (ok) {
      setLoginBgUrl(nextUrl);
    }
    return ok;
  };

  const handleUpdateProfile = (nextName: string, nextAvatarUrl?: string): boolean => {
    if (nextAvatarUrl !== undefined) {
      const ok = safeSetLocalStorage(STORAGE_KEYS.USER_AVATAR, nextAvatarUrl);
      if (!ok) return false;
      setCustomAvatarUrl(nextAvatarUrl);
    }
    safeSetLocalStorage(STORAGE_KEYS.USER_DISPLAY_NAME, nextName);
    setDisplayName(nextName);
    return true;
  };

  const handleSignOut = async () => {
    if (authUser) {
      syncReadyUidRef.current = null;
      clearAllSyncTimers();
      try {
        await signOutUser();
      } catch (error) {
        console.error('Sign out error:', error);
      }
      // Clear cached user records so another account won't see previous user's data.
      // Keep LOGIN_BG and BUDGET_IMAGES (keyed by unique ticketId).
      safeSetLocalStorage(STORAGE_KEYS.SETTINGS, '');
      safeSetLocalStorage(STORAGE_KEYS.HISTORY, '');
      safeSetLocalStorage(STORAGE_KEYS.BUDGET_SESSIONS, '');
      safeSetLocalStorage(STORAGE_KEYS.DEBT_FUNDS, '');
      safeSetLocalStorage(HUB_STORAGE_KEY, '');
      safeSetLocalStorage(STORAGE_KEYS.USER_DISPLAY_NAME, '');
      safeSetLocalStorage(STORAGE_KEYS.USER_AVATAR, '');
      safeSetLocalStorage(STORAGE_KEYS.GUEST_MODE, '');

      syncedProfileRef.current = null;
      syncedMapsRef.current = {};
      setSettings(DEFAULT_SETTINGS);
      setRecords([]);
      setBudgetSessions([]);
      setDebtFunds([]);
      setHubData(DEFAULT_HUB_DATA);
      setDisplayName('');
      setCustomAvatarUrl('');
      setQuotaExceeded(false);
      setQuotaBannerDismissed(false);
      setIsGuest(false);
      setActiveTab('allocate');
      setIsHistoryExpandedView(false);
    } else {
      // Guest mode: preserve all local data so user can sign in to migrate it
      safeSetLocalStorage(STORAGE_KEYS.GUEST_MODE, '');
      setIsGuest(false);
      setActiveTab('allocate');
      setIsHistoryExpandedView(false);
    }
  };

  const effectiveDisplayName = displayName || authUser?.displayName || 'Người dùng';

  return (
    <>
      {authReady && (
        !authUser && !isGuest ? (
          <LoginScreen
            loginBgUrl={loginBgUrl}
            onChangeLoginBg={handleChangeLoginBg}
            onGoogleSignIn={handleGoogleSignIn}
            onEnterGuest={handleEnterGuest}
            isSigningIn={isSigningIn}
            errorMessage={authError}
            errorKind={authErrorKind}
            isRecheckingDomain={isRecheckingDomain}
            onRecheckDomain={handleRecheckDomain}
            theme={appTheme}
          />
        ) : (
          <div className="min-h-screen bg-[var(--canvas-bg)] text-slate-800 flex flex-col antialiased">
            <TetCornerMotifs theme={appTheme} />
            <TetBlossomPetals enabled={tetPetalsEnabled} theme={appTheme} />
            {/* Top Navigation Header */}
      <Header
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        brand={hubData.brand}
        theme={appTheme}
      />

      {/* Main Content Area with bottom clearance for floating iPhone flybutton dock */}
      <main className="relative z-10 flex-1 px-3 sm:px-6 pt-3.5 sm:py-5 pb-24 max-w-6xl w-full mx-auto">
        {quotaExceeded && !quotaBannerDismissed && (
          <div className="mb-3.5 px-3.5 py-2.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="flex-1 leading-relaxed">
              Đồng bộ đám mây tạm chạm giới hạn miễn phí hôm nay (tự đặt lại vào ngày mai theo giờ
              Thái Bình Dương). Dữ liệu vẫn được lưu trên thiết bị này.{' '}
              <a
                href={FIREBASE_CONSOLE_UPGRADE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold underline text-brand-deep"
              >
                Nâng cấp gói
              </a>
            </div>
            <button
              type="button"
              onClick={() => setQuotaBannerDismissed(true)}
              aria-label="Đóng thông báo"
              className="text-amber-700 hover:text-amber-900 cursor-pointer p-0.5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <AnimatePresence mode="wait">
          {activeTab === 'allocate' && !isHistoryExpandedView && (
            <motion.div
              key="allocate"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
              className="space-y-4 sm:space-y-5"
            >
              {isTetTheme(appTheme) && !tetBannerDismissed && (
                <TetBanner
                  theme={appTheme}
                  onDismiss={() => handleChangeTetBannerDismissed(true)}
                />
              )}
              <AllocateTab
                settings={settings}
                onUpdateSettings={handleUpdateSettings}
                onSaveRecord={handleSaveRecord}
                onNavigateToHistory={() =>
                  document
                    .getElementById('allocation-history')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
              />

              <div id="allocation-history" className="scroll-mt-16">
                <HistoryTab
                  mode="preview"
                  records={records}
                  onUpdateRecord={handleUpdateRecord}
                  onDeleteRecord={handleDeleteRecord}
                  onClearAll={handleClearAllRecords}
                  onOpenAll={() => {
                    setIsHistoryExpandedView(true);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  onNavigateToAllocate={() => {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                    document.getElementById('income-input')?.focus();
                  }}
                />
              </div>
            </motion.div>
          )}

          {activeTab === 'allocate' && isHistoryExpandedView && (
            <motion.div
              key="allocate-history-full"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 12 }}
              transition={{ duration: 0.16 }}
              className="space-y-4"
            >
              {isTetTheme(appTheme) && !tetBannerDismissed && (
                <TetSectionBanner
                  variant="history"
                  theme={appTheme}
                  onDismiss={() => handleChangeTetBannerDismissed(true)}
                />
              )}
              <HistoryTab
                mode="full"
                records={records}
                onUpdateRecord={handleUpdateRecord}
                onDeleteRecord={handleDeleteRecord}
                onClearAll={handleClearAllRecords}
                onBack={() => {
                  setIsHistoryExpandedView(false);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onNavigateToAllocate={() => {
                  setIsHistoryExpandedView(false);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            </motion.div>
          )}

          {activeTab === 'budget' && (
            <motion.div
              key="budget"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
              className="space-y-4"
            >
              {isTetTheme(appTheme) && !tetBannerDismissed && (
                <TetSectionBanner
                  variant="budget"
                  theme={appTheme}
                  onDismiss={() => handleChangeTetBannerDismissed(true)}
                />
              )}
              <div
                className="bg-white rounded-xl border border-slate-200 p-1.5 shadow-2xs grid grid-cols-2 gap-1.5"
                role="tablist"
                aria-label="Chọn Ngân sách hoặc Quỹ Nợ"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={budgetSection === 'budget'}
                  onClick={() => setBudgetSection('budget')}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                    budgetSection === 'budget'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <WalletCards className="w-4 h-4 shrink-0" />
                  <span className="truncate">Ngân sách</span>
                  <span
                    className={`font-mono-num text-[11px] px-1.5 py-0.5 rounded-full leading-none ${
                      budgetSection === 'budget'
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {budgetSessions.length}
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={budgetSection === 'debt'}
                  onClick={() => setBudgetSection('debt')}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                    budgetSection === 'debt'
                      ? 'bg-rose-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <HandCoins className="w-4 h-4 shrink-0" />
                  <span className="truncate">Quỹ Nợ</span>
                  <span
                    className={`font-mono-num text-[11px] px-1.5 py-0.5 rounded-full leading-none ${
                      budgetSection === 'debt'
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {debtFunds.length}
                  </span>
                </button>
              </div>
              {budgetSection === 'budget' ? (
                <BudgetTab
                  externalTickets={budgetSessions}
                  onTicketsChange={setBudgetSessions}
                />
              ) : (
                <DebtFundTab
                  externalFunds={debtFunds}
                  onFundsChange={setDebtFunds}
                />
              )}
            </motion.div>
          )}

          {activeTab === 'hub' && (
            <motion.div
              key="hub"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
              className="space-y-4"
            >
              {isTetTheme(appTheme) && !tetBannerDismissed && (
                <TetSectionBanner
                  variant="hub"
                  theme={appTheme}
                  onDismiss={() => handleChangeTetBannerDismissed(true)}
                />
              )}
              <PersonalHubTab
                hubData={hubData}
                onUpdateHubData={updateHubData}
                navigationRequest={hubNavRequest}
                onOpenMonthlyPresetSettings={() => {
                  setActiveTab('settings');
                  setSettingsNavRequest({ view: 'monthlyPresets', nonce: Date.now() });
                }}
              />
            </motion.div>
          )}

          {activeTab === 'settings' && (
            <motion.div
              key="settings"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
              className="space-y-4"
            >
              {isTetTheme(appTheme) && !tetBannerDismissed && (
                <TetSectionBanner
                  variant="settings"
                  theme={appTheme}
                  onDismiss={() => handleChangeTetBannerDismissed(true)}
                />
              )}
              <SettingsTab
                settings={settings}
                onSaveSettings={handleUpdateSettings}
                hubData={hubData}
                onUpdateHubData={updateHubData}
                isSignedIn={Boolean(authUser)}
                isSyncing={isSyncing}
                isSigningIn={isSigningIn}
                authError={authError}
                authErrorKind={authErrorKind}
                isRecheckingDomain={isRecheckingDomain}
                onRecheckDomain={handleRecheckDomain}
                userEmail={authUser?.email || ''}
                userPhotoUrl={authUser?.photoURL || ''}
                customAvatarUrl={customAvatarUrl}
                displayName={effectiveDisplayName}
                loginBgUrl={loginBgUrl}
                onUpdateProfile={handleUpdateProfile}
                onChangeLoginBg={handleChangeLoginBg}
                onGoogleSignIn={handleGoogleSignIn}
                onSignOut={handleSignOut}
                navigationRequest={settingsNavRequest}
                appTheme={appTheme}
                onChangeAppTheme={handleChangeAppTheme}
                tetPetalsEnabled={tetPetalsEnabled}
                onChangeTetPetalsEnabled={handleChangeTetPetalsEnabled}
                tetBannerDismissed={tetBannerDismissed}
                onChangeTetBannerDismissed={handleChangeTetBannerDismissed}
              />
            </motion.div>
          )}
        </AnimatePresence>
        <TetFooterBlessing theme={appTheme} />
      </main>

      {/* Quick floating calculator button (Chia quỹ & Ngân sách only) */}
      <FloatingCalculator
        visible={(activeTab === 'allocate' && !isHistoryExpandedView) || activeTab === 'budget'}
      />

      {/* iPhone-style Floating Flybutton Dock */}
      <BottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        theme={appTheme}
      />
          </div>
        )
      )}
      {!splashDone && (
        <PreLoginSplash
          isReady={authReady}
          onComplete={() => setSplashDone(true)}
          theme={appTheme}
        />
      )}
    </>
  );
}
