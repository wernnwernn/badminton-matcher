import {
  Court,
  FixedPair,
  Match,
  MatchHistoryEntry,
  MatchMode,
  Player,
  SessionState,
} from '../types/badminton';

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function getBusyPlayerIds(courts: Court[], excludeCourtId?: string): Set<string> {
  const busy = new Set<string>();
  for (const court of courts) {
    if (excludeCourtId && court.id === excludeCourtId) continue;
    if (court.currentMatch) {
      for (const id of court.currentMatch.teamA) busy.add(id);
      for (const id of court.currentMatch.teamB) busy.add(id);
    }
  }
  return busy;
}

export function getMatchPlayerIds(match: Match): string[] {
  return [...match.teamA, ...match.teamB];
}

export function getFixedPartnerMap(fixedPairs: FixedPair[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const fp of fixedPairs) {
    if (fp.playerAId === fp.playerBId) continue;
    if (map.has(fp.playerAId) || map.has(fp.playerBId)) continue;
    map.set(fp.playerAId, fp.playerBId);
    map.set(fp.playerBId, fp.playerAId);
  }
  return map;
}

interface HistoryStats {
  teammateCounts: Map<string, number>;
  opponentCounts: Map<string, number>;
  lastTeammates: Map<string, Set<string>>;
  lastOpponents: Map<string, Set<string>>;
  lastMatchGroup?: Map<string, Set<string>>;
}

function buildHistoryStats(
  history: MatchHistoryEntry[],
  activeCourts: Court[] = []
): HistoryStats {
  const teammateCounts = new Map<string, number>();
  const opponentCounts = new Map<string, number>();
  const lastTeammates = new Map<string, Set<string>>();
  const lastOpponents = new Map<string, Set<string>>();
  const lastMatchGroup = new Map<string, Set<string>>();

  const addMatch = (teamA: string[], teamB: string[]) => {
    const recordTeam = (team: string[]) => {
      for (let i = 0; i < team.length; i++) {
        for (let j = i + 1; j < team.length; j++) {
          const k = pairKey(team[i], team[j]);
          teammateCounts.set(k, (teammateCounts.get(k) ?? 0) + 1);
        }
      }
    };
    recordTeam(teamA);
    recordTeam(teamB);

    for (const a of teamA) {
      for (const b of teamB) {
        const k = pairKey(a, b);
        opponentCounts.set(k, (opponentCounts.get(k) ?? 0) + 1);
      }
    }

    for (const p of teamA) {
      lastTeammates.set(p, new Set(teamA.filter((x) => x !== p)));
      lastOpponents.set(p, new Set(teamB));
    }
    for (const p of teamB) {
      lastTeammates.set(p, new Set(teamB.filter((x) => x !== p)));
      lastOpponents.set(p, new Set(teamA));
    }

    const group = new Set([...teamA, ...teamB]);
    for (const p of group) {
      lastMatchGroup.set(p, group);
    }
  };

  for (const entry of history) {
    addMatch(entry.teamA, entry.teamB);
  }
  for (const court of activeCourts) {
    if (court.currentMatch) {
      addMatch(court.currentMatch.teamA, court.currentMatch.teamB);
    }
  }

  return { teammateCounts, opponentCounts, lastTeammates, lastOpponents, lastMatchGroup };
}

/**
 * Higher priority = should play sooner.
 * Balances:
 * 1. Fewest games played
 * 2. Longest wait (extra boost when waiting >= 2 rounds)
 * 3. Fatigue penalty for consecutive games (heavy penalty when >= 2 consecutive games)
 * 4. Least recently played tie-breaker
 */
export function computePlayerPriority(player: Player, minGamesPlayed: number): number {
  const gamesDiff = player.gamesPlayed - minGamesPlayed;
  const fairnessScore = -gamesDiff * 110;

  const waitScore =
    player.consecutiveWaits * 45 +
    (player.consecutiveWaits >= 2 ? (player.consecutiveWaits - 1) * 65 : 0);

  const fatiguePenalty =
    player.consecutiveGames === 0
      ? 0
      : player.consecutiveGames === 1
      ? 25
      : 25 + (player.consecutiveGames - 1) * 240;

  const recencyScore = -player.lastPlayedAt * 2;

  return fairnessScore + waitScore - fatiguePenalty + recencyScore;
}

interface Unit {
  players: Player[];
  isFixedPair: boolean;
  priority: number;
}

