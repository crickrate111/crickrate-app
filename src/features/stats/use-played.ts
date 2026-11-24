import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';

import { loadAllMatches } from '@/features/scoring/db';

import { replayAll } from './compute';

/** All matches on this phone, replayed. Reloads when the screen regains focus. */
export function usePlayedMatches() {
  const db = useSQLiteContext();
  const [played, setPlayed] = useState<ReturnType<typeof replayAll> | null>(null);
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      loadAllMatches(db)
        .then((data) => !cancelled && setPlayed(replayAll(data)))
        .catch(() => !cancelled && setPlayed([]));
      return () => {
        cancelled = true;
      };
    }, [db]),
  );
  return played;
}
