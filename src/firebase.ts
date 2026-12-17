import { initializeApp } from 'firebase/app';
import {
  browserPopupRedirectResolver,
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  UserCredential,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const FIREBASE_AUTH_SETTINGS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`;

const KNOWN_HOSTING_DOMAINS = new Set<string>([
  `${firebaseConfig.projectId}.firebaseapp.com`,
  `${firebaseConfig.projectId}.web.app`,
  firebaseConfig.authDomain,
]);

let cachedAuthorizedDomains: string[] | null = null;
let inflightDomainsPromise: Promise<string[] | null> | null = null;

function hostMatchesAuthorizedList(hostname: string, domains: string[]): boolean {
  const host = hostname.toLowerCase();
  if (!host) return false;
  return domains.some((raw) => {
    const domain = raw.trim().toLowerCase();
    if (!domain) return false;
    return host === domain || host.endsWith(`.${domain}`);
  });
}

export function isIOSStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIOS =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const navStandalone = Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  const mediaStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  return isIOS && (navStandalone || mediaStandalone);
}

export async function refreshAuthorizedDomains(force = false): Promise<string[] | null> {
  if (typeof window === 'undefined' || !window.location.protocol.startsWith('http')) {
    return null;
  }
  if (!force && cachedAuthorizedDomains) {
    return cachedAuthorizedDomains;
  }
  if (!force && inflightDomainsPromise) {
    return inflightDomainsPromise;
  }
  const url = `https://identitytoolkit.googleapis.com/v1/projects?key=${encodeURIComponent(
    firebaseConfig.apiKey
  )}`;
  inflightDomainsPromise = fetch(url)
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as { authorizedDomains?: unknown };
      if (Array.isArray(data.authorizedDomains)) {
        const list = data.authorizedDomains.filter((d): d is string => typeof d === 'string');
        cachedAuthorizedDomains = list;
        return list;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      inflightDomainsPromise = null;
    });
  return inflightDomainsPromise;
}

export function isCurrentDomainAuthorizedSync(): boolean | null {
  if (typeof window === 'undefined') return true;
  if (!window.location.protocol.startsWith('http')) return false;
  const host = window.location.hostname.toLowerCase();
  if (KNOWN_HOSTING_DOMAINS.has(host)) return true;
  if (!cachedAuthorizedDomains) return null;
  return hostMatchesAuthorizedList(host, cachedAuthorizedDomains);
}

// Warm the authorized domains cache early so click-time checks stay synchronous for Safari
if (typeof window !== 'undefined' && window.location.protocol.startsWith('http')) {
  void refreshAuthorizedDomains();
}

function createCodedError(code: string, message: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = code;
  return err;
}

export async function signInWithGoogle(): Promise<UserCredential> {
  if (typeof window !== 'undefined') {
    const syncAllowed = isCurrentDomainAuthorizedSync();
    if (syncAllowed === false) {
      throw createCodedError(
        'auth/unauthorized-domain',
        `Domain ${window.location.hostname} is not authorized.`
      );
    }
    if (syncAllowed === null && window.location.protocol.startsWith('http')) {
      const domains = await refreshAuthorizedDomains();
      if (domains && !hostMatchesAuthorizedList(window.location.hostname, domains)) {
        throw createCodedError(
          'auth/unauthorized-domain',
          `Domain ${window.location.hostname} is not authorized.`
        );
      }
    }
  }

  const popupPromise = signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);

  // On iOS standalone PWA (Home Screen), Firebase opens SFSafariViewController with no
  // window reference and cannot detect when the user closes it. Guard against hanging.
  if (!isIOSStandalone()) {
    return popupPromise;
  }

  return new Promise<UserCredential>((resolve, reject) => {
    let settled = false;
    let returnTimer: number | null = null;
    let sawHidden = false;

    const cleanup = () => {
      if (returnTimer !== null) {
        window.clearTimeout(returnTimer);
        returnTimer = null;
      }
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
    };

    const scheduleCheck = () => {
      if (settled || returnTimer !== null) return;
      returnTimer = window.setTimeout(() => {
        if (settled) return;
        if (auth.currentUser) return;
        settled = true;
        cleanup();
        reject(
          createCodedError(
            'auth/ios-standalone-popup',
            'iOS standalone PWA cannot complete Google sign-in popup.'
          )
        );
      }, 1600);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        sawHidden = true;
      } else if (document.visibilityState === 'visible' && sawHidden) {
        scheduleCheck();
      }
    };

    const onFocus = () => {
      if (sawHidden) {
        scheduleCheck();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);

    popupPromise.then(
      (cred) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(cred);
      },
      (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      }
    );
  });
}

export async function signOutUser(): Promise<void> {
  return signOut(auth);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function isQuotaExceededError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  const code = (error as { code?: string } | null)?.code || '';
  return (
    code === 'resource-exhausted' ||
    msg.toLowerCase().includes('quota exceeded') ||
    msg.toLowerCase().includes('resource_exhausted')
  );
}

export function isPermissionDeniedError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  const code = (error as { code?: string } | null)?.code || '';
  return (
    code === 'permission-denied' ||
    msg.toLowerCase().includes('missing or insufficient permissions') ||
    msg.toLowerCase().includes('permission_denied')
  );
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (typeof window === 'undefined' || !window.location.protocol.startsWith('http')) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export const FIREBASE_CONSOLE_UPGRADE_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`;
