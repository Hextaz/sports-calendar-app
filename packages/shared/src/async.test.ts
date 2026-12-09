import { describe, expect, it } from 'vitest';
import { latestGuard, shareInFlight } from './async.ts';

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('shareInFlight', () => {
  it('two calls for the same key while it loads get the same answer, with one request', async () => {
    const calls: string[] = [];
    const d = deferred<string[]>();
    const load = shareInFlight((key: string) => {
      calls.push(key);
      return d.promise;
    });
    const a = load('psg');
    const b = load('psg');
    d.resolve(['football-fl1', 'football-cl']);
    expect(await a).toEqual(['football-fl1', 'football-cl']);
    expect(await b).toEqual(['football-fl1', 'football-cl']);
    expect(calls).toEqual(['psg']);
  });

  it('a failure reaches every caller, and the next call tries again', async () => {
    let n = 0;
    const load = shareInFlight(async (key: string) => {
      n++;
      if (n === 1) throw new Error('503');
      return `${key}-ok`;
    });
    const [a, b] = await Promise.allSettled([load('kc'), load('kc')]);
    expect(a.status).toBe('rejected');
    expect(b.status).toBe('rejected');
    expect(await load('kc')).toBe('kc-ok');
    expect(n).toBe(2);
  });

  it('different keys load separately', async () => {
    const calls: string[] = [];
    const load = shareInFlight(async (key: string) => {
      calls.push(key);
      return key;
    });
    expect(await Promise.all([load('a'), load('b')])).toEqual(['a', 'b']);
    expect(calls).toEqual(['a', 'b']);
  });
});

describe('latestGuard', () => {
  it('only the latest request is still current (FLT-18: a slow answer to an old query is dropped)', () => {
    const begin = latestGuard();
    const first = begin();
    expect(first()).toBe(true);
    const second = begin();
    expect(first()).toBe(false);
    expect(second()).toBe(true);
  });
});
