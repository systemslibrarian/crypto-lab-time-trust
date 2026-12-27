import { describe, expect, it } from 'vitest';

import fixture from '../../python/fixtures/scenes.json';
import { LEAST, carelessAnswers, createWhoseClockGame, drawScene, onPaper, runCheck, type Scene } from './whose-clock-accepts';

/** Checks with answers worked out by hand. The Python kit reproduces the same file. */
const scenes = fixture.scenes as unknown as { why: string; scene: Scene; accepted: boolean[] }[];

/** A student's program, written again here from the rules of the game. */
const judge = ({ true_time, checks }: Scene, withSkew = true): boolean[] => checks.map((check) => {
  const clock = true_time + (withSkew ? check.clock_skew : 0);
  if (check.kind === 'certificate') return clock >= check.not_before && clock <= check.not_after;
  if (check.kind === 'jwt') return clock >= check.nbf - check.leeway && clock < check.exp + check.leeway;
  return Math.abs(Math.floor((true_time + check.phone_skew) / 30) - Math.floor(clock / 30)) <= check.tolerance;
});

describe('Whose clock accepts Challenge', () => {
  it('reproduces every check that was worked out by hand, with the real verifiers', async () => {
    expect(scenes).toHaveLength(3);
    for (const { why, scene, accepted } of scenes) {
      const outcomes = await Promise.all(scene.checks.map((check) => runCheck(scene.true_time, check)));
      expect(outcomes.map((one) => one.answer), why).toEqual(accepted);
      expect(onPaper(scene), why).toEqual(accepted);
    }
  });

  it('gives the program the times and nothing about the outcome', async () => {
    const { scene } = scenes[0]!;
    expect(await createWhoseClockGame(scene).oracles.info!(null)).toEqual(scene);
  });

  it('is won in fresh games with the clock of each verifier, and never with the true time', async () => {
    for (let trial = 0; trial < 20; trial += 1) {
      const scene = drawScene();
      const game = createWhoseClockGame(scene);
      const info = await game.oracles.info!(null) as unknown as Scene;
      expect(await game.finish(game.parseResult(judge(info)))).toMatchObject({ won: true, title: 'All 8 predictions are right' });
      const careless = createWhoseClockGame(scene);
      const lost = await careless.finish(careless.parseResult(judge(info, false)));
      expect(lost.won).toBe(false);
      expect(lost.detail).toMatch(/^Your program predicted that the verifier (accepts|refuses)\. The verifier’s clock shows \d+ s\./);
    }
  });

  it('draws all three kinds, and all four careless rules fail every time', () => {
    const lists = new Set<string>();
    for (let draw = 0; draw < 1500; draw += 1) {
      const scene = drawScene();
      const right = onPaper(scene);
      const yes = right.filter(Boolean).length;
      expect(yes >= LEAST && right.length - yes >= LEAST).toBe(true);
      expect(['certificate', 'jwt', 'totp'].map((kind) => scene.checks.filter((check) => check.kind === kind).length)).toEqual([2, 3, 3]);
      expect(scene.checks.every((check) => check.clock_skew !== 0)).toBe(true);
      for (const [rule, answers] of Object.entries(carelessAnswers(scene))) expect(answers, rule).not.toEqual(right);
      lists.add(right.join());
    }
    expect(lists.size).toBeGreaterThan(200);
  });

  it('says what the clock showed, and what a right clock would have decided', async () => {
    const [edge] = scenes;
    const first = await runCheck(edge!.scene.true_time, edge!.scene.checks[0]!);
    expect(first).toMatchObject({
      why: 'The verifier’s clock shows 36060 s. The certificate is valid from 20000 s to 36060 s, both included.',
      evidence: { verifier_clock: 36060, signature_ok: true, a_right_clock_would_accept: true },
    });
    const late = await runCheck(36000, { name: 'C1', kind: 'totp', clock_skew: 90, tolerance: 1, phone_skew: 0 });
    expect(late).toMatchObject({ answer: false, evidence: { a_right_clock_would_accept: true } });
    expect(late.why).toContain('That is time step 1203, and the phone made its code in time step 1200. The tolerance is 1.');
  });
});
