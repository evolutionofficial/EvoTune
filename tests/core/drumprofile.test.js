import { describe, it, expect } from 'vitest';
import { TABLE, SIZES, TONES, nominal, pitchAt, recommend, anchorFrom, classOf } from '../../src/core/drumprofile.js';

const cents = (a, b) => Math.abs(1200 * Math.log2(a / b));

describe('nominal', () => {
  it('returns the published row at a known size', () => {
    expect(nominal('rack', 12).map(Math.round)).toEqual([95, 115, 140]);
    expect(nominal('snare', 14).map(Math.round)).toEqual([175, 200, 225]);
    expect(nominal('floor', 16).map(Math.round)).toEqual([65, 80, 100]);
  });
  it('lands between two known sizes', () => {
    const n = nominal('rack', 11)[1];
    expect(n).toBeGreaterThan(115);
    expect(n).toBeLessThan(140);
  });
  it('gets lower for bigger drums and higher for smaller ones, at every size on offer', () => {
    for (const [id, s] of Object.entries(SIZES)) {
      let prev = Infinity;
      for (let d = s.min; d <= s.max; d++) {
        const m = nominal(classOf(id), d)[1];
        expect(m).toBeLessThan(prev);
        prev = m;
      }
    }
  });
  it('scales with 1/diameter outside the table (a 24" kick from the 22" row)', () => {
    expect(nominal('kick', 24)[1]).toBeCloseTo(60 * 22 / 24, 6);
  });
  it('the 1/diameter rule from the nearest published size stays within about a semitone (110 cents)', () => {
    for (const cls of ['rack', 'floor']) {
      const rows = TABLE[cls];
      for (let k = 0; k < rows.length - 1; k++) {
        expect(cents(rows[k][2] * rows[k][0] / rows[k + 1][0], rows[k + 1][2])).toBeLessThan(110);
      }
    }
  });
});

describe('pitchAt', () => {
  it('Low, Medium and High follow the table and are in order', () => {
    const lo = pitchAt('rack', 12, -1), md = pitchAt('rack', 12, 0), hi = pitchAt('rack', 12, 1);
    expect([lo, md, hi].map(Math.round)).toEqual([95, 115, 140]);
  });
  it('blends smoothly and is clamped', () => {
    expect(pitchAt('snare', 14, 0.5)).toBeGreaterThan(200);
    expect(pitchAt('snare', 14, 0.5)).toBeLessThan(225);
    expect(pitchAt('snare', 14, 5)).toBeCloseTo(225, 6);
    expect(pitchAt('snare', 14, -5)).toBeCloseTo(175, 6);
  });
  it('an anchor moves the Medium to the measured pitch and keeps the relations between tones', () => {
    expect(pitchAt('rack', 12, 0, 120)).toBeCloseTo(120, 6);
    const ratio = pitchAt('rack', 12, 1) / pitchAt('rack', 12, 0);
    expect(pitchAt('rack', 12, 1, 120) / 120).toBeCloseTo(ratio, 9);
  });
});

describe('recommend', () => {
  it('every tone gives sane notes: low < medium < high for toms, and lug readings above the centre pitch', () => {
    for (const t of TONES) for (const id of Object.keys(SIZES)) {
      const r = recommend(id, SIZES[id].def, t.id);
      expect(r.fund).toBeGreaterThan(30);
      expect(r.fund).toBeLessThan(300);
      expect(r.top).toBeGreaterThan(r.fund);
      expect(r.bottom).toBeGreaterThan(r.top * 0.99);
    }
  });
  it('Rock tunes the toms and kick lower than Jazz, and the snare higher', () => {
    const rock = (id) => recommend(id, SIZES[id].def, 'rock').fund, jazz = (id) => recommend(id, SIZES[id].def, 'jazz').fund;
    expect(rock('tom2')).toBeLessThan(jazz('tom2'));
    expect(rock('floor')).toBeLessThan(jazz('floor'));
    expect(rock('kick')).toBeLessThan(jazz('kick'));
    expect(rock('snare')).toBeGreaterThan(jazz('snare'));
  });
  it('Pop on a 12" tom is the published Medium', () => {
    expect(Math.round(recommend('tom2', 12, 'pop').fund)).toBe(115);
  });
  it('a bigger tom gets a lower target for the same style', () => {
    expect(recommend('tom1', 13, 'rock').fund).toBeLessThan(recommend('tom1', 10, 'rock').fund);
  });
  it('an unknown tone falls back to Pop', () => {
    expect(recommend('snare', 14, 'nope').fund).toBeCloseTo(200, 6);
  });
});

describe('anchorFrom', () => {
  it('accepts a measured pitch near the expected one and drops an absurd one', () => {
    expect(anchorFrom('rack', 12, 120)).toBe(120);
    expect(anchorFrom('rack', 12, 40)).toBe(0);
    expect(anchorFrom('rack', 12, 900)).toBe(0);
  });
});
