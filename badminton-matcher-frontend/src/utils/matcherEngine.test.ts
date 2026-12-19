import { describe, expect, it } from 'vitest';
import {
  assignNextMatchToCourt,
  buildBestMatch,
  finishCourtGame,
  getBusyPlayerIds,
  getMatchPlayerIds,
  getUniqueCourtName,
  isMatchConflictFree,
  recalculateQueue,
} from './matcherEngine';
import { Court, FixedPair, Match, Player, SessionState, SkillLevel } from '../types/badminton';

function makePlayer(
  id: string,
  skill: SkillLevel = 3,
  overrides: Partial<Player> = {}
): Player {
  return {
    id,
    name: `Player ${id}`,
    skill,
    active: true,
    gamesPlayed: 0,
    consecutiveGames: 0,
    consecutiveWaits: 0,
    lastPlayedAt: 0,
    ...overrides,
  };
}

function makeState(overrides: Partial<SessionState> = {}): SessionState {
  return {
    sessionName: 'Test',
    players: [],
    courts: [
      { id: 'c1', name: 'คอร์ท 1', mode: 'doubles', currentMatch: null },
      { id: 'c2', name: 'คอร์ท 2', mode: 'doubles', currentMatch: null },
    ],
    fixedPairs: [],
    queue: [],
    history: [],
    roundCounter: 0,
    ...overrides,
  };
}

