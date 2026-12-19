import { MatchMode, SkillLevel } from '../types/badminton';

export const DEFAULT_COURT_MODE: MatchMode = 'doubles';

export const SKILL_LABELS: Record<SkillLevel, string> = {
  1: 'มือใหม่ (1)',
  2: 'กลางอ่อน (2)',
  3: 'กลาง (3)',
  4: 'กลางแข็ง (4)',
  5: 'แข็ง (5)',
};

export const STORAGE_KEYS = {
  HOST_TOKENS: 'badminton_host_tokens_v1',
} as const;
