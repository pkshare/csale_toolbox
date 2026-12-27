import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

function createFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    // Fallback when IndexedDB is unavailable (e.g., Safari Private Mode or HMR re-init)
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);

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
    providerInfo?: { providerId?: string | null; email?: string | null }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const u = auth.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid,
      email: u?.email,
      emailVerified: u?.emailVerified,
      isAnonymous: u?.isAnonymous,
      tenantId: u?.tenantId,
      providerInfo:
        u?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/**
 * Maps any technical, network, or database error into calm, plain-English UI copy.
 * Never exposes raw JSON, stack traces, or backend/database names to the user.
 */
export function getFriendlyErrorMessage(err: unknown): string {
  const fallback = "Couldn't save your changes right now. Check your connection and tap Retry.";
  if (!err) return fallback;

  let rawMessage = '';
  if (typeof err === 'string') {
    rawMessage = err;
  } else if (err instanceof Error) {
    rawMessage = err.message || '';
  } else if (typeof err === 'object' && 'message' in err) {
    rawMessage = String((err as { message?: unknown }).message || '');
  }

  let extracted = rawMessage.trim();
  let wasStructuredJson = false;

  if (extracted.startsWith('{') && extracted.endsWith('}')) {
    try {
      const parsed = JSON.parse(extracted) as { error?: unknown };
      if (parsed && typeof parsed.error === 'string') {
        extracted = parsed.error;
        wasStructuredJson = true;
      }
    } catch {
      // Treat unparseable JSON-like blobs as opaque technical errors
      wasStructuredJson = true;
    }
  }

  const lower = extracted.toLowerCase();

  if (
    lower.includes('offline') ||
    lower.includes('unavailable') ||
    lower.includes('network') ||
    lower.includes('failed to fetch') ||
    lower.includes('deadline-exceeded') ||
    lower.includes('load failed')
  ) {
    return "You look offline or your connection hiccupped. Your edits are still on screen—tap Retry when you're back online.";
  }

  if (
    lower.includes('exceeds the maximum allowed size') ||
    lower.includes('document size') ||
    lower.includes('too large') ||
    lower.includes('resource-exhausted') ||
    lower.includes('quota')
  ) {
    return 'This item has a little too much data to sync (usually from large photos). Try replacing a photo or trimming long notes, then tap Retry.';
  }

  if (
    lower.includes('permission-denied') ||
    lower.includes('missing or insufficient permissions') ||
    lower.includes('unauthenticated')
  ) {
    return 'We could not save that change—your sign-in session may have expired or a field needs a quick check. Try signing in again or tapping Retry.';
  }

  if (lower.includes('not-found') || lower.includes('no document to update')) {
    return 'This item was removed on another device. Tap Re-save Item to keep a copy in your closet.';
  }

  // If the message is already clean plain English (e.g., HEIC or photo-budget guidance), preserve it
  const looksTechnical =
    wasStructuredJson ||
    !extracted ||
    extracted.startsWith('{') ||
    extracted.startsWith('[') ||
    /firebase|firestore|cloud\s*run|grpc|http\s+\d{3}|syntaxerror|typeerror|referenceerror|auth\/|json/i.test(
      extracted
    );

  if (!looksTechnical && extracted.length <= 240) {
    return extracted;
  }

  return fallback;
}

export function getStandaloneSignInUrl(): string {
  const url = new URL(window.location.href);
  if (url.hostname === '127.0.0.1') {
    url.hostname = 'localhost';
  }
  return url.toString();
}

export function isEmbeddedPreview(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export interface SignInResult {
  user: User | null;
  needsExternalBrowser?: boolean;
  errorMessage?: string;
}

export async function signInWithGoogle(): Promise<SignInResult> {
  const standaloneUrl = new URL(window.location.href);
  if (standaloneUrl.hostname === '127.0.0.1') {
    standaloneUrl.hostname = 'localhost';
    window.location.replace(standaloneUrl.toString());
    return { user: null };
  }

  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(auth, provider);
    return { user: cred.user };
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      code === 'auth/unauthorized-domain'
    ) {
      return {
        user: null,
        needsExternalBrowser: true,
        errorMessage:
          code === 'auth/unauthorized-domain'
            ? 'Sign-in is still getting ready—wait a moment and reload, or open this page in a full browser tab.'
            : 'The sign-in popup was blocked or closed. Open this page in a full browser tab to sign in cleanly.',
      };
    }
    if (code === 'auth/network-request-failed') {
      return {
        user: null,
        errorMessage: 'Could not reach Google Sign-In. Check your internet connection and try again.',
      };
    }
    return {
      user: null,
      errorMessage: "Sign-in couldn't be completed right now. Please try again in a moment.",
    };
  }
}

export async function signOutUser(): Promise<void> {
  await firebaseSignOut(auth);
}
