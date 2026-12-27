/**
 * One deliberate mistake per entry, in the code that decides who wins the Challenge.
 * check-challenge-mutations.mjs applies them one at a time and requires the named test to fail.
 */
export const sourceFile = 'src/challenge/whose-clock-accepts.ts';
export const testFile = 'src/challenge';

const frame = 'src/challenge/scenario-game.ts';
const byHand = "reproduces every check that was worked out by hand, with the real verifiers";

export const mutations = [
  // The win and lose check.
  { name: 'a game with a wrong prediction is won', owner: 'is won only when every prediction is right', file: frame,
    before: 'won: right === cases.length',
    after: 'won: right >= cases.length - 1' },
  { name: 'a wrong prediction counts as right', owner: "is won only when every prediction is right", file: frame,
    before: "prediction === answer,",
    after: "prediction !== answer," },
  // The lab's own outcome.
  { name: "the lab checks with the true time", owner: byHand,
    before: "await verify(trueTime + check.clock_skew)",
    after: "await verify(trueTime)" },
  { name: "the lab gives the JWT verifier no leeway", owner: byHand,
    before: "START + clock, check.leeway)",
    after: "START + clock, 0)" },
  { name: "the phone's own clock is not used", owner: byHand,
    before: "const phone = START + trueTime + check.phone_skew;",
    after: "const phone = START + trueTime;" },
];
