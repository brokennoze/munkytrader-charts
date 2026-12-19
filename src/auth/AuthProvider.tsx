import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  GoogleAuthProvider,
  deleteUser,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import type { User } from 'firebase/auth';
import { FirestoreRepository } from '../storage/firestoreRepo.ts';
import { LocalStorageRepository } from '../storage/localRepo.ts';
import type { ExportBundle } from '../storage/schemas.ts';
import {
  getActiveRepository,
  hydrateAllStores,
  mergeGuestDataIntoRemote,
  switchRepository,
} from '../store/index.ts';
import type { MergeSummary } from '../store/index.ts';
import { AuthContext } from './authContext.ts';
import type { AuthContextValue, AuthUser, UserRole } from './authContext.ts';
import { getFirebaseAuth, getFirebaseDb, isFirebaseConfigured } from './firebase.ts';

interface AuthProviderProps {
  children: ReactNode;
}

function formatAuthError(err: unknown): string {
  if (err instanceof Error) {
    const code = (err as { code?: unknown }).code;
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'Invalid email or password.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'Sign-in window was closed.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Too many attempts. Please try again later.';
    }
    if (code === 'auth/requires-recent-login') {
      return 'Please sign in again before deleting your account.';
    }
    return err.message;
  }
  return 'Authentication error occurred.';
}

async function mapFirebaseUser(fbUser: User): Promise<AuthUser> {
  const tokenResult = await fbUser.getIdTokenResult();
  const approved = tokenResult.claims['approved'] === true;
  const rawRole = tokenResult.claims['role'];
  const role: UserRole = rawRole === 'owner' ? 'owner' : 'member';
  const providerIds = fbUser.providerData
    .map((p) => p.providerId)
    .filter((id): id is string => Boolean(id));

  return {
    uid: fbUser.uid,
    email: fbUser.email,
    displayName: fbUser.displayName,
    photoURL: fbUser.photoURL,
    providerIds,
    approved,
    role,
  };
}

async function hasGuestData(localRepo: LocalStorageRepository): Promise<boolean> {
  const [symbols, scripts, alerts] = await Promise.all([
    localRepo.listDrawingSymbols(),
    localRepo.getScripts(),
    localRepo.getAlerts(),
  ]);
  return symbols.length > 0 || scripts.length > 0 || alerts.length > 0;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingGuestMerge, setPendingGuestMerge] = useState<boolean>(false);

  const localRepoRef = useRef<LocalStorageRepository | null>(null);
  const remoteRepoRef = useRef<FirestoreRepository | null>(null);

  const getLocalRepo = useCallback((): LocalStorageRepository => {
    if (!localRepoRef.current) {
      localRepoRef.current = new LocalStorageRepository();
    }
    return localRepoRef.current;
  }, []);

  useEffect(() => {
    const auth = getFirebaseAuth();
    const db = getFirebaseDb();
    if (!auth || !db) {
      void hydrateAllStores();
      return;
    }

    let cancelled = false;
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      void (async () => {
        if (cancelled) return;
        if (!fbUser) {
          remoteRepoRef.current?.dispose();
          remoteRepoRef.current = null;
          setUser(null);
          setPendingGuestMerge(false);
          await switchRepository(getLocalRepo());
          if (!cancelled) setLoading(false);
          return;
        }

        try {
          const mapped = await mapFirebaseUser(fbUser);
          if (cancelled) return;
          setUser(mapped);

          if (mapped.approved) {
            remoteRepoRef.current?.dispose();
            const firestoreRepo = new FirestoreRepository(db, mapped.uid);
            remoteRepoRef.current = firestoreRepo;
            await switchRepository(firestoreRepo);
            const guestHasData = await hasGuestData(getLocalRepo());
            if (!cancelled) setPendingGuestMerge(guestHasData);
          } else {
            await switchRepository(getLocalRepo());
          }
        } catch (err) {
          if (!cancelled) setError(formatAuthError(err));
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
    });

    return () => {
      cancelled = true;
      unsubscribe();
      remoteRepoRef.current?.dispose();
    };
  }, [getLocalRepo]);

  const signInWithGoogle = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setError('Firebase is not configured.');
      return;
    }
    setError(null);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (err) {
      const message = formatAuthError(err);
      setError(message);
      throw err;
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setError('Firebase is not configured.');
      return;
    }
    setError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      const message = formatAuthError(err);
      setError(message);
      throw err;
    }
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setError('Firebase is not configured.');
      return;
    }
    setError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      const message = formatAuthError(err);
      setError(message);
      throw err;
    }
  }, []);

  const signOut = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth) return;
    setError(null);
    await remoteRepoRef.current?.flush();
    await firebaseSignOut(auth);
  }, []);

  const mergeGuestData = useCallback(async (): Promise<MergeSummary | null> => {
    const remoteRepo = remoteRepoRef.current;
    if (!remoteRepo) return null;
    const summary = await mergeGuestDataIntoRemote(getLocalRepo(), remoteRepo);
    await remoteRepo.flush();
    await hydrateAllStores();
    setPendingGuestMerge(false);
    return summary;
  }, [getLocalRepo]);

  const dismissGuestMerge = useCallback(() => {
    setPendingGuestMerge(false);
  }, []);

  const exportAccountData = useCallback(async (): Promise<ExportBundle> => {
    return getActiveRepository().exportAll();
  }, []);

  const deleteAccountAndData = useCallback(async () => {
    const auth = getFirebaseAuth();
    const currentUser = auth?.currentUser;
    if (!auth || !currentUser) return;
    setError(null);
    try {
      await remoteRepoRef.current?.deleteAll();
      await deleteUser(currentUser);
      await switchRepository(getLocalRepo());
      setUser(null);
    } catch (err) {
      const message = formatAuthError(err);
      setError(message);
      throw err;
    }
  }, [getLocalRepo]);

  const clearError = useCallback(() => setError(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      mode: user ? 'signed-in' : 'guest',
      loading,
      isConfigured: isFirebaseConfigured,
      user,
      error,
      pendingGuestMerge,
      signInWithGoogle,
      signInWithEmail,
      sendPasswordReset,
      signOut,
      mergeGuestData,
      dismissGuestMerge,
      exportAccountData,
      deleteAccountAndData,
      clearError,
    }),
    [
      user,
      loading,
      error,
      pendingGuestMerge,
      signInWithGoogle,
      signInWithEmail,
      sendPasswordReset,
      signOut,
      mergeGuestData,
      dismissGuestMerge,
      exportAccountData,
      deleteAccountAndData,
      clearError,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
