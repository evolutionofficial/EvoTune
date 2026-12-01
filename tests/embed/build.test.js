import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
describe('embeddable tuner (tools/build-embed.mjs)', () => {
  execFileSync('node', ['tools/build-embed.mjs']);
  const js = readFileSync('dist/embed/tune.js', 'utf8');
  it('is one script that only exposes EvoTuneEmbed and does not run until mount()', () => {
    expect(js).toContain('window.EvoTuneEmbed=EvoTuneEmbed');
    expect(() => new Function(js)).not.toThrow();                       /* valid script */
    expect(js).toContain('function __tuneInit()');
  });
  it('carries the Vocal screen: Possible Key, chord chart, sheets', () => { for (const id of ['tnName', 'tnDo', 'tnPiano', 'tnK', 'tnW']) expect(js).toContain('id=\\"' + id + '\\"'); });
  it('carries no host-app code: no app shell, auth or settings', () => { expect(js).not.toContain('initAuth'); expect(js).not.toContain('function settingsRender()'); });
  it('css is the tuner stylesheet', () => { expect(readFileSync('dist/embed/tune.css', 'utf8')).toContain('#tnModes'); });
});
