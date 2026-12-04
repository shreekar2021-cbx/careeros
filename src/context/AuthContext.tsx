import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { authClient } from '../lib/authClient';
import {
  buildGuestMigrationPatch,
  clearAccountStores,
  fetchAuthenticatedAccountState,
  fetchRuntimeCapabilities,
  hydrateAccountStores,
  syncRegisteredAccountPatchWithState,
  type PersistedAccountStatePayload,
} from '../services/accountSync';
import {
  getActiveRegisteredUser,
  setActiveRegisteredUser,
  type AuthenticatedAccountUser,
} from '../storage/accountScope';
import {
  activatePersonalSession,
  loadActiveDashboardSession,
  notifyProfileSessionChange,
} from '../storage/profileStorage';

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  hasSavedProfile?: boolean;
}

interface AuthContextValue {
  user: AuthenticatedAccountUser | null;
  authChecked: boolean;
  authConfigured: boolean;
  databaseConfigured: boolean;
  signInWithEmail: (
    email: string,
    password: string,
  ) => Promise<AuthActionResult>;
  signUpWithEmail: (options: {
    name: string;
    email: string;
    password: string;
    carryForwardGuest?: boolean;
  }) => Promise<AuthActionResult>;
  signOutAccount: () => Promise<void>;
  refreshAccountSession: () => Promise<void>;
}

interface GuestMigrationOutcome {
  account: { user: AuthenticatedAccountUser; state: PersistedAccountStatePayload } | null;
  conflict: boolean;
}

