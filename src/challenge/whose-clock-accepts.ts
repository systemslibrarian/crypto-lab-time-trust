/**
 * Challenge game: say which wrong clocks still accept.
 *
 * Every game has one true time and eight checks of genuine credentials: certificates, JWTs and TOTP
 * codes. Every verifier has its own clock, which is fast or slow. The student predicts which checks
 * accept. Then the lab makes each credential and checks it with its real verifiers.
 */
import type { StudentGame } from 'crypto-lab-hidden-bit/experiments';

import { decide } from '../core/decision';
import { generateKeyPair } from '../crypto/ed25519';
import { signJwt, verifyJwt } from '../jwt/jwt';
import { hotp } from '../otp/hotp';
import { TOTP_STEP_SEC, totp, totpCounter, verifyTotp } from '../otp/totp';
import { DEMO_EPOCH_MS } from '../time/clock';
import { createCertificate, parseCertificate, verifyCertSignature } from '../x509/cert';
import { validityChecks } from '../x509/validity';
import { createScenarioGame, randomBelow, shuffled, yesOrNo, type Outcome } from './scenario-game';

/** 12:00:00 UTC on 15 July 2026. All times of a game are whole seconds after it. */
const START = DEMO_EPOCH_MS / 1000;
const KINDS = ['certificate', 'certificate', 'jwt', 'jwt', 'jwt', 'totp', 'totp', 'totp'] as const;
export const LEAST = 2;

interface Common { readonly name: string; readonly clock_skew: number }
export interface CertificateCheck extends Common { readonly kind: 'certificate'; readonly not_before: number; readonly not_after: number }
export interface JwtCheck extends Common { readonly kind: 'jwt'; readonly leeway: number; readonly nbf: number; readonly exp: number }
export interface TotpCheck extends Common { readonly kind: 'totp'; readonly tolerance: number; readonly phone_skew: number }
export type Check = CertificateCheck | JwtCheck | TotpCheck;
export interface Scene { readonly true_time: number; readonly checks: readonly Check[] }

export const rules = yesOrNo({
  exercise: 'whose-clock-accepts',
  noun: 'check',
  shape: 'True if the verifier accepts, False if it refuses.',
  yes: 'that the verifier accepts',
  no: 'that the verifier refuses',
});

/** Work the answers out from the public facts. The three options are careless ways to do it. */
export function onPaper(scene: Scene, { skew = 1, leeway = true, wholeSteps = true } = {}): boolean[] {
  return scene.checks.map((check) => {
    const clock = scene.true_time + skew * check.clock_skew;
    if (check.kind === 'certificate') return check.not_before <= clock && clock <= check.not_after;
    if (check.kind === 'jwt') {
      const extra = leeway ? check.leeway : 0;
      return check.nbf - extra <= clock && clock < check.exp + extra;
    }
    const phone = scene.true_time + check.phone_skew;
    const step = (time: number) => (wholeSteps ? Math.floor(time / TOTP_STEP_SEC) : time / TOTP_STEP_SEC);
    return Math.abs(step(phone) - step(clock)) <= check.tolerance;
  });
}

/** Every careless rule must be wrong for at least one check of every game. */
export const carelessAnswers = (scene: Scene): Record<string, boolean[]> => ({
  usesTheTrueTime: onPaper(scene, { skew: 0 }),
  turnsTheSkewAround: onPaper(scene, { skew: -1 }),
  forgetsTheLeeway: onPaper(scene, { leeway: false }),
  comparesSeconds: onPaper(scene, { wholeSteps: false }),
});

/* ---------- Drawing the checks ---------- */

const between = (low: number, high: number, step = 1): number => low + step * randomBelow(Math.floor((high - low) / step) + 1);
function skewUpTo(limit: number): number {
  for (;;) {
    const skew = between(-limit, limit, 5);
    if (skew !== 0) return skew;
  }
}
/** Seconds to the edge of the valid time. One check in four stands exactly on the edge or next to it. */
const gap = (nearest: 0 | 1): number => (randomBelow(4) === 0 ? nearest : between(1, 120));

function drawCertificate(name: string, trueTime: number, accepted: boolean): CertificateCheck {
  const clock_skew = skewUpTo(300);
  const clock = trueTime + clock_skew;
  const length = between(7200, 28800, 60);
  const not_after = randomBelow(2) === 1 ? (accepted ? clock + gap(0) : clock - gap(1)) : (accepted ? clock - gap(0) : clock + gap(1)) + length;
  return { name, kind: 'certificate', clock_skew, not_before: not_after - length, not_after };
}

function drawJwt(name: string, trueTime: number, accepted: boolean): JwtCheck {
  const clock_skew = skewUpTo(300);
  const leeway = between(0, 120, 15);
  const length = between(900, 3600, 60);
  const clock = trueTime + clock_skew;
  const nbf = randomBelow(2) === 1
    ? clock - leeway + (accepted ? gap(1) : -gap(0)) - length
    : clock + leeway + (accepted ? -gap(0) : gap(1));
  return { name, kind: 'jwt', clock_skew, leeway, nbf, exp: nbf + length };
}

