import { STORAGE_KEYS } from '../constants/badmintonConstants';
import { StoredHostRoom } from '../types/badminton';

function readAllHostRooms(): Record<string, StoredHostRoom> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.HOST_TOKENS);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, StoredHostRoom>;
    const now = Date.now();
    const cleaned: Record<string, StoredHostRoom> = {};
    let changed = false;

    for (const [id, entry] of Object.entries(parsed)) {
      if (
        entry &&
        typeof entry.roomId === 'string' &&
        typeof entry.hostToken === 'string' &&
        typeof entry.expiresAt === 'number' &&
        now < entry.expiresAt
      ) {
        cleaned[id.toUpperCase()] = entry;
      } else {
        changed = true;
      }
    }

    if (changed) {
      localStorage.setItem(STORAGE_KEYS.HOST_TOKENS, JSON.stringify(cleaned));
    }
    return cleaned;
  } catch {
    try {
      localStorage.removeItem(STORAGE_KEYS.HOST_TOKENS);
    } catch {
      // ignore storage errors in restricted environments
    }
    return {};
  }
}

export function getHostTokenForRoom(roomId: string): string | null {
  const all = readAllHostRooms();
  return all[roomId.toUpperCase()]?.hostToken ?? null;
}

export function listStoredHostRooms(): StoredHostRoom[] {
  return Object.values(readAllHostRooms()).sort(
    (a, b) => b.expiresAt - a.expiresAt
  );
}

export function saveHostRoom(entry: StoredHostRoom): void {
  try {
    const all = readAllHostRooms();
    all[entry.roomId.toUpperCase()] = {
      ...entry,
      roomId: entry.roomId.toUpperCase(),
    };
    localStorage.setItem(STORAGE_KEYS.HOST_TOKENS, JSON.stringify(all));
  } catch {
    // ignore storage errors
  }
}

export function removeHostRoom(roomId: string): void {
  try {
    const all = readAllHostRooms();
    delete all[roomId.toUpperCase()];
    localStorage.setItem(STORAGE_KEYS.HOST_TOKENS, JSON.stringify(all));
  } catch {
    // ignore
  }
}