function buildDoublesUnits(
  candidates: Player[],
  fixedPairs: FixedPair[],
  minGames: number
): Unit[] {
  const candidateMap = new Map(candidates.map((p) => [p.id, p]));
  const partnerMap = getFixedPartnerMap(fixedPairs);
  const used = new Set<string>();
  const units: Unit[] = [];

  for (const fp of fixedPairs) {
    if (fp.playerAId === fp.playerBId) continue;
    if (used.has(fp.playerAId) || used.has(fp.playerBId)) continue;
    const pA = candidateMap.get(fp.playerAId);
    const pB = candidateMap.get(fp.playerBId);
    if (pA && pB) {
      used.add(pA.id);
      used.add(pB.id);
      const avgPriority =
        (computePlayerPriority(pA, minGames) + computePlayerPriority(pB, minGames)) / 2;
      units.push({
        players: [pA, pB],
        isFixedPair: true,
        priority: avgPriority,
      });
    }
  }

  for (const p of candidates) {
    if (used.has(p.id)) continue;
    // If player belongs to a fixed pair whose partner is unavailable, do NOT pair them with someone else
    if (partnerMap.has(p.id)) continue;
    units.push({
      players: [p],
      isFixedPair: false,
      priority: computePlayerPriority(p, minGames),
    });
  }

  units.sort((a, b) => b.priority - a.priority);
  return units;
}

function scoreDoublesSplit(
  teamA: [Player, Player],
  teamB: [Player, Player],
  minGames: number,
  historyStats: HistoryStats,
  partnerMap: Map<string, string>
): { score: number; skillDiff: number } {
  const all = [...teamA, ...teamB];
  const prioritySum = all.reduce(
    (sum, p) => sum + computePlayerPriority(p, minGames),
    0
  );

  const skillA = teamA[0].skill + teamA[1].skill;
  const skillB = teamB[0].skill + teamB[1].skill;
  const skillDiff = Math.abs(skillA - skillB);

  const skills = all.map((p) => p.skill);
  const skillSpread = Math.max(...skills) - Math.min(...skills);

  const skillPenalty = skillDiff * 40 + skillSpread * 12;

  // Teammate repeat penalty (skip if fixed pair)
  let repeatPenalty = 0;
  const checkTeammates = (p1: Player, p2: Player) => {
    if (partnerMap.get(p1.id) === p2.id) return;
    if (
      historyStats.lastTeammates.get(p1.id)?.has(p2.id) ||
      historyStats.lastTeammates.get(p2.id)?.has(p1.id)
    ) {
      repeatPenalty += 170;
    }
    const count = historyStats.teammateCounts.get(pairKey(p1.id, p2.id)) ?? 0;
    repeatPenalty += count * 40;
  };
  checkTeammates(teamA[0], teamA[1]);
  checkTeammates(teamB[0], teamB[1]);

  // Opponent repeat penalty
  for (const a of teamA) {
    for (const b of teamB) {
      if (
        historyStats.lastOpponents.get(a.id)?.has(b.id) ||
        historyStats.lastOpponents.get(b.id)?.has(a.id)
      ) {
        repeatPenalty += 35;
      }
      const count = historyStats.opponentCounts.get(pairKey(a.id, b.id)) ?? 0;
      repeatPenalty += count * 10;
    }
  }

  // Group repeat penalty: encourage mixing across courts (repeat at most 2 players from the same last match)
  let maxLastMatchOverlap = 0;
  const allIds = all.map((p) => p.id);
  for (const p of all) {
    const group = historyStats.lastMatchGroup?.get(p.id);
    if (!group) continue;
    let overlap = 0;
    for (const id of allIds) {
      if (group.has(id)) overlap++;
    }
    if (overlap > maxLastMatchOverlap) {
      maxLastMatchOverlap = overlap;
    }
  }
  if (maxLastMatchOverlap >= 4) {
    repeatPenalty += 420;
  } else if (maxLastMatchOverlap === 3) {
    repeatPenalty += 220;
  }

  return {
    score: prioritySum - skillPenalty - repeatPenalty,
    skillDiff,
  };
}

/**
 * Build the single best match for the given mode from a pool of candidate players.
 */
