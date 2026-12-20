export interface ParsedLinePlayer {
  id: string;
  name: string;
  rawLine: string;
  note?: string;
}

const NUMBERED_LINE_REGEX = /^\s*\d{1,3}(?:\uFE0F?\u20E3\s*|\s*(?:[.)\-:]\s*|\s+))(.*)$/;
const EMPTY_NUMBERED_LINE_REGEX = /^\s*\d{1,3}(?:\uFE0F?\u20E3|\s*[.)\-:]?)\s*$/;
const URL_REGEX = /https?:\/\/\S+/i;
const TIME_RANGE_REGEX =
  /^\s*\d{1,2}[:.]\d{2}(?:\s*[-–—]\s*\d{1,2}[:.]\d{2}|\s*(?:น\.?|am|pm)(?=\s|$)|\s*$)/i;

function stripEmojis(str: string): string {
  return str.replace(/\p{Extended_Pictographic}|\uFE0F|\u200D|\u20E3/gu, '');
}

function cleanPlayerName(rawContent: string): { name: string; note?: string } {
  const withoutEmoji = stripEmojis(rawContent).trim();
  if (!withoutEmoji) return { name: '' };

  // Remove parenthetical notes like (+-), (เพื่อน), (+1), including leading tags like "(เพื่อน) บอย"
  const withoutParens = withoutEmoji
    .replace(/\([^)]*\)|\[[^\]]*\]|（[^）]*）/g, ' ')
    .split(/[([（]/)[0]
    .trim();

  // Strip leading bullet/status symbols and trailing status symbols like ++—, +-, --, ++, ~, !, ?, .
  const cleaned = withoutParens
    .replace(/^[+\-–—~!?.,/\\|*•·]+\s*/g, '')
    .replace(/[+\-–—~!?.,/\\|]+$/g, '')
    .trim();

  // If multiple whitespace-separated tokens remain and the first token is a name
  // followed by a note (e.g. "พุ่ม เจ็บไหล่งับ"), check if there is trailing Thai/English note
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  let name = cleaned;

  // Heuristic: if original had parenthetical or emoji or >1 token where token 1 is a single word
  // Keep 1st token as name if there were notes/symbols, or keep 2 short tokens if no note markers (e.g. "พี่ ตะวัน")
  if (tokens.length > 1) {
    const first = tokens[0];
    // Common Thai prefixes that belong with the next word
    const thaiPrefixes = new Set(['พี่', 'น้อง', 'คุณ', 'ครู', 'โค้ช', 'หมอ', 'อ.', 'ป้า', 'ลุง', 'น้า', 'อา']);
    if (thaiPrefixes.has(first) && tokens.length >= 2) {
      name = `${tokens[0]} ${tokens[1]}`.replace(/[+\-–—~!?.,/\\|]+$/g, '').trim();
    } else {
      name = first.replace(/[+\-–—~!?.,/\\|]+$/g, '').trim();
    }
  }

  const note =
    rawContent.trim() !== name ? rawContent.trim() : undefined;

  return { name, note };
}

/**
 * Parses a LINE badminton sign-up message into candidate player names.
 * - Prefers numbered lines (e.g. "1. พุ่ม (+-) เจ็บไหล่งับ🥹", "6.พท", "13 Johnny")
 * - Skips headers, URLs, time ranges, and empty numbered slots ("15.", "16.")
 * - Falls back to plain newline/comma-separated names if no numbered lines are found
 */
export function parseLineSignupText(text: string): ParsedLinePlayer[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const numberedResults: ParsedLinePlayer[] = [];
  let foundAnyNumberedLine = false;

  lines.forEach((line, idx) => {
    if (URL_REGEX.test(line) || TIME_RANGE_REGEX.test(line)) {
      return;
    }

    if (EMPTY_NUMBERED_LINE_REGEX.test(line)) {
      foundAnyNumberedLine = true;
      return;
    }

    const match = line.match(NUMBERED_LINE_REGEX);
    if (match) {
      foundAnyNumberedLine = true;
      const content = match[1].trim();
      if (!content || URL_REGEX.test(content)) return;

      const { name, note } = cleanPlayerName(content);
      if (name) {
        numberedResults.push({
          id: `imp_${idx}_${Math.random().toString(36).slice(2, 6)}`,
          name,
          rawLine: line,
          note,
        });
      }
    }
  });

  if (foundAnyNumberedLine) {
    return numberedResults;
  }

  // Fallback: plain list (comma or newline separated)
  const plainResults: ParsedLinePlayer[] = [];
  lines.forEach((line, idx) => {
    if (URL_REGEX.test(line) || TIME_RANGE_REGEX.test(line)) return;
    const parts = line
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    parts.forEach((part, pIdx) => {
      const { name, note } = cleanPlayerName(part);
      if (name) {
        plainResults.push({
          id: `imp_${idx}_${pIdx}_${Math.random().toString(36).slice(2, 6)}`,
          name,
          rawLine: part,
          note,
        });
      }
    });
  });

  return plainResults;
}
