import { SessionState } from '../types/badminton';
import { getMatchPlayerIds } from './matcherEngine';

export function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatExpiry(ts: number): string {
  return new Date(ts).toLocaleString('th-TH', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Generates a full public report (Players, Courts, Queue, History).
 * Strictly excludes all skill levels and skillDiffs.
 */
export function formatFullReport(state: SessionState): string {
  const nameMap = new Map(state.players.map((p) => [p.id, p.name]));
  const getName = (id: string) => nameMap.get(id) ?? '?';

  const playingCourtMap = new Map<string, string>();
  for (const court of state.courts) {
    if (court.currentMatch) {
      for (const id of getMatchPlayerIds(court.currentMatch)) {
        playingCourtMap.set(id, court.name);
      }
    }
  }

  const lines: string[] = [
    `🏸 รายงานก๊วน: ${state.sessionName}`,
    `เวลาส่งออก: ${formatTime(Date.now())}`,
    '',
  ];

  // 1. สมาชิก (ห้ามใส่ level)
  lines.push(`👥 สมาชิกทั้งหมด (${state.players.length} คน):`);
  if (state.players.length === 0) {
    lines.push('• ยังไม่มีสมาชิก');
  } else {
    state.players.forEach((p, idx) => {
      const inCourt = playingCourtMap.get(p.id);
      const status = inCourt ? `กำลังเล่น ${inCourt}` : p.active ? 'ว่าง' : 'พัก';
      lines.push(`${idx + 1}. ${p.name} — เล่น ${p.gamesPlayed} เกม (${status})`);
    });
  }

  // 2. สนาม
  lines.push('', `📍 สนาม (${state.courts.length} คอร์ท):`);
  if (state.courts.length === 0) {
    lines.push('• ยังไม่มีสนาม');
  } else {
    for (const court of state.courts) {
      const modeLabel = court.mode === 'doubles' ? 'คู่' : 'เดี่ยว';
      if (court.currentMatch) {
        const tA = court.currentMatch.teamA.map(getName).join(' + ');
        const tB = court.currentMatch.teamB.map(getName).join(' + ');
        lines.push(`• ${court.name} (${modeLabel}): ${tA} vs ${tB}`);
      } else {
        lines.push(`• ${court.name} (${modeLabel}): ว่าง`);
      }
    }
  }

  // 3. คิวถัดไป
  lines.push('', `⏳ คิวถัดไป (${state.queue.length} คู่):`);
  if (state.queue.length === 0) {
    lines.push('• ไม่มีคิวรอ');
  } else {
    state.queue.forEach((m, idx) => {
      const tA = m.teamA.map(getName).join(' + ');
      const tB = m.teamB.map(getName).join(' + ');
      const modeLabel = m.mode === 'doubles' ? 'คู่' : 'เดี่ยว';
      lines.push(`${idx + 1}. (${modeLabel}) ${tA} vs ${tB}`);
    });
  }

  // 4. ประวัติการเล่น
  lines.push('', `📜 ประวัติเกมที่จบแล้ว (${state.history.length} เกม):`);
  if (state.history.length === 0) {
    lines.push('• ยังไม่มีเกมที่จบ');
  } else {
    state.history.forEach((h, idx) => {
      const tA = h.teamA.map(getName).join(' + ');
      const tB = h.teamB.map(getName).join(' + ');
      lines.push(
        `${idx + 1}. [${h.courtName}] ${tA} vs ${tB} (${formatTime(h.finishedAt)})`
      );
    });
  }

  return lines.join('\n');
}