export function buildBestMatch(
  candidates: Player[],
  mode: MatchMode,
  fixedPairs: FixedPair[],
  historyStats: HistoryStats
): Match | null {
  const activeCandidates = candidates.filter((p) => p.active);
  if (activeCandidates.length === 0) return null;

  const minGames = Math.min(...activeCandidates.map((p) => p.gamesPlayed));
  const partnerMap = getFixedPartnerMap(fixedPairs);

  if (mode === 'singles') {
    // Players in a fixed pair are excluded from singles to strictly honor fixed pairing
    const singlesCandidates = activeCandidates
      .filter((p) => !partnerMap.has(p.id))
      .sort(
        (a, b) =>
          computePlayerPriority(b, minGames) - computePlayerPriority(a, minGames)
      )
      .slice(0, 12);

    if (singlesCandidates.length < 2) return null;

    let bestScore = -Infinity;
    let bestPair: [Player, Player] | null = null;
    let bestDiff = 0;

    for (let i = 0; i < singlesCandidates.length; i++) {
      for (let j = i + 1; j < singlesCandidates.length; j++) {
        const p1 = singlesCandidates[i];
        const p2 = singlesCandidates[j];
        const prio =
          computePlayerPriority(p1, minGames) +
          computePlayerPriority(p2, minGames);
        const diff = Math.abs(p1.skill - p2.skill);
        let repeatPenalty = 0;
        if (
          historyStats.lastOpponents.get(p1.id)?.has(p2.id) ||
          historyStats.lastOpponents.get(p2.id)?.has(p1.id)
        ) {
          repeatPenalty += 150;
        }
        repeatPenalty +=
          (historyStats.opponentCounts.get(pairKey(p1.id, p2.id)) ?? 0) * 35;

        const score = prio - diff * 45 - repeatPenalty;
        if (score > bestScore) {
          bestScore = score;
          bestPair = [p1, p2];
          bestDiff = diff;
        }
      }
    }

    if (!bestPair) return null;
    return {
      id: makeId('match'),
      mode: 'singles',
      teamA: [bestPair[0].id],
      teamB: [bestPair[1].id],
      skillDiff: bestDiff,
    };
  }

  // Doubles mode (4 players)
  const units = buildDoublesUnits(activeCandidates, fixedPairs, minGames).slice(0, 12);
  const totalPlayersAvailable = units.reduce((acc, u) => acc + u.players.length, 0);
  if (totalPlayersAvailable < 4) return null;

  let bestScore = -Infinity;
  let bestTeamA: [Player, Player] | null = null;
  let bestTeamB: [Player, Player] | null = null;
  let bestDiff = 0;

  const evaluateSplit = (tA: [Player, Player], tB: [Player, Player]) => {
    const res = scoreDoublesSplit(tA, tB, minGames, historyStats, partnerMap);
    if (res.score > bestScore) {
      bestScore = res.score;
      bestTeamA = tA;
      bestTeamB = tB;
      bestDiff = res.skillDiff;
    }
  };

  // Enumerate combinations of units whose total player count === 4
  const n = units.length;

  // Case 1: 2 fixed pairs (2 + 2)
  for (let i = 0; i < n; i++) {
    if (!units[i].isFixedPair) continue;
    for (let j = i + 1; j < n; j++) {
      if (!units[j].isFixedPair) continue;
      evaluateSplit(
        [units[i].players[0], units[i].players[1]],
        [units[j].players[0], units[j].players[1]]
      );
    }
  }

  // Case 2: 1 fixed pair + 2 single units (2 + 1 + 1)
  for (let i = 0; i < n; i++) {
    if (!units[i].isFixedPair) continue;
    for (let j = 0; j < n; j++) {
      if (units[j].isFixedPair) continue;
      for (let k = j + 1; k < n; k++) {
        if (units[k].isFixedPair) continue;
        evaluateSplit(
          [units[i].players[0], units[i].players[1]],
          [units[j].players[0], units[k].players[0]]
        );
      }
    }
  }

  // Case 3: 4 single units (1 + 1 + 1 + 1) -> 3 distinct team splits
  const singleUnits = units.filter((u) => !u.isFixedPair).slice(0, 10);
  const m = singleUnits.length;
  for (let a = 0; a < m; a++) {
    for (let b = a + 1; b < m; b++) {
      for (let c = b + 1; c < m; c++) {
        for (let d = c + 1; d < m; d++) {
          const p0 = singleUnits[a].players[0];
          const p1 = singleUnits[b].players[0];
          const p2 = singleUnits[c].players[0];
          const p3 = singleUnits[d].players[0];
          evaluateSplit([p0, p1], [p2, p3]);
          evaluateSplit([p0, p2], [p1, p3]);
          evaluateSplit([p0, p3], [p1, p2]);
        }
      }
    }
  }

  if (!bestTeamA || !bestTeamB) return null;

  return {
    id: makeId('match'),
    mode: 'doubles',
    teamA: [(bestTeamA as [Player, Player])[0].id, (bestTeamA as [Player, Player])[1].id],
    teamB: [(bestTeamB as [Player, Player])[0].id, (bestTeamB as [Player, Player])[1].id],
    skillDiff: bestDiff,
  };
}