describe('Badminton Matching Engine', () => {
  it('balances skill levels in doubles (5+1 vs 5+1 instead of 5+5 vs 1+1)', () => {
    const players = [
      makePlayer('A', 5),
      makePlayer('B', 5),
      makePlayer('C', 1),
      makePlayer('D', 1),
    ];

    const match = buildBestMatch(players, 'doubles', [], {
      teammateCounts: new Map(),
      opponentCounts: new Map(),
      lastTeammates: new Map(),
      lastOpponents: new Map(),
    });

    expect(match).not.toBeNull();
    expect(match!.skillDiff).toBe(0);
  });

  it('prioritizes players with fewer games played and longer wait times', () => {
    const players = [
      makePlayer('A', 3, { gamesPlayed: 3, consecutiveGames: 2, lastPlayedAt: 3 }),
      makePlayer('B', 3, { gamesPlayed: 3, consecutiveGames: 2, lastPlayedAt: 3 }),
      makePlayer('C', 3, { gamesPlayed: 1, consecutiveWaits: 2, lastPlayedAt: 1 }),
      makePlayer('D', 3, { gamesPlayed: 1, consecutiveWaits: 2, lastPlayedAt: 1 }),
      makePlayer('E', 3, { gamesPlayed: 1, consecutiveWaits: 2, lastPlayedAt: 1 }),
      makePlayer('F', 3, { gamesPlayed: 1, consecutiveWaits: 2, lastPlayedAt: 1 }),
    ];

    const match = buildBestMatch(players, 'doubles', [], {
      teammateCounts: new Map(),
      opponentCounts: new Map(),
      lastTeammates: new Map(),
      lastOpponents: new Map(),
    });

    expect(match).not.toBeNull();
    const ids = getMatchPlayerIds(match!).sort();
    expect(ids).toEqual(['C', 'D', 'E', 'F']);
  });

  it('avoids repeating the exact same teammates consecutively', () => {
    const players = [
      makePlayer('A', 3),
      makePlayer('B', 3),
      makePlayer('C', 3),
      makePlayer('D', 3),
    ];

    const state = makeState({
      players,
      courts: [
        {
          id: 'c1',
          name: 'คอร์ท 1',
          mode: 'doubles',
          currentMatch: {
            id: 'm1',
            mode: 'doubles',
            teamA: ['A', 'B'],
            teamB: ['C', 'D'],
            skillDiff: 0,
          },
        },
      ],
    });

    const finished = finishCourtGame(state, 'c1');
    const next = assignNextMatchToCourt(finished, 'c1');
    const newMatch = next.courts[0].currentMatch!;
    expect(newMatch).not.toBeNull();

    const teamASorted = [...newMatch.teamA].sort().join(',');
    const teamBSorted = [...newMatch.teamB].sort().join(',');
    expect(teamASorted).not.toBe('A,B');
    expect(teamBSorted).not.toBe('A,B');
  });

  it('strictly keeps fixed pairs on the same team and recalculates queue on change', () => {
    const players = [
      makePlayer('A', 5),
      makePlayer('B', 3),
      makePlayer('C', 3),
      makePlayer('D', 5),
    ];
    const fixedPairs: FixedPair[] = [{ id: 'fp1', playerAId: 'A', playerBId: 'D' }];

    const state = makeState({ players, fixedPairs });
    const queue = recalculateQueue(state, 1);

    expect(queue.length).toBe(1);
    const m = queue[0];
    const aAndDTogether =
      (m.teamA.includes('A') && m.teamA.includes('D')) ||
      (m.teamB.includes('A') && m.teamB.includes('D'));
    expect(aAndDTogether).toBe(true);

    // If D is paused, A cannot be paired with someone else
    const pausedPlayers = players.map((p) =>
      p.id === 'D' ? { ...p, active: false } : p
    );
    const extraPlayer = makePlayer('E', 3);
    const state2 = makeState({
      players: [...pausedPlayers, extraPlayer],
      fixedPairs,
    });
    // Available non-fixed players: B, C, E (only 3) -> cannot form a doubles match illegally using A
    const queue2 = recalculateQueue(state2, 1);
    expect(queue2.length).toBe(0);
  });

  it('skips Queue #1 when a player is still busy on Court 1 and promotes conflict-free Queue #2 to Court 2', () => {
    const players = [
      makePlayer('A', 3),
      makePlayer('B', 3),
      makePlayer('C', 3),
      makePlayer('D', 3),
      makePlayer('E', 3),
      makePlayer('F', 3),
      makePlayer('G', 3),
      makePlayer('H', 3),
    ];

    const courts: Court[] = [
      {
        id: 'c1',
        name: 'คอร์ท 1',
        mode: 'doubles',
        currentMatch: {
          id: 'active1',
          mode: 'doubles',
          teamA: ['A', 'B'],
          teamB: ['C', 'D'],
          skillDiff: 0,
        },
      },
      {
        id: 'c2',
        name: 'คอร์ท 2',
        mode: 'doubles',
        currentMatch: null,
      },
    ];

    const queuedConflict: Match = {
      id: 'q1',
      mode: 'doubles',
      teamA: ['A', 'E'], // A is still busy on Court 1!
      teamB: ['F', 'G'],
      skillDiff: 0,
    };

    const queuedFree: Match = {
      id: 'q2',
      mode: 'doubles',
      teamA: ['E', 'F'],
      teamB: ['G', 'H'],
      skillDiff: 0,
    };

    const state = makeState({
      players,
      courts,
      queue: [queuedConflict, queuedFree],
    });

    const next = assignNextMatchToCourt(state, 'c2');
    // Court 2 should receive q2 (E, F vs G, H)
    expect(next.courts[1].currentMatch?.id).toBe('q2');
    // q1 (waiting for A) should still be preserved at the top of the queue
    expect(next.queue[0]?.id).toBe('q1');
  });

  it('supports mixed court modes (doubles on Court 1, singles on Court 2)', () => {
    const players = [
      makePlayer('A', 3),
      makePlayer('B', 3),
      makePlayer('C', 3),
      makePlayer('D', 3),
      makePlayer('E', 4),
      makePlayer('F', 4),
    ];

    const state = makeState({
      players,
      courts: [
        { id: 'c1', name: 'คอร์ท 1', mode: 'doubles', currentMatch: null },
        { id: 'c2', name: 'คอร์ท 2', mode: 'singles', currentMatch: null },
      ],
    });

    const s1 = assignNextMatchToCourt({ ...state, queue: recalculateQueue(state) }, 'c1');
    const s2 = assignNextMatchToCourt(s1, 'c2');

    expect(s2.courts[0].currentMatch?.mode).toBe('doubles');
    expect(getMatchPlayerIds(s2.courts[0].currentMatch!).length).toBe(4);
    expect(s2.courts[1].currentMatch?.mode).toBe('singles');
    expect(getMatchPlayerIds(s2.courts[1].currentMatch!).length).toBe(2);
  });

  it('auto-increments duplicate court names like Windows: คอร์ท 1 -> คอร์ท 1 (2) -> คอร์ท 1 (3)', () => {
    const courts: Court[] = [
      { id: 'c1', name: 'คอร์ท 1', mode: 'doubles', currentMatch: null },
    ];
    expect(getUniqueCourtName('คอร์ท 1', courts)).toBe('คอร์ท 1 (2)');

    courts.push({
      id: 'c2',
      name: 'คอร์ท 1 (2)',
      mode: 'doubles',
      currentMatch: null,
    });
    expect(getUniqueCourtName('คอร์ท 1', courts)).toBe('คอร์ท 1 (3)');
    expect(getUniqueCourtName('คอร์ท 2', courts)).toBe('คอร์ท 2');
  });

  it('preserves announced queue (Sticky Queue) on finishCourtGame so waiting match becomes ready and plays next', () => {
    const players = [
      makePlayer('A', 3, { gamesPlayed: 2, consecutiveGames: 1 }),
      makePlayer('B', 3, { gamesPlayed: 2, consecutiveGames: 1 }),
      makePlayer('C', 3, { gamesPlayed: 2, consecutiveGames: 1 }),
      makePlayer('D', 3, { gamesPlayed: 2, consecutiveGames: 1 }),
      makePlayer('E', 3, { gamesPlayed: 0, consecutiveWaits: 2 }),
      makePlayer('F', 3, { gamesPlayed: 0, consecutiveWaits: 2 }),
      makePlayer('G', 3, { gamesPlayed: 0, consecutiveWaits: 2 }),
      makePlayer('H', 3, { gamesPlayed: 0, consecutiveWaits: 2 }),
    ];

    const courts: Court[] = [
      {
        id: 'c1',
        name: 'คอร์ท 1',
        mode: 'doubles',
        currentMatch: {
          id: 'active1',
          mode: 'doubles',
          teamA: ['A', 'B'],
          teamB: ['C', 'D'],
          skillDiff: 0,
        },
      },
    ];

    // Queue #1 is waiting for Player A from Court 1.
    // Even though E, F, G, H have fewer games played (and A will have 3 gamesPlayed after finishing),
    // Sticky Queue must keep q1..q4 intact instead of recalculating the board.
    const q1: Match = { id: 'q1', mode: 'doubles', teamA: ['A', 'E'], teamB: ['F', 'G'], skillDiff: 0 };
    const q2: Match = { id: 'q2', mode: 'doubles', teamA: ['B', 'H'], teamB: ['C', 'D'], skillDiff: 0 };
    const q3: Match = { id: 'q3', mode: 'doubles', teamA: ['E', 'F'], teamB: ['G', 'H'], skillDiff: 0 };
    const q4: Match = { id: 'q4', mode: 'doubles', teamA: ['A', 'C'], teamB: ['B', 'D'], skillDiff: 0 };

    const state = makeState({
      players,
      courts,
      queue: [q1, q2, q3, q4],
    });

    const afterFinish = finishCourtGame(state, 'c1');

    // Court 1 is now empty
    expect(afterFinish.courts[0].currentMatch).toBeNull();
    // Exact announced queue is preserved in order
    expect(afterFinish.queue.map((m) => m.id)).toEqual(['q1', 'q2', 'q3', 'q4']);
    // q1 (which was waiting for A on Court 1) is now conflict-free / ready
    const busyAfterFinish = getBusyPlayerIds(afterFinish.courts);
    expect(isMatchConflictFree(afterFinish.queue[0], busyAfterFinish)).toBe(true);

    // Assigning next match to Court 1 picks q1 as originally scheduled
    const afterAssign = assignNextMatchToCourt(afterFinish, 'c1');
    expect(afterAssign.courts[0].currentMatch?.id).toBe('q1');
  });

  it('preserves valid existing matches and tops up queue when finishCourtGame has fewer than target matches', () => {
    const players = [
      makePlayer('A', 3),
      makePlayer('B', 3),
      makePlayer('C', 3),
      makePlayer('D', 3),
      makePlayer('E', 3),
      makePlayer('F', 3),
      makePlayer('G', 3),
      makePlayer('H', 3),
    ];

    const courts: Court[] = [
      {
        id: 'c1',
        name: 'คอร์ท 1',
        mode: 'doubles',
        currentMatch: {
          id: 'active1',
          mode: 'doubles',
          teamA: ['A', 'B'],
          teamB: ['C', 'D'],
          skillDiff: 0,
        },
      },
    ];

    const q1: Match = { id: 'q1', mode: 'doubles', teamA: ['A', 'E'], teamB: ['F', 'G'], skillDiff: 0 };
    const state = makeState({
      players,
      courts,
      queue: [q1],
    });

    const afterFinish = finishCourtGame(state, 'c1');

    expect(afterFinish.queue[0]?.id).toBe('q1');
    expect(afterFinish.queue.length).toBeGreaterThanOrEqual(4);
  });
});