async function syncGuestProfileAfterSignUp(
  loaded: { user: AuthenticatedAccountUser; state: PersistedAccountStatePayload },
  revision: number,
  isCurrentRevision: (rev: number) => boolean,
): Promise<GuestMigrationOutcome | null> {
  const migration = buildGuestMigrationPatch();
  if (!migration) return { account: loaded, conflict: false };

  const pushed = await syncRegisteredAccountPatchWithState({
    ...migration,
    expectedUserId: loaded.user.id,
  });
  if (!isCurrentRevision(revision)) return null;
  if (!pushed.ok) {
    return pushed.status === 409 ? { account: null, conflict: true } : { account: loaded, conflict: false };
  }

  if (pushed.account) {
    if (pushed.account.user.id !== loaded.user.id) {
      return { account: null, conflict: true };
    }
    return { account: pushed.account, conflict: false };
  }

  const reloaded = await fetchAuthenticatedAccountState();
  if (!isCurrentRevision(revision)) return null;
  if (reloaded) {
    if (reloaded.user.id !== loaded.user.id) {
      return { account: null, conflict: true };
    }
    return { account: reloaded, conflict: false };
  }

  return {
    account: {
      user: loaded.user,
      state: {
        profile: migration.profile ?? loaded.state.profile,
        activeCareerId: migration.activeCareerId ?? loaded.state.activeCareerId,
        plans: migration.plans ?? loaded.state.plans,
        progressByCareerId: migration.progressByCareerId ?? loaded.state.progressByCareerId,
        readinessByCareerId: migration.readinessByCareerId ?? loaded.state.readinessByCareerId,
        updatedAt: loaded.state.updatedAt,
      },
    },
    conflict: false,
  };
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthenticatedAccountUser | null>(() =>
    getActiveRegisteredUser(),
  );
  const [authChecked, setAuthChecked] = useState(false);
  const [authConfigured, setAuthConfigured] = useState(true);
  const [databaseConfigured, setDatabaseConfigured] = useState(true);
  const sessionRevision = useRef(0);

  const applyServerState = useCallback(
    (
      nextUser: AuthenticatedAccountUser,
      state: PersistedAccountStatePayload,
      activatePersonal = false,
    ) => {
      const previousUser = getActiveRegisteredUser();
      if (previousUser && previousUser.id !== nextUser.id) {
        clearAccountStores(previousUser.id);
      }
      hydrateAccountStores(nextUser.id, state);
      setActiveRegisteredUser(nextUser);
      setUser(nextUser);
      setAuthChecked(true);
      if (activatePersonal) {
        activatePersonalSession();
      } else {
        notifyProfileSessionChange();
      }
    },
    [],
  );

  const refreshAccountSession = useCallback(async (signal?: AbortSignal) => {
    const revision = ++sessionRevision.current;
    const caps = await fetchRuntimeCapabilities(signal);
    if (signal?.aborted || revision !== sessionRevision.current) return;
    if (caps) {
      setAuthConfigured(caps.authConfigured);
      setDatabaseConfigured(caps.databaseConfigured);
      if (!caps.authConfigured) {
        const previousUser = getActiveRegisteredUser();
        if (previousUser) clearAccountStores(previousUser.id);
        setActiveRegisteredUser(null);
        setUser(null);
        setAuthChecked(true);
        notifyProfileSessionChange();
        return;
      }
    }

    const loaded = await fetchAuthenticatedAccountState(signal);
    if (signal?.aborted || revision !== sessionRevision.current) return;
    if (loaded) {
      const currentSession = loadActiveDashboardSession();
      const preserveDemo = currentSession.mode === 'demo';
      applyServerState(loaded.user, loaded.state, !preserveDemo);
    } else {
      const prevUser = getActiveRegisteredUser();
      if (prevUser) {
        clearAccountStores(prevUser.id);
      }
      setActiveRegisteredUser(null);
      setUser(null);
      notifyProfileSessionChange();
    }
    setAuthChecked(true);
  }, [applyServerState]);

  useEffect(() => {
    const controller = new AbortController();
    // Strict Mode can dispose the first setup before account hydration starts.
    queueMicrotask(() => {
      if (!controller.signal.aborted) void refreshAccountSession(controller.signal);
    });
    return () => controller.abort();
  }, [refreshAccountSession]);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      if (!authConfigured) {
        return {
          ok: false,
          error:
            'Registered authentication requires DATABASE_URL and BETTER_AUTH_SECRET to be configured on this server.',
        };
      }

      try {
        const revision = ++sessionRevision.current;
        const res = await authClient.signIn.email({
          email: email.trim(),
          password,
        });
        if (revision !== sessionRevision.current) return { ok: false };

        if (res.error) {
          return {
            ok: false,
            error:
              res.error.message ||
              'Unable to sign in with that email and password.',
          };
        }

        const loaded = await fetchAuthenticatedAccountState();
        if (revision !== sessionRevision.current) return { ok: false };
        if (!loaded) {
          return {
            ok: false,
            error:
              'Signed in, but could not retrieve your persistent profile from Postgres.',
          };
        }

        applyServerState(loaded.user, loaded.state, true);
        return {
          ok: true,
          hasSavedProfile: Boolean(loaded.state.profile),
        };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : 'Network error while signing in.',
        };
      }
    },
    [applyServerState, authConfigured],
  );

  const signUpWithEmail = useCallback(
    async (options: {
      name: string;
      email: string;
      password: string;
      carryForwardGuest?: boolean;
    }): Promise<AuthActionResult> => {
      if (!authConfigured) {
        return {
          ok: false,
          error:
            'Account creation requires DATABASE_URL and BETTER_AUTH_SECRET to be configured on this server.',
        };
      }

      try {
        const revision = ++sessionRevision.current;
        const res = await authClient.signUp.email({
          name: options.name.trim(),
          email: options.email.trim(),
          password: options.password,
        });
        if (revision !== sessionRevision.current) return { ok: false };

        if (res.error) {
          return {
            ok: false,
            error:
              res.error.message ||
              'Unable to create an account with these details.',
          };
        }

        const loaded = await fetchAuthenticatedAccountState();
        if (revision !== sessionRevision.current) return { ok: false };
        if (!loaded) {
          return {
            ok: false,
            error:
              'Account created, but session hydration failed. Try signing in directly.',
          };
        }

        // Activate the registered user first so syncRegisteredAccountPatch authorizes the migration PUT.
        applyServerState(loaded.user, loaded.state, true);

        let finalLoaded = loaded;
        if (options.carryForwardGuest && !loaded.state.profile) {
          const migrated = await syncGuestProfileAfterSignUp(
            loaded,
            revision,
            (rev) => rev === sessionRevision.current,
          );
          if (!migrated) return { ok: false };
          if (migrated.conflict || !migrated.account) {
            return {
              ok: false,
              error: 'Active account session changed before guest migration finished. Please sign in again.',
            };
          }
          finalLoaded = migrated.account;
          if (migrated.account !== loaded) {
            applyServerState(migrated.account.user, migrated.account.state, true);
          }
        }

        return {
          ok: true,
          hasSavedProfile: Boolean(finalLoaded.state.profile),
        };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : 'Network error while creating your account.',
        };
      }
    },
    [applyServerState, authConfigured],
  );

  const signOutAccount = useCallback(async () => {
    const revision = ++sessionRevision.current;
    const active = getActiveRegisteredUser();

    try {
      await authClient.signOut();
    } catch {
      // Clear local session cleanly even if network call fails
    }
    if (revision !== sessionRevision.current) return;

    if (active) {
      clearAccountStores(active.id);
    }
    setActiveRegisteredUser(null);
    setUser(null);
    notifyProfileSessionChange();
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authChecked,
      authConfigured,
      databaseConfigured,
      signInWithEmail,
      signUpWithEmail,
      signOutAccount,
      refreshAccountSession,
    }),
    [
      authChecked,
      authConfigured,
      databaseConfigured,
      refreshAccountSession,
      signInWithEmail,
      signOutAccount,
      signUpWithEmail,
      user,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