/**
 * Checks whether a queued match is still valid with current players & fixedPairs
 * and whether all its players are currently free (not on any court).
 */
export function isMatchValid(
  match: Match,
  playersMap: Map<string, Player>,
  fixedPairs: FixedPair[]
): boolean {
  const ids = getMatchPlayerIds(match);
  const expectedCount = match.mode === 'doubles' ? 4 : 2;
  if (ids.length !== expectedCount) return false;
  if (new Set(ids).size !== expectedCount) return false;

  for (const id of ids) {
    const p = playersMap.get(id);
    if (!p || !p.active) return false;
  }

  const partnerMap = getFixedPartnerMap(fixedPairs);
  if (match.mode === 'singles') {
    for (const id of ids) {
      if (partnerMap.has(id)) return false;
    }
    return true;
  }

  // Doubles: every fixed pair member in the match must be on the SAME team as their partner
  for (const team of [match.teamA, match.teamB]) {
    for (const id of team) {
      const partnerId = partnerMap.get(id);
      if (partnerId && !team.includes(partnerId)) {
        return false;
      }
    }
  }

  return true;
}

export function isMatchConflictFree(match: Match, busyPlayerIds: Set<string>): boolean {
  return getMatchPlayerIds(match).every((id) => !busyPlayerIds.has(id));
}

/**
 * Recalculates the upcoming queue from scratch without touching active courts.
 * First prioritizes matches using currently free players, then simulates subsequent rounds
 * so players can see upcoming matches ahead of time.
 */
export function recalculateQueue(
  state: SessionState,
  targetQueueSize?: number
): Match[] {
  const activePlayers = state.players.filter((p) => p.active);
  if (activePlayers.length < 2) return [];

  const desiredCount = targetQueueSize ?? Math.max(4, state.courts.length + 2);
  const courtModes: MatchMode[] =
    state.courts.length > 0 ? state.courts.map((c) => c.mode) : ['doubles'];

  // Clone players for simulation
  const simPlayers = new Map<string, Player>(
    activePlayers.map((p) => [p.id, { ...p }])
  );
  const simHistory: MatchHistoryEntry[] = [...state.history];
  const hasActiveCourts = state.courts.some((c) => c.currentMatch !== null);
  const activeFinishRound = state.roundCounter + 1;
  let simRound = hasActiveCourts ? activeFinishRound : state.roundCounter;

  const busyIds = getBusyPlayerIds(state.courts);
  const phase1ScheduledIds = new Set<string>();
  const queue: Match[] = [];

  // Phase 1: Schedule matches for currently free players first
  const freePoolIds = new Set(
    activePlayers.filter((p) => !busyIds.has(p.id)).map((p) => p.id)
  );

  // Determine mode order: prefer modes of empty courts first, then all court modes
  const emptyCourtModes = state.courts
    .filter((c) => !c.currentMatch)
    .map((c) => c.mode);
  const modeCycle =
    emptyCourtModes.length > 0
      ? [...emptyCourtModes, ...courtModes]
      : [...courtModes];

  let modeIdx = 0;

  while (queue.length < desiredCount && freePoolIds.size >= 2) {
    const mode = modeCycle[modeIdx % modeCycle.length];
    const freeCandidates = Array.from(freePoolIds)
      .map((id) => simPlayers.get(id)!)
      .filter(Boolean);

    const historyStats = buildHistoryStats(simHistory, state.courts);
    const match = buildBestMatch(freeCandidates, mode, state.fixedPairs, historyStats);
    if (!match) {
      // Try alternate mode if current mode didn't have enough eligible players
      const altMode: MatchMode = mode === 'doubles' ? 'singles' : 'doubles';
      if (courtModes.includes(altMode)) {
        const altMatch = buildBestMatch(
          freeCandidates,
          altMode,
          state.fixedPairs,
          historyStats
        );
        if (altMatch) {
          queue.push(altMatch);
          for (const id of getMatchPlayerIds(altMatch)) {
            freePoolIds.delete(id);
            phase1ScheduledIds.add(id);
          }
          applySimulatedMatch(simPlayers, simHistory, altMatch, ++simRound, busyIds);
          modeIdx++;
          continue;
        }
      }
      break;
    }

    queue.push(match);
    for (const id of getMatchPlayerIds(match)) {
      freePoolIds.delete(id);
      phase1ScheduledIds.add(id);
    }
    applySimulatedMatch(simPlayers, simHistory, match, ++simRound, busyIds);
    modeIdx++;
  }

  // Phase 2: Lookahead simulation using all active players (assuming courts will finish)
  // Advance stats for currently playing players as if their active games finished
  const simAfterActive = new Map<string, Player>(
    Array.from(simPlayers.entries()).map(([id, p]) => [id, { ...p }])
  );
  const activeSkipIds = new Set<string>([...busyIds, ...phase1ScheduledIds]);
  for (const court of state.courts) {
    if (court.currentMatch) {
      applySimulatedMatch(
        simAfterActive,
        simHistory,
        court.currentMatch,
        activeFinishRound,
        activeSkipIds
      );
    }
  }

  let safety = 0;
  while (queue.length < desiredCount && safety < desiredCount * 2) {
    safety++;
    const mode = courtModes[modeIdx % courtModes.length];
    const allCandidates = Array.from(simAfterActive.values());
    const historyStats = buildHistoryStats(simHistory);

    let match = buildBestMatch(allCandidates, mode, state.fixedPairs, historyStats);
    if (!match) {
      const altMode: MatchMode = mode === 'doubles' ? 'singles' : 'doubles';
      if (courtModes.includes(altMode)) {
        match = buildBestMatch(allCandidates, altMode, state.fixedPairs, historyStats);
      }
    }
    if (!match) break;

    queue.push(match);
    applySimulatedMatch(simAfterActive, simHistory, match, ++simRound);
    modeIdx++;
  }

  return queue;
}

