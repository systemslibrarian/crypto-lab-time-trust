# Time Trust Python kit

This kit plays the same game as the
[Challenge on the page](https://systemslibrarian.github.io/crypto-lab-time-trust/#challenge),
on your own computer. You need Python 3.10 or newer. There is nothing to install.

## Start here

1. Open `starters/whose_clock_accepts.py` and read it. It prints the checks and says that everything is accepted.
2. Run it. It wins no games yet, because every game has checks that refuse.

   ```sh
   python3 run_game.py starters/whose_clock_accepts.py
   ```

3. Fill in the three rules: one for certificates, one for JWTs and one for TOTP codes.

On Windows, type `py` instead of `python3`.

## The exercise

Eight servers, called verifiers, each check one credential at the same true time. Every signature and
every code is genuine. But the clock of each verifier is wrong by some seconds. Which checks accept?

`scenario.info()` returns a dictionary. All times are whole seconds after 12:00:00 UTC on 15 July 2026.

| Name | Value |
| --- | --- |
| `true_time` | the true time at which all eight checks happen |
| `checks` | a list of eight checks: two certificates, three JWTs and three TOTP codes, in random order |

Every check has these fields:

| Name | Value |
| --- | --- |
| `name` | `C1` to `C8` |
| `kind` | `certificate`, `jwt` or `totp` |
| `clock_skew` | seconds that the clock of this verifier is fast (positive) or slow (negative) |

A certificate also has:

| Name | Value |
| --- | --- |
| `not_before`, `not_after` | the first and the last second in which it is valid, both included (RFC 5280) |

A JWT also has:

| Name | Value |
| --- | --- |
| `nbf` | not before: the verifier refuses the token when its clock is earlier |
| `exp` | expiration: the clock of the verifier must be earlier than this, not equal (RFC 7519) |
| `leeway` | seconds by which this verifier stretches the valid time at both ends |

A TOTP code also has:

| Name | Value |
| --- | --- |
| `phone_skew` | seconds that the clock of the phone is fast or slow. The phone makes the code at the true time and sends it at once |
| `tolerance` | how many time steps earlier or later than its own the verifier also accepts. A time step has 30 seconds and starts at a multiple of 30 (RFC 6238) |

`predict(scenario)` must return a list of eight answers, in the same order as `checks`: `True` if the
verifier accepts, `False` if it refuses.

You win a game when all eight answers are right. At least two checks accept and at least two refuse.
At least one JWT and at least one TOTP code is accepted. Guessing wins about 1 game in 187. You may
call `scenario.info()` up to 8 times per game.

`run_game.py` prints what happened in each game, then your success rate with a 95% interval.
Add `--trials 20` to play more games.

As on the page, your program runs in its own Python process and gets only the methods of the scenario.
The credentials are made and checked only after your answers are in. Your program may use 4 seconds for
each game. An error, a broken rule or more time than that ends the whole run, and the stopped game is
not a win and not a loss.

## One difference from the page

The page makes real X.509 certificates and signs them with Ed25519. Python has no public-key
signatures of its own, so this kit writes the certificate as plain text and protects it with an
HMAC-SHA-256 tag. The JWTs and the TOTP codes are real ones in both. The right answers are the same,
because they depend only on the times.

## What is in the kit

- `starters/`: the program for you to finish.
- `solutions/`: a worked answer. Try it yourself first.
- `oracle.py`: the credentials, the clocks and the verifiers.
- `run_game.py`: plays the games and counts the wins.
- `labkit/`: the frame of the game, the separate process and small helper functions. You do not need
  to read it.
- `tests/` and `fixtures/`: checks for the kit itself. Run them with
  `python3 -m unittest discover -s tests`.

This is a teaching program and nobody has audited it. Do not use it to check real certificates, tokens
or codes. Real systems should use a maintained and reviewed library.
