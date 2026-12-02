import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Share } from 'react-native';

import { useAuth } from '@/features/auth/auth-provider';
import { getLiveSyncState, type LocalMatch } from '@/features/scoring/db';
import { router } from 'expo-router';

import { shareMatch, stopSharing, syncMatch } from './sync';

export type LiveStatus = 'off' | 'synced' | 'pending' | 'offline';

const RETRY_MS = 20_000;
const DEBOUNCE_MS = 700;

/**
 * Live link for a match on the scoring/scorecard screens: share it, keep it
 * uploaded while the screen is open (after every change, on a timer while
 * something is pending, and when the app comes back to the foreground).
 * `changeKey` should change whenever the match changes (e.g. event count).
 */
export function useLiveShare(match: LocalMatch | null, changeKey: string | number) {
  const db = useSQLiteContext();
  const { status: authStatus } = useAuth();
  const [code, setCode] = useState<string | null>(null);
  const [status, setStatus] = useState<LiveStatus>('off');
  const [busy, setBusy] = useState(false);
  const matchId = match?.id;
  const debounce = useRef<ReturnType<typeof setTimeout>>(undefined);

  const sync = useCallback(async () => {
    if (!matchId) return;
    try {
      const outcome = await syncMatch(db, matchId);
      const st = await getLiveSyncState(db, matchId);
      setCode(st.code);
      setStatus(outcome === 'not_shared' ? 'off' : st.dirtyFrom == null ? 'synced' : 'pending');
    } catch {
      const st = await getLiveSyncState(db, matchId).catch(() => null);
      setCode(st?.code ?? null);
      setStatus(st?.code ? 'offline' : 'off');
    }
  }, [db, matchId]);

  // After each change, upload shortly (taps in quick succession go together).
  useEffect(() => {
    if (!matchId) return;
    clearTimeout(debounce.current);
    debounce.current = setTimeout(sync, DEBOUNCE_MS);
    return () => clearTimeout(debounce.current);
  }, [matchId, changeKey, sync]);

  // Keep retrying while something is waiting to upload.
  useEffect(() => {
    if (status !== 'pending' && status !== 'offline') return;
    const t = setInterval(sync, RETRY_MS);
    return () => clearInterval(t);
  }, [status, sync]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && sync());
    return () => sub.remove();
  }, [sync]);

  const share = useCallback(async () => {
    if (!match) return;
    if (authStatus !== 'signedIn') {
      Alert.alert('Sign in to share', 'Sign in so we can host the live score for this match.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Sign in', onPress: () => router.push('/sign-in') },
      ]);
      return;
    }
    setBusy(true);
    try {
      const res = await shareMatch(db, match);
      setCode(res.code);
      sync();
      const title = match.config.teams.map((t) => t.name ?? t.id).join(' vs ');
      await Share.share({ message: `🏏 ${title}: follow the live score on CrickRate\n${res.url}` });
    } catch (err) {
      Alert.alert('Couldn’t create the link', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }, [authStatus, db, match, sync]);

  const stop = useCallback(() => {
    if (!matchId) return;
    Alert.alert('Stop sharing?', 'The live link will stop working for everyone who has it.', [
      { text: 'Keep sharing', style: 'cancel' },
      {
        text: 'Stop sharing',
        style: 'destructive',
        onPress: async () => {
          try {
            await stopSharing(db, matchId);
            setCode(null);
            setStatus('off');
          } catch (err) {
            Alert.alert('Couldn’t stop sharing', err instanceof Error ? err.message : String(err));
          }
        },
      },
    ]);
  }, [db, matchId]);

  /** Share button behaviour: first time shares; once live, offers share again or stop. */
  const openMenu = useCallback(() => {
    if (!code) return share();
    Alert.alert('Live link', statusText(status), [
      { text: 'Share link', onPress: share },
      { text: 'Stop sharing', style: 'destructive', onPress: stop },
      { text: 'Close', style: 'cancel' },
    ]);
  }, [code, share, status, stop]);

  return { code, status, busy, share, stop, openMenu };
}

export function statusText(status: LiveStatus) {
  switch (status) {
    case 'synced':
      return 'Everyone with the link sees the latest score.';
    case 'pending':
      return 'Updating the live score…';
    case 'offline':
      return 'No connection. The live score will catch up when you’re back online; scoring keeps working.';
    default:
      return 'Not shared yet.';
  }
}
