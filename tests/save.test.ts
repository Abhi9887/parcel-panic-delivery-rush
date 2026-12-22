import { describe, expect, it } from 'vitest';
import { defaultSave, loadSave, parseSave, recordLevel, writeSave, SAVE_KEY, type KV } from '../src/systems/save';

const memKV = (): KV => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
};

describe('save system', () => {
  it('round-trips through storage', () => {
    const kv = memKV();
    const d = defaultSave();
    recordLevel(d, 1, 3, 1200);
    d.settings.music = false;
    writeSave(kv, d);
    const back = loadSave(kv);
    expect(back.unlocked).toBe(2);
    expect(back.stars[0]).toBe(3);
    expect(back.best[0]).toBe(1200);
    expect(back.settings.music).toBe(false);
  });
  it('never lowers stars or best score, and a loss does not unlock', () => {
    const d = defaultSave();
    recordLevel(d, 1, 3, 1000);
    expect(recordLevel(d, 1, 1, 500).newBest).toBe(false);
    expect(d.stars[0]).toBe(3);
    expect(d.best[0]).toBe(1000);
    recordLevel(d, 2, 0, 300);
    expect(d.unlocked).toBe(2);
  });
  it('survives corrupt or hostile data', () => {
    expect(parseSave('{not json')).toEqual(defaultSave());
    const p = parseSave(JSON.stringify({ unlocked: 999, stars: [7, -2, 'x'], endlessBest: 'lots', settings: { sound: false } }));
    expect(p.unlocked).toBe(20);
    expect(p.stars.slice(0, 3)).toEqual([3, 0, 0]);
    expect(p.endlessBest).toBe(0);
    expect(p.settings.sound).toBe(false);
    const kv = memKV();
    kv.setItem(SAVE_KEY, 'null');
    expect(loadSave(kv).unlocked).toBe(1);
  });
  it('ignores storage that throws', () => {
    const bad: KV = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    expect(loadSave(bad).unlocked).toBe(1);
    expect(() => writeSave(bad, defaultSave())).not.toThrow();
  });
});