function applySimulatedMatch(
  simPlayers: Map<string, Player>,
  simHistory: MatchHistoryEntry[],
  match: Match,
  roundNum: number,
  skipWaitIds?: Set<string>
): void {
  const inMatch = new Set(getMatchPlayerIds(match));
  for (const [id, p] of simPlayers.entries()) {
    if (inMatch.has(id)) {
      p.gamesPlayed += 1;
      p.consecutiveGames += 1;
      p.consecutiveWaits = 0;
      p.lastPlayedAt = roundNum;
    } else if (!skipWaitIds?.has(id)) {
      p.consecutiveWaits += 1;
      p.consecutiveGames = 0;
    }
  }
  simHistory.push({
    id: match.id,
    courtName: 'sim',
    mode: match.mode,
    teamA: match.teamA,
    teamB: match.teamB,
    finishedAt: Date.now(),
  });
}

function getMatchKey(m: Match): string {
  const tA = [...m.teamA].sort().join(',');
  const tB = [...m.teamB].sort().join(',');
  return `${m.mode}:${tA < tB ? `${tA}|${tB}` : `${tB}|${tA}`}`;
}

/**
 * Previews the next conflict-free queued match that would be assigned to the court.
 */
export function peekNextMatchForCourt(
  state: SessionState,
  courtId: string
): { match: Match; queueIndex: number } | null {
  const court = state.courts.find((c) => c.id === courtId);
  if (!court || court.currentMatch) return null;

  const busyIds = getBusyPlayerIds(state.courts, courtId);
  const playersMap = new Map(state.players.map((p) => [p.id, p]));

  for (let i = 0; i < state.queue.length; i++) {
    const candidate = state.queue[i];
    if (
      candidate.mode === court.mode &&
      isMatchValid(candidate, playersMap, state.fixedPairs) &&
      isMatchConflictFree(candidate, busyIds)
    ) {
      return { match: candidate, queueIndex: i };
    }
  }
  return null;
}

/**
 * Assigns the next conflict-free match from the queue to the target court.
 * If Queue #1 contains a player who is still busy on another court, it skips to
 * the first queued match where everyone is free!
 */
