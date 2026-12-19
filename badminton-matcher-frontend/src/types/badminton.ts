export type MatchMode = 'doubles' | 'singles';

export type SkillLevel = 1 | 2 | 3 | 4 | 5;

export interface Player {
  id: string;
  name: string;
  skill: SkillLevel;
  active: boolean;
  gamesPlayed: number;
  consecutiveGames: number;
  consecutiveWaits: number;
  lastPlayedAt: number;
}

export interface FixedPair {
  id: string;
  playerAId: string;
  playerBId: string;
}

export interface Match {
  id: string;
  mode: MatchMode;
  teamA: string[];
  teamB: string[];
  skillDiff: number;
  startedAt?: number;
}

export interface Court {
  id: string;
  name: string;
  mode: MatchMode;
  currentMatch: Match | null;
}

export interface MatchHistoryEntry {
  id: string;
  courtName: string;
  mode: MatchMode;
  teamA: string[];
  teamB: string[];
  finishedAt: number;
}

export interface SessionState {
  sessionName: string;
  players: Player[];
  courts: Court[];
  fixedPairs: FixedPair[];
  queue: Match[];
  history: MatchHistoryEntry[];
  roundCounter: number;
}

export interface RoomMeta {
  roomId: string;
  hostToken: string;
  updatedAt: number;
  expiresAt: number;
}

export interface RoomSnapshot {
  roomId: string;
  isHost?: boolean;
  state: SessionState;
  updatedAt: number;
  expiresAt: number;
}

export interface StoredHostRoom {
  roomId: string;
  hostToken: string;
  sessionName: string;
  expiresAt: number;
}
