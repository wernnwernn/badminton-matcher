import { describe, expect, it } from 'vitest';
import {
  assignManualMatchToCourt,
  assignNextMatchToCourt,
  buildBestMatch,
  cancelCourtMatch,
  finishCourtGame,
  getBusyPlayerIds,
  getFixedPartnerMap,
  getMatchPlayerIds,
  getUniqueCourtName,
  isMatchConflictFree,
  peekNextMatchForCourt,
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

  it('cancels an active court match without recording stats or history and preserves the queue', () => {
    const players = [
      makePlayer('A', 3, { gamesPlayed: 1 }),
      makePlayer('B', 3, { gamesPlayed: 1 }),
      makePlayer('C', 3, { gamesPlayed: 1 }),
      makePlayer('D', 3, { gamesPlayed: 1 }),
      makePlayer('E', 3, { gamesPlayed: 0 }),
      makePlayer('F', 3, { gamesPlayed: 0 }),
      makePlayer('G', 3, { gamesPlayed: 0 }),
      makePlayer('H', 3, { gamesPlayed: 0 }),
    ];

    const q1: Match = { id: 'q1', mode: 'doubles', teamA: ['E', 'F'], teamB: ['G', 'H'], skillDiff: 0 };
    const state = makeState({
      players,
      courts: [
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
      ],
      queue: [q1],
      roundCounter: 2,
    });

    const afterCancel = cancelCourtMatch(state, 'c1');
    expect(afterCancel.courts[0].currentMatch).toBeNull();
    expect(afterCancel.history.length).toBe(0);
    expect(afterCancel.roundCounter).toBe(2);
    expect(afterCancel.players.find((p) => p.id === 'A')?.gamesPlayed).toBe(1);
    expect(afterCancel.queue[0]?.id).toBe('q1');

    const peek = peekNextMatchForCourt(afterCancel, 'c1');
    expect(peek?.match.id).toBe('q1');
    expect(peek?.queueIndex).toBe(0);
  });

  it('mixes players across courts instead of repeating 3-4 players from the same recent match (at most 2 repeated)', () => {
    // 8 equal-skill players just finished on 2 courts (Court 8 then Court 7)
    const players = [
      makePlayer('A', 3, { gamesPlayed: 1, consecutiveGames: 0, consecutiveWaits: 1, lastPlayedAt: 1 }),
      makePlayer('B', 3, { gamesPlayed: 1, consecutiveGames: 0, consecutiveWaits: 1, lastPlayedAt: 1 }),
      makePlayer('C', 3, { gamesPlayed: 1, consecutiveGames: 0, consecutiveWaits: 1, lastPlayedAt: 1 }),
      makePlayer('D', 3, { gamesPlayed: 1, consecutiveGames: 0, consecutiveWaits: 1, lastPlayedAt: 1 }),
      makePlayer('E', 3, { gamesPlayed: 1, consecutiveGames: 1, consecutiveWaits: 0, lastPlayedAt: 2 }),
      makePlayer('F', 3, { gamesPlayed: 1, consecutiveGames: 1, consecutiveWaits: 0, lastPlayedAt: 2 }),
      makePlayer('G', 3, { gamesPlayed: 1, consecutiveGames: 1, consecutiveWaits: 0, lastPlayedAt: 2 }),
      makePlayer('H', 3, { gamesPlayed: 1, consecutiveGames: 1, consecutiveWaits: 0, lastPlayedAt: 2 }),
    ];

    const state = makeState({
      players,
      courts: [
        { id: 'c8', name: 'คอร์ท 8', mode: 'doubles', currentMatch: null },
        { id: 'c7', name: 'คอร์ท 7', mode: 'doubles', currentMatch: null },
      ],
      history: [
        { id: 'h1', courtName: 'คอร์ท 8', mode: 'doubles', teamA: ['A', 'B'], teamB: ['C', 'D'], finishedAt: 1000 },
        { id: 'h2', courtName: 'คอร์ท 7', mode: 'doubles', teamA: ['E', 'F'], teamB: ['G', 'H'], finishedAt: 2000 },
      ],
      roundCounter: 2,
    });

    const queue = recalculateQueue(state, 2);
    expect(queue.length).toBeGreaterThanOrEqual(1);

    const nextIds = getMatchPlayerIds(queue[0]);
    const fromCourt8 = nextIds.filter((id) => ['A', 'B', 'C', 'D'].includes(id)).length;
    const fromCourt7 = nextIds.filter((id) => ['E', 'F', 'G', 'H'].includes(id)).length;

    // Must mix 2 from Court 8 + 2 from Court 7 (never 4 or 3 from the same recent match)
    expect(fromCourt8).toBe(2);
    expect(fromCourt7).toBe(2);
  });

  it('in 13-player 2-court scenario, pairs fresh player M with a mixed group (<=2 from A-D) instead of 3 from A-D', () => {
    const players = [
      makePlayer('M', 3, { gamesPlayed: 0, consecutiveGames: 0, consecutiveWaits: 2, lastPlayedAt: 0 }),
      makePlayer('A', 3, { gamesPlayed: 1, consecutiveGames: 0, consecutiveWaits: 1, lastPlayedAt: 1 }),
      makePlayer('B', 3, { gamesPlayed: 1, consecutiveGames: 0, consecutiveWaits: 1, lastPlayedAt: 1 }),
      makePlayer('C', 3, { gamesPlayed: 1, consecutiveGames: 0, consecutiveWaits: 1, lastPlayedAt: 1 }),
      makePlayer('D', 3, { gamesPlayed: 1, consecutiveGames: 0, consecutiveWaits: 1, lastPlayedAt: 1 }),
      makePlayer('E', 3, { gamesPlayed: 1, consecutiveGames: 1, consecutiveWaits: 0, lastPlayedAt: 2 }),
      makePlayer('F', 3, { gamesPlayed: 1, consecutiveGames: 1, consecutiveWaits: 0, lastPlayedAt: 2 }),
      makePlayer('G', 3, { gamesPlayed: 1, consecutiveGames: 1, consecutiveWaits: 0, lastPlayedAt: 2 }),
      makePlayer('H', 3, { gamesPlayed: 1, consecutiveGames: 1, consecutiveWaits: 0, lastPlayedAt: 2 }),
      makePlayer('I', 3, { gamesPlayed: 0, consecutiveGames: 0, consecutiveWaits: 0, lastPlayedAt: 0 }),
      makePlayer('J', 3, { gamesPlayed: 0, consecutiveGames: 0, consecutiveWaits: 0, lastPlayedAt: 0 }),
      makePlayer('K', 3, { gamesPlayed: 0, consecutiveGames: 0, consecutiveWaits: 0, lastPlayedAt: 0 }),
      makePlayer('L', 3, { gamesPlayed: 0, consecutiveGames: 0, consecutiveWaits: 0, lastPlayedAt: 0 }),
    ];

    const state = makeState({
      players,
      courts: [
        {
          id: 'c8',
          name: 'คอร์ท 8',
          mode: 'doubles',
          currentMatch: { id: 'g2_c8', mode: 'doubles', teamA: ['I', 'J'], teamB: ['K', 'L'], skillDiff: 0 },
        },
        { id: 'c7', name: 'คอร์ท 7', mode: 'doubles', currentMatch: null },
      ],
      history: [
        { id: 'h1', courtName: 'คอร์ท 8', mode: 'doubles', teamA: ['A', 'B'], teamB: ['C', 'D'], finishedAt: 1000 },
        { id: 'h2', courtName: 'คอร์ท 7', mode: 'doubles', teamA: ['E', 'F'], teamB: ['G', 'H'], finishedAt: 2000 },
      ],
      roundCounter: 2,
    });

    const queue = recalculateQueue(state, 2);
    expect(queue.length).toBeGreaterThanOrEqual(1);

    const nextIds = getMatchPlayerIds(queue[0]);
    expect(nextIds).toContain('M');
    const fromAD = nextIds.filter((id) => ['A', 'B', 'C', 'D'].includes(id)).length;
    const fromEH = nextIds.filter((id) => ['E', 'F', 'G', 'H'].includes(id)).length;

    // Must NOT pick 3 from A-D; must mix (<=2 from A-D and >=1 from E-H)
    expect(fromAD).toBeLessThanOrEqual(2);
    expect(fromEH).toBeGreaterThanOrEqual(1);
  });

  it('does not hoist Phase 2 lookahead matches ahead of free players who have not played yet (13 players, 2 courts)', () => {
    const players = Array.from({ length: 13 }, (_, i) => makePlayer(`P${i + 1}`, 3));
    let state = makeState({
      players,
      courts: [
        { id: 'c8', name: 'คอร์ท 8', mode: 'doubles', currentMatch: null },
        { id: 'c7', name: 'คอร์ท 7', mode: 'doubles', currentMatch: null },
      ],
    });
    state = { ...state, queue: recalculateQueue(state) };

    // Assign Game 1 on Court 8 and Court 7
    state = assignNextMatchToCourt(state, 'c8');
    state = assignNextMatchToCourt(state, 'c7');

    // Queue #1 must be conflict-free (all 4 players currently free with 0 games played)
    const busy = getBusyPlayerIds(state.courts);
    expect(isMatchConflictFree(state.queue[0], busy)).toBe(true);

    // Finish Court 8 -> assign Game 2 on Court 8 -> finish Court 7 -> assign Game 2 on Court 7
    state = finishCourtGame(state, 'c8');
    state = assignNextMatchToCourt(state, 'c8');
    state = finishCourtGame(state, 'c7');
    state = assignNextMatchToCourt(state, 'c7');

    // By Game 2 on both courts, every single one of the 13 players must either have played or be playing now
    const busyAfterG2 = getBusyPlayerIds(state.courts);
    const everyonePlayed = state.players.every(
      (p) => p.gamesPlayed > 0 || busyAfterG2.has(p.id)
    );
    expect(everyonePlayed).toBe(true);
  });

  it('applies symmetric lastTeammates/lastOpponents penalties regardless of player order', () => {
    const players = [
      makePlayer('A', 3),
      makePlayer('B', 3),
      makePlayer('C', 3),
      makePlayer('D', 3),
    ];

    // Only B remembers A as last teammate (e.g. A played an intermediate game without B)
    const match = buildBestMatch(players, 'doubles', [], {
      teammateCounts: new Map(),
      opponentCounts: new Map(),
      lastTeammates: new Map([['B', new Set(['A'])]]),
      lastOpponents: new Map(),
    });

    expect(match).not.toBeNull();
    const aAndBTogether =
      (match!.teamA.includes('A') && match!.teamA.includes('B')) ||
      (match!.teamB.includes('A') && match!.teamB.includes('B'));
    expect(aAndBTogether).toBe(false);

    // Singles: only B remembers A as last opponent
    const singlesMatch = buildBestMatch(
      [makePlayer('A', 3), makePlayer('B', 3), makePlayer('C', 3)],
      'singles',
      [],
      {
        teammateCounts: new Map(),
        opponentCounts: new Map(),
        lastTeammates: new Map(),
        lastOpponents: new Map([['B', new Set(['A'])]]),
      }
    );
    expect(singlesMatch).not.toBeNull();
    expect(getMatchPlayerIds(singlesMatch!).sort()).not.toEqual(['A', 'B']);
  });

  it('does not inflate consecutiveWaits for Phase 1 or active court players during Phase 2 lookahead (12 players, 2 active courts)', () => {
    const players = Array.from({ length: 12 }, (_, i) => makePlayer(`P${i + 1}`, 3));
    const state = makeState({
      players,
      courts: [
        {
          id: 'c1',
          name: 'คอร์ท 1',
          mode: 'doubles',
          currentMatch: {
            id: 'active1',
            mode: 'doubles',
            teamA: ['P1', 'P2'],
            teamB: ['P3', 'P4'],
            skillDiff: 0,
          },
        },
        {
          id: 'c2',
          name: 'คอร์ท 2',
          mode: 'doubles',
          currentMatch: {
            id: 'active2',
            mode: 'doubles',
            teamA: ['P5', 'P6'],
            teamB: ['P7', 'P8'],
            skillDiff: 0,
          },
        },
      ],
    });

    const queue = recalculateQueue(state, 4);
    expect(queue.length).toBe(4);

    // Queue #1 must be the 4 currently free players (P9..P12)
    expect(getMatchPlayerIds(queue[0]).sort()).toEqual(['P10', 'P11', 'P12', 'P9']);

    // Queue #2 must draw from players finishing active courts (P1..P8), NOT repeat P9..P12 back-to-back
    const q2Ids = getMatchPlayerIds(queue[1]);
    const fromPhase1 = q2Ids.filter((id) => ['P9', 'P10', 'P11', 'P12'].includes(id)).length;
    expect(fromPhase1).toBe(0);
  });

  it('preserves a ready skipped front match for another court mode when assigning a court', () => {
    const players = [
      makePlayer('A', 3),
      makePlayer('B', 3),
      makePlayer('C', 3),
      makePlayer('D', 3),
      makePlayer('E', 4),
      makePlayer('F', 4),
    ];

    const qSingles: Match = {
      id: 'q-singles',
      mode: 'singles',
      teamA: ['E'],
      teamB: ['F'],
      skillDiff: 0,
    };
    const qDoubles: Match = {
      id: 'q-doubles',
      mode: 'doubles',
      teamA: ['A', 'B'],
      teamB: ['C', 'D'],
      skillDiff: 0,
    };

    const state = makeState({
      players,
      courts: [
        { id: 'c1', name: 'คอร์ท 1', mode: 'doubles', currentMatch: null },
        { id: 'c2', name: 'คอร์ท 2', mode: 'singles', currentMatch: null },
      ],
      queue: [qSingles, qDoubles],
    });

    const next = assignNextMatchToCourt(state, 'c1');
    expect(next.courts[0].currentMatch?.id).toBe('q-doubles');
    // q-singles was skipped only because its mode is singles; it must stay at Queue #1 for c2
    expect(next.queue[0]?.id).toBe('q-singles');
  });

  it('deduplicates preserved and generated matches by team split rather than player set alone', () => {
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

    const state = makeState({
      players,
      courts: [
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
        { id: 'c2', name: 'คอร์ท 2', mode: 'doubles', currentMatch: null },
      ],
      queue: [
        { id: 'q0', mode: 'doubles', teamA: ['A', 'E'], teamB: ['F', 'G'], skillDiff: 0 },
        { id: 'q1', mode: 'doubles', teamA: ['E', 'F'], teamB: ['G', 'H'], skillDiff: 0 },
      ],
    });

    const next = assignNextMatchToCourt(state, 'c2');
    expect(next.courts[1].currentMatch?.id).toBe('q1');
    expect(next.queue[0]?.id).toBe('q0');
    expect(next.queue.length).toBe(4);
  });

  it('validates and applies assignManualMatchToCourt properly', () => {
    const players = [
      makePlayer('A', 5),
      makePlayer('B', 2),
      makePlayer('C', 4),
      makePlayer('D', 1),
      makePlayer('E', 3, { active: false }),
    ];
    const state = makeState({
      players,
      courts: [{ id: 'c1', name: 'คอร์ท 1', mode: 'doubles', currentMatch: null }],
    });

    // Rejects wrong team size
    expect(assignManualMatchToCourt(state, 'c1', ['A'], ['B'])).toBe(state);
    // Rejects duplicate player
    expect(assignManualMatchToCourt(state, 'c1', ['A', 'A'], ['B', 'C'])).toBe(state);
    // Rejects inactive player
    expect(assignManualMatchToCourt(state, 'c1', ['A', 'E'], ['B', 'C'])).toBe(state);

    // Valid assignment computes skillDiff = |(5+2) - (4+1)| = 2
    const next = assignManualMatchToCourt(state, 'c1', ['A', 'B'], ['C', 'D']);
    expect(next.courts[0].currentMatch).not.toBeNull();
    expect(next.courts[0].currentMatch?.skillDiff).toBe(2);
    expect(next.courts[0].currentMatch?.teamA).toEqual(['A', 'B']);
    expect(next.courts[0].currentMatch?.teamB).toEqual(['C', 'D']);
  });

  it('handles edge cases: 2 players, 16 players, inactive candidates, and degenerate fixed pairs', () => {
    // 2 players on doubles court -> empty queue; on singles court -> populated queue
    const twoPlayers = [makePlayer('A', 3), makePlayer('B', 3)];
    expect(
      recalculateQueue(
        makeState({
          players: twoPlayers,
          courts: [{ id: 'c1', name: 'คอร์ท 1', mode: 'doubles', currentMatch: null }],
        })
      )
    ).toEqual([]);
    expect(
      recalculateQueue(
        makeState({
          players: twoPlayers,
          courts: [{ id: 'c1', name: 'คอร์ท 1', mode: 'singles', currentMatch: null }],
        }),
        2
      ).length
    ).toBe(2);

    // Degenerate self-paired or duplicate fixedPairs are ignored safely
    const partnerMap = getFixedPartnerMap([
      { id: 'fp-self', playerAId: 'A', playerBId: 'A' },
      { id: 'fp1', playerAId: 'A', playerBId: 'B' },
      { id: 'fp-dup', playerAId: 'A', playerBId: 'C' },
    ]);
    expect(partnerMap.get('A')).toBe('B');
    expect(partnerMap.get('B')).toBe('A');
    expect(partnerMap.has('C')).toBe(false);

    // buildBestMatch ignores inactive players even when passed directly
    const inactiveMatch = buildBestMatch(
      [
        makePlayer('A', 3),
        makePlayer('B', 3),
        makePlayer('C', 3),
        makePlayer('D', 3, { active: false }),
      ],
      'doubles',
      [],
      {
        teammateCounts: new Map(),
        opponentCounts: new Map(),
        lastTeammates: new Map(),
        lastOpponents: new Map(),
      }
    );
    expect(inactiveMatch).toBeNull();

    // 16 players, 3 doubles courts -> generates full queue with distinct conflict-free Phase 1 matches
    const sixteenPlayers = Array.from({ length: 16 }, (_, i) => makePlayer(`P${i + 1}`, ((i % 5) + 1) as SkillLevel));
    const q16 = recalculateQueue(
      makeState({
        players: sixteenPlayers,
        courts: [
          { id: 'c1', name: 'คอร์ท 1', mode: 'doubles', currentMatch: null },
          { id: 'c2', name: 'คอร์ท 2', mode: 'doubles', currentMatch: null },
          { id: 'c3', name: 'คอร์ท 3', mode: 'doubles', currentMatch: null },
        ],
      })
    );
    expect(q16.length).toBe(5);
    const firstFourMatchesPlayers = new Set(q16.slice(0, 4).flatMap(getMatchPlayerIds));
    expect(firstFourMatchesPlayers.size).toBe(16);
  });
});