export function assignNextMatchToCourt(
  state: SessionState,
  courtId: string
): SessionState {
  const court = state.courts.find((c) => c.id === courtId);
  if (!court || court.currentMatch) return state;

  const busyIds = getBusyPlayerIds(state.courts, courtId);
  const playersMap = new Map(state.players.map((p) => [p.id, p]));

  // Find first valid & conflict-free match in queue matching court.mode
  let chosenIndex = -1;
  for (let i = 0; i < state.queue.length; i++) {
    const candidate = state.queue[i];
    if (
      candidate.mode === court.mode &&
      isMatchValid(candidate, playersMap, state.fixedPairs) &&
      isMatchConflictFree(candidate, busyIds)
    ) {
      chosenIndex = i;
      break;
    }
  }

  let chosenMatch: Match | null = null;
  let remainingQueue = [...state.queue];

  if (chosenIndex !== -1) {
    chosenMatch = {
      ...remainingQueue[chosenIndex],
      startedAt: Date.now(),
    };
    remainingQueue.splice(chosenIndex, 1);
  } else {
    // Fallback: compute a fresh match from currently free active players
    const freeCandidates = state.players.filter(
      (p) => p.active && !busyIds.has(p.id)
    );
    const historyStats = buildHistoryStats(state.history, state.courts);
    const fresh = buildBestMatch(
      freeCandidates,
      court.mode,
      state.fixedPairs,
      historyStats
    );
    if (fresh) {
      chosenMatch = { ...fresh, startedAt: Date.now() };
    }
  }

  if (!chosenMatch) {
    return state;
  }

  const nextCourts = state.courts.map((c) =>
    c.id === courtId ? { ...c, currentMatch: chosenMatch } : c
  );

  // Keep any still-valid queued matches that were skipped (so Queue #1 waiting for Player A stays at the top!),
  // then top up with recalculateQueue if needed.
  const newBusyIds = getBusyPlayerIds(nextCourts);
  const nextState: SessionState = {
    ...state,
    courts: nextCourts,
    queue: remainingQueue,
  };

  // If remainingQueue has fewer than desired matches, recalculate tail or full queue
  const targetSize = Math.max(4, nextCourts.length + 2);
  if (remainingQueue.length < targetSize) {
    // Preserve ONLY skipped front matches (ahead of chosenIndex) that are waiting for busy players,
    // never hoisting Phase 2 lookahead tail matches ahead of ready/free players.
    const skippedFront =
      chosenIndex > 0
        ? remainingQueue.slice(0, chosenIndex)
        : chosenIndex === -1
        ? remainingQueue.slice(0, 1)
        : [];
    const preserved = skippedFront.filter(
      (m) =>
        isMatchValid(m, playersMap, state.fixedPairs) &&
        (!isMatchConflictFree(m, newBusyIds) || m.mode !== court.mode)
    );
    const generated = recalculateQueue(nextState, targetSize);
    const seenKeys = new Set(preserved.map(getMatchKey));
    const merged = [...preserved];
    for (const gm of generated) {
      if (merged.length >= targetSize) break;
      const key = getMatchKey(gm);
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        merged.push(gm);
      }
    }
    return { ...nextState, queue: merged };
  }

  return nextState;
}

function preserveOrTopUpQueue(state: SessionState): Match[] {
  const playersMap = new Map(state.players.map((p) => [p.id, p]));
  const preserved = state.queue.filter((m) =>
    isMatchValid(m, playersMap, state.fixedPairs)
  );
  const targetSize = Math.max(4, state.courts.length + 2);

  if (preserved.length >= targetSize) {
    return preserved;
  }

  const generated = recalculateQueue(state, targetSize);
  const seenKeys = new Set(preserved.map(getMatchKey));
  const merged = [...preserved];
  for (const gm of generated) {
    if (merged.length >= targetSize) break;
    const key = getMatchKey(gm);
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      merged.push(gm);
    }
  }
  return merged;
}

/**
 * Finishes the current game on a specific court, updates stats & history,
 * clears the court, and preserves the announced queue (Sticky Queue).
 */
