import starter from '../python/starters/whose_clock_accepts.py?raw';
import solution from '../python/solutions/whose_clock_accepts.py?raw';
import { mountScenarioPanel } from './challenge/panel';
import { createWhoseClockGame } from './challenge/whose-clock-accepts';

export function mountTimeTrustChallenge(panel: HTMLElement): void {
  mountScenarioPanel(panel, {
    lab: 'time-trust',
    level: 'Intermediate',
    goal: 'Predict which certificates, JWTs and TOTP codes are accepted by servers whose clocks are wrong.',
    intro:
      'Every credential in this game is genuine, and every signature is correct. Still, some servers refuse it and others accept it, because each server looks at its own clock. You know the true time and how wrong every clock is. Write the rules that these servers follow, and then let the lab run its real checks.',
    rules:
      'Every game has new times and 8 new checks. At least 2 of them accept and at least 2 refuse. At least one JWT and one TOTP code is accepted. Guessing wins about 1 game in 187. You win a game when all 8 predictions are right. An exception, a wrong return type or a timeout stops the run as an error, and an error is never counted as a win.',
    exercise: {
      id: 'whose-clock-accepts',
      label: 'Think with the clock of the verifier',
      description:
        'Eight servers, called verifiers, each check one credential at the same true time. The clock of every verifier is fast or slow by some seconds. Your program must decide for each check whether the verifier accepts. There are always two certificates, three JWTs and three TOTP codes, in random order.',
      inputHint:
        'Return a list of 8 answers, in the order of the checks: True if the verifier accepts, False if it refuses.',
      apiHint:
        'def predict(scenario) -> list[bool]. Call scenario.info() with nothing between the parentheses. It returns a dictionary with "true_time" and "checks". All times are seconds after 12:00 UTC. Each check has "name", "kind" and "clock_skew": the seconds by which this verifier’s clock is fast, or slow if the number is negative. The kind "certificate" has "not_before" and "not_after". The kind "jwt" has "nbf", "exp" and "leeway". The kind "totp" has "tolerance", and "phone_skew" for the clock of the phone.',
      explanation:
        'The success rate is the percentage of fresh games for which all your predictions were right. It shows that your rules agree with the verifiers of this lab. It does not show how wrong real clocks are, and it does not test forged credentials: every credential here is genuine.',
      card: {
        construction:
          'A certificate is accepted from "not_before" to "not_after". A JWT is accepted from "nbf" until just before "exp". The leeway of a verifier stretches this time at both ends by the same number of seconds. A TOTP code belongs to one time step of 30 seconds. Time steps begin at 0, 30, 60 and so on.',
        game: 'The phone makes its TOTP code at the true time, with its own wrong clock, and sends it at once. The verifier accepts the code of its own time step. With a tolerance of 1 it also accepts the step before and the step after, and with 2 it accepts two steps on each side.',
        budget: 'Reading the facts is free, and you may do it up to 8 times. You get one list of answers per game.',
        predict:
          'Suppose that a program uses the true time for every check. Before you run anything, decide whether it accepts too much, too little, or both.',
        notes: [
          'A certificate is still accepted in the second of "not_after". A JWT is no longer accepted in the second of "exp".',
          'A certificate has no leeway in this lab.',
          'To find the time step of a clock, divide its seconds by 30 and drop the rest.',
        ],
        links: [
          { href: 'https://doi.org/10.17487/RFC5280', label: 'RFC 5280: the validity period of a certificate' },
          { href: 'https://doi.org/10.17487/RFC7519', label: 'RFC 7519: exp, nbf and leeway in a JWT' },
          { href: 'https://doi.org/10.17487/RFC6238', label: 'RFC 6238: time steps in TOTP' },
        ],
      },
      starter,
      solution,
      solutionTitle: 'First work out what the verifier sees.',
      prediction: 'Every fresh game is won: 100% success.',
      solutionExplanation:
        'The program adds the skew to the true time. This gives the time that the verifier sees, and no other time matters. A certificate is accepted when this time is between its two dates, both included. For a JWT the leeway moves both ends outward, and the last end does not count. For a TOTP code the program finds the time step of the phone and the time step of the verifier, and compares the two numbers. Two clocks can be one second apart and still be in different steps. A program that uses the true time is wrong in every game, because at least one verifier decides differently from a server with a correct clock.',
      createGame: () => createWhoseClockGame(),
    },
    returnShape:
      'In this lab, <code>predict(scenario)</code> returns a list of 8 answers, for example <code>return [True, False, True, True, False, False, True, False]</code>.',
    classroom: {
      steps: [
        'Run the starter without changing it. For one certificate, one JWT and one TOTP code, work out on paper what the clock of the verifier shows.',
        'Decide the eight answers of one game before you change the program.',
        'Finish the program and compare your measured success with your prediction.',
        'Change the solution so that it uses the true time. Find a check in which the server is wrong, and say whether it is too strict or too generous.',
        'A school wants no more refused codes and sets the tolerance to 10 time steps. Say what gets better and what an attacker who sees a code gains.',
      ],
      handIn: 'Hand in your program, the exported results and your answers to the last two steps.',
    },
  });
}