function drawTotp(name: string, trueTime: number, accepted: boolean): TotpCheck {
  for (;;) {
    const check: TotpCheck = { name, kind: 'totp', clock_skew: skewUpTo(120), tolerance: randomBelow(3), phone_skew: between(-120, 120, 5) };
    const nearTheLimit = Math.abs(Math.abs(check.phone_skew - check.clock_skew) - TOTP_STEP_SEC * check.tolerance) <= TOTP_STEP_SEC;
    if (nearTheLimit && onPaper({ true_time: trueTime, checks: [check] })[0] === accepted) return check;
  }
}
const DRAW = { certificate: drawCertificate, jwt: drawJwt, totp: drawTotp };

/** Draw the answers first, then checks that have them and in which every careless rule is wrong. */
export function drawScene(): Scene {
  const kinds = shuffled(KINDS);
  let answers: boolean[];
  let accepted: number;
  do {
    answers = kinds.map(() => randomBelow(2) === 1);
    accepted = answers.filter(Boolean).length;
    // Without an accepted JWT and an accepted TOTP code, two of the careless rules could be right.
  } while (accepted < LEAST || kinds.length - accepted < LEAST || !['jwt', 'totp'].every((kind) => kinds.some((one, place) => one === kind && answers[place])));
  for (;;) {
    const true_time = between(36000, 72000);
    const scene = { true_time, checks: kinds.map((kind, place) => DRAW[kind](`C${place + 1}`, true_time, answers[place]!)) };
    if (!Object.values(carelessAnswers(scene)).some((careless) => careless.every((one, place) => one === answers[place]))) return scene;
  }
}

/* ---------- Running it ---------- */

/** A key for which the phone's code is different from every other code that the verifier compares. */
async function freshTotpKey(steps: ReadonlySet<number>): Promise<Uint8Array> {
  for (;;) {
    const key = crypto.getRandomValues(new Uint8Array(20));
    if (new Set(await Promise.all([...steps].map((step) => hotp(key, step)))).size === steps.size) return key;
  }
}

/** Make the credential once and return the verifier's decision for any clock. */
async function makeCredential(trueTime: number, check: Check): Promise<(clock: number) => Promise<{ accepted: boolean; signature_ok?: boolean }>> {
  if (check.kind === 'certificate') {
    const certificate = parseCertificate(createCertificate({
      serial: 1, issuerCN: 'Challenge', subjectCN: 'Challenge',
      notBeforeMs: (START + check.not_before) * 1000, notAfterMs: (START + check.not_after) * 1000,
    }, generateKeyPair().privateKey).der);
    return async (clock) => {
      const signature_ok = verifyCertSignature(certificate);
      const { verdict } = decide(
        [{ ok: signature_ok, label: 'Ed25519 signature', detail: '' }],
        validityChecks(certificate.notBeforeMs, certificate.notAfterMs, (START + clock) * 1000),
      );
      return { accepted: verdict === 'accept', signature_ok };
    };
  }
  if (check.kind === 'jwt') {
    const key = crypto.getRandomValues(new Uint8Array(32));
    const token = await signJwt({ sub: 'alice', iat: START + check.nbf, nbf: START + check.nbf, exp: START + check.exp }, key);
    return async (clock) => {
      const decision = await verifyJwt(token, key, START + clock, check.leeway);
      return { accepted: decision.verdict === 'accept', signature_ok: decision.crypto.every((one) => one.ok) };
    };
  }
  const phone = START + trueTime + check.phone_skew;
  const bands = [trueTime, trueTime + check.clock_skew].flatMap((clock) =>
    Array.from({ length: 2 * check.tolerance + 1 }, (_, place) => totpCounter(START + clock) - check.tolerance + place));
  const key = await freshTotpKey(new Set([totpCounter(phone), ...bands]));
  const code = await totp(key, phone);
  return async (clock) => ({ accepted: (await verifyTotp(key, code, START + clock, check.tolerance, new Set())).accepted });
}

function explain(trueTime: number, check: Check): string {
  const clock = trueTime + check.clock_skew;
  const shows = `The verifier’s clock shows ${clock} s.`;
  if (check.kind === 'certificate') return `${shows} The certificate is valid from ${check.not_before} s to ${check.not_after} s, both included.`;
  if (check.kind === 'jwt') return `${shows} With ${check.leeway} s of leeway it accepts the token from ${check.nbf - check.leeway} s until just before ${check.exp + check.leeway} s.`;
  return `${shows} That is time step ${Math.floor(clock / TOTP_STEP_SEC)}, and the phone made its code in time step ${Math.floor((trueTime + check.phone_skew) / TOTP_STEP_SEC)}. The tolerance is ${check.tolerance}.`;
}

export async function runCheck(trueTime: number, check: Check): Promise<Outcome<boolean>> {
  const verify = await makeCredential(trueTime, check);
  const { accepted, ...signature } = await verify(trueTime + check.clock_skew);
  return {
    answer: accepted,
    why: explain(trueTime, check),
    evidence: { verifier_clock: trueTime + check.clock_skew, ...signature, a_right_clock_would_accept: (await verify(trueTime)).accepted },
  };
}

const WORDS = { certificate: 'certificate', jwt: 'JWT', totp: 'TOTP code' };

/** One fresh game for the browser Challenge. */
export function createWhoseClockGame(scene: Scene = drawScene()): StudentGame<boolean[]> {
  return createScenarioGame(rules, {
    info: { true_time: scene.true_time, checks: scene.checks.map((check) => ({ ...check })) },
    names: scene.checks.map((check) => `check ${check.name} (${WORDS[check.kind]})`),
    run: () => Promise.all(scene.checks.map((check) => runCheck(scene.true_time, check))),
  });
}
