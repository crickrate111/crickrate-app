import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { apiRequest } from '@/lib/api';

import { subscribeToAuth, type FirebaseUser as User } from './firebase-auth';

/** The signed-in user's CrickRate profile, from GET /api/v1/me. */
export type Profile = {
  id: string;
  phone: string | null;
  email: string | null;
  name: string | null;
  photoUrl: string | null;
};

type AuthState = {
  /** 'loading' until Firebase restores (or rules out) a saved session on launch. */
  status: 'loading' | 'signedOut' | 'signedIn';
  firebaseUser: User | null;
  profile: Profile | undefined;
  profileError: Error | null;
  refetchProfile: () => void;
};

const AuthContext = createContext<AuthState | null>(null);

export const meQueryKey = (uid: string | undefined) => ['me', uid] as const;

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [initializing, setInitializing] = useState(true);

  useEffect(
    () =>
      subscribeToAuth((user) => {
        setFirebaseUser(user);
        setInitializing(false);
        // Drop the previous user's cached data on sign-out or account switch.
        if (!user) queryClient.removeQueries({ queryKey: ['me'] });
      }),
    [queryClient],
  );

  const uid = firebaseUser?.uid;
  const me = useQuery({
    queryKey: meQueryKey(uid),
    queryFn: ({ signal }) => apiRequest<{ user: Profile }>('/api/v1/me', { auth: true, signal }).then((r) => r.user),
    enabled: !!uid,
    staleTime: 5 * 60_000,
  });

  const value: AuthState = {
    status: initializing ? 'loading' : firebaseUser ? 'signedIn' : 'signedOut',
    firebaseUser,
    profile: me.data,
    profileError: me.error,
    refetchProfile: () => void me.refetch(),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
