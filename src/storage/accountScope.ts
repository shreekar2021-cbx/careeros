export interface AuthenticatedAccountUser {
  id: string;
  email: string;
  name: string;
}

type AccountSyncListener = (user: AuthenticatedAccountUser | null) => void;

let activeRegisteredUser: AuthenticatedAccountUser | null = null;
const userListeners = new Set<AccountSyncListener>();

export function getActiveRegisteredUser(): AuthenticatedAccountUser | null {
  return activeRegisteredUser;
}

export function setActiveRegisteredUser(
  user: AuthenticatedAccountUser | null,
): void {
  const prevId = activeRegisteredUser?.id ?? null;
  const nextId = user?.id ?? null;
  activeRegisteredUser = user;
  if (prevId !== nextId) {
    userListeners.forEach((listener) => listener(user));
  }
}

export function subscribeActiveRegisteredUser(
  listener: AccountSyncListener,
): () => void {
  userListeners.add(listener);
  return () => {
    userListeners.delete(listener);
  };
}

/**
 * Returns the isolated namespace for personal user data:
 * - 'personal' when in Guest mode (never mixed with signed-in user accounts)
 * - 'account.<userId>' when signed into a Registered account
 */
export function getPersonalStorageScope(): string {
  return activeRegisteredUser ? `account.${activeRegisteredUser.id}` : 'personal';
}

export function getAccessModeKind(
  profileMode: 'personal' | 'demo',
): 'demo' | 'registered' | 'guest' {
  if (profileMode === 'demo') return 'demo';
  return activeRegisteredUser ? 'registered' : 'guest';
}