export function finishCourtGame(
  state: SessionState,
  courtId: string
): SessionState {
  const court = state.courts.find((c) => c.id === courtId);
  if (!court || !court.currentMatch) return state;

  const finishedMatch = court.currentMatch;
  const finishedIds = new Set(getMatchPlayerIds(finishedMatch));
  const otherBusyIds = getBusyPlayerIds(state.courts, courtId);
  const nextRound = state.roundCounter + 1;

  const updatedPlayers = state.players.map((p) => {
    if (finishedIds.has(p.id)) {
      return {
        ...p,
        gamesPlayed: p.gamesPlayed + 1,
        consecutiveGames: p.consecutiveGames + 1,
        consecutiveWaits: 0,
        lastPlayedAt: nextRound,
      };
    }
    if (p.active && !otherBusyIds.has(p.id)) {
      return {
        ...p,
        consecutiveWaits: p.consecutiveWaits + 1,
        consecutiveGames: 0,
      };
    }
    return p;
  });

  const newHistoryEntry: MatchHistoryEntry = {
    id: makeId('hist'),
    courtName: court.name,
    mode: finishedMatch.mode,
    teamA: finishedMatch.teamA,
    teamB: finishedMatch.teamB,
    finishedAt: Date.now(),
  };

  const clearedCourts = state.courts.map((c) =>
    c.id === courtId ? { ...c, currentMatch: null } : c
  );

  const afterFinish: SessionState = {
    ...state,
    players: updatedPlayers,
    courts: clearedCourts,
    history: [...state.history, newHistoryEntry],
    roundCounter: nextRound,
  };

  return {
    ...afterFinish,
    queue: preserveOrTopUpQueue(afterFinish),
  };
}

/**
 * Cancels the active match on a court without recording stats or history,
 * freeing the players and preserving valid announced queue entries.
 */
export function cancelCourtMatch(
  state: SessionState,
  courtId: string
): SessionState {
  const court = state.courts.find((c) => c.id === courtId);
  if (!court || !court.currentMatch) return state;

  const clearedCourts = state.courts.map((c) =>
    c.id === courtId ? { ...c, currentMatch: null } : c
  );

  const afterCancel: SessionState = {
    ...state,
    courts: clearedCourts,
  };

  return {
    ...afterCancel,
    queue: preserveOrTopUpQueue(afterCancel),
  };
}

/**
 * Manually assigns selected players to a specific empty court (e.g. player request),
 * calculates skillDiff, and recalculates the remaining queue cleanly.
 */
export function assignManualMatchToCourt(
  state: SessionState,
  courtId: string,
  teamA: string[],
  teamB: string[]
): SessionState {
  const court = state.courts.find((c) => c.id === courtId);
  if (!court || court.currentMatch) return state;

  const requiredPerTeam = court.mode === 'doubles' ? 2 : 1;
  if (teamA.length !== requiredPerTeam || teamB.length !== requiredPerTeam) {
    return state;
  }

  const allIds = [...teamA, ...teamB];
  if (new Set(allIds).size !== requiredPerTeam * 2) return state;

  const busyIds = getBusyPlayerIds(state.courts, courtId);
  const playerMap = new Map(state.players.map((p) => [p.id, p]));

  for (const id of allIds) {
    const p = playerMap.get(id);
    if (!p || !p.active || busyIds.has(id)) return state;
  }

  const skillA = teamA.reduce((sum, id) => sum + (playerMap.get(id)?.skill ?? 3), 0);
  const skillB = teamB.reduce((sum, id) => sum + (playerMap.get(id)?.skill ?? 3), 0);

  const manualMatch: Match = {
    id: makeId('match'),
    mode: court.mode,
    teamA: [...teamA],
    teamB: [...teamB],
    skillDiff: Math.abs(skillA - skillB),
    startedAt: Date.now(),
  };

  const nextCourts = state.courts.map((c) =>
    c.id === courtId ? { ...c, currentMatch: manualMatch } : c
  );

  const nextState: SessionState = {
    ...state,
    courts: nextCourts,
  };

  return {
    ...nextState,
    queue: recalculateQueue(nextState),
  };
}

export function getUniqueCourtName(
  desiredName: string,
  existingCourts: Court[]
): string {
  const base = desiredName.trim() || `คอร์ท ${existingCourts.length + 1}`;
  const existingSet = new Set(
    existingCourts.map((c) => c.name.trim().toLowerCase())
  );
  if (!existingSet.has(base.toLowerCase())) {
    return base;
  }
  let counter = 2;
  while (existingSet.has(`${base} (${counter})`.toLowerCase())) {
    counter++;
  }
  return `${base} (${counter})`;
}

export function createInitialSession(): SessionState {
  return {
    sessionName: 'ก๊วนแบดวันนี้',
    players: [],
    courts: [],
    fixedPairs: [],
    queue: [],
    history: [],
    roundCounter: 0,
  };
}
