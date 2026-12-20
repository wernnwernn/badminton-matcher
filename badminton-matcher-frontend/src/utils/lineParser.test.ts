import { describe, expect, it } from 'vitest';
import { parseLineSignupText } from './lineParser';

describe('parseLineSignupText', () => {
  it('parses real Thai LINE badminton sign-up message accurately', () => {
    const sample = `🏸ลงชื่อตีแบดวันอาทิตย์ที่ 20 ธค ค้าบบ
📍คอดมาม่า
https://maps.app.goo.gl/FR7noRRYUa52vNr97?g_st=ipc
คอดแรก 18.00-20.00

1.  พุ่ม (+-) เจ็บไหล่งับ🥹
2.  เหวิน
3.  พี่ตะวัน
4.  ไอซ
5.  นพ
6.พท
7.ดัม
8.  Judy
9.  คีย์
10.  บูม
11.  แสนดี
12.  เจม
13 Johnny 
14.  ทาโร่++—
15.
16.`;

    const parsed = parseLineSignupText(sample);
    expect(parsed.map((p) => p.name)).toEqual([
      'พุ่ม',
      'เหวิน',
      'พี่ตะวัน',
      'ไอซ',
      'นพ',
      'พท',
      'ดัม',
      'Judy',
      'คีย์',
      'บูม',
      'แสนดี',
      'เจม',
      'Johnny',
      'ทาโร่',
    ]);
    expect(parsed[0].note).toContain('เจ็บไหล่');
  });

  it('supports plain newline/comma lists when no numbers are present', () => {
    const parsed = parseLineSignupText('เอ, บี\nซี');
    expect(parsed.map((p) => p.name)).toEqual(['เอ', 'บี', 'ซี']);
  });

  it('handles leading parenthetical tags, leading bullets, Thai prefixes, keycap numbers, and single time lines', () => {
    const sample = `🏸ก๊วนแบดเย็นนี้
18.00 น.
19:30น.
1. (เพื่อน) บอย
2. [มาช้า] พี่ตะวัน
3. - พุ่ม
4. * ไอซ์
5️⃣ โค้ช บอย
6. อ. สมชาย
7. เอ (เพื่อน
8. -
9. (ว่าง)`;

    const parsed = parseLineSignupText(sample);
    expect(parsed.map((p) => p.name)).toEqual([
      'บอย',
      'พี่ตะวัน',
      'พุ่ม',
      'ไอซ์',
      'โค้ช บอย',
      'อ. สมชาย',
      'เอ',
    ]);
  });

  it('returns empty array for empty or whitespace-only input', () => {
    expect(parseLineSignupText('')).toEqual([]);
    expect(parseLineSignupText('   \n\t  ')).toEqual([]);
  });
});
