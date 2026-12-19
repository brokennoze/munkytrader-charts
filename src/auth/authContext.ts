import { createContext } from 'react';
import type { ExportBundle } from '../storage/schemas.ts';
import type { MergeSummary } from '../store/repositoryContext.ts';

export type AuthMode = 'guest' | 'signed-in';
export type UserRole = 'owner' | 'member';

export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  providerIds: string[];
  approved: boolean;
  role: UserRole;
}

export interface AuthContextValue {
  mode: AuthMode;
  loading: boolean;
  isConfigured: boolean;
  user: AuthUser | null;
  error: string | null;
  pendingGuestMerge: boolean;

  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  mergeGuestData: () => Promise<MergeSummary | null>;
  dismissGuestMerge: () => void;
  exportAccountData: () => Promise<ExportBundle>;
  deleteAccountAndData: () => Promise<void>;
  clearError: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
