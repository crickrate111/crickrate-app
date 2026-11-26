import { replay, type MatchState } from '@crickrate/scoring-engine';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';

import { createMatch, getSuperOvers, type LocalMatch } from './db';
import { superOverConfig } from './super-over';

export type SuperOver = { match: LocalMatch; state: MatchState };

/** Super overs of a tied match (reloaded when the screen regains focus), and starting the next one. */
export function useSuperOvers(matchId: string) {
  const db = useSQLiteContext();
  const [list, setList] = useState<SuperOver[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      getSuperOvers(db, matchId)
        .then((rows) => {
          const out: SuperOver[] = [];
          for (const r of rows) {
            try {
              out.push({ match: r.match, state: replay(r.match.config, r.events) });
            } catch {
              // skip unreadable
            }
          }
          if (!cancelled) setList(out);
        })
        .catch(() => !cancelled && setList([]));
      return () => {
        cancelled = true;
      };
    }, [db, matchId]),
  );

  /** Creates the next super over and returns its match id. */
  const start = useCallback(
    async (parent: LocalMatch, parentState: MatchState) => {
      const previous = (list ?? []).map((s) => s.state);
      return createMatch(db, {
        config: superOverConfig(parentState, previous),
        toss: parent.toss,
        players: parent.players,
        groundId: parent.ground?.id ?? null,
        settings: parent.settings,
        superOver: { of: parent.id, number: previous.length + 1 },
      });
    },
    [db, list],
  );

  return { list, start };
}
