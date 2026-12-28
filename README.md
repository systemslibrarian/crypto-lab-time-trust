# Time Trust

**Clock-dependent security · RFC 5280 · RFC 7519 · RFC 6238**

Real signature and MAC verification alongside a simulated clock. Time-based decisions inherit the verifier’s local clock.

🔗 **Live demo:** https://systemslibrarian.github.io/crypto-lab-time-trust/

---

## What It Is

Every verification in this demo is mathematically correct. The certificate signature is valid, the JWT's HMAC checks, the TOTP code is a genuine RFC 6238 code — and the security decision can still be **wrong**, because the clock lied. The one idea this lab exists to teach:

> The signature authenticates the credential under its verification key. A check against the local clock additionally depends on that clock. The lab supplies its clock separately.

The primitives are real, run in your browser, and are validated against RFC known-answer tests:

- **Ed25519** (RFC 8032) via [`@noble/curves`](https://github.com/paulmillr/noble-curves) — certificate and distributed-token signatures.
- **HMAC-SHA-256/-SHA-1** (RFC 2104) via WebCrypto `SubtleCrypto` — JWT, signed URLs, replay authenticators, TOTP.
- **HOTP / TOTP** (RFC 4226 / RFC 6238) — hand-rolled dynamic truncation on top of real HMAC, because the truncation step is part of what the lab shows.
- **X.509 + DER** (RFC 5280 / X.690) — a hand-encoded, really-signed, strictly-parsed certificate so you can see the validity dates living *inside* the signed bytes.

**Security model.** There is no backend. All keys and secrets are generated fresh per page load, live only in memory, and never leave the browser. "Server clocks," "nodes," and "the network" are simulated — they are numbers you set. The cryptography is not simulated.

**Not production crypto — a teaching demo.** The point is deliberately narrow and deliberately uncomfortable: better cryptography does not fix any of the failures shown here, because none of them is a cryptographic failure.

## Exhibits

1. **The master clock.** One slider (plus step buttons and named "jump to" moments) is the entire control surface. A timeline shows the fixed validity windows and a movable NOW cursor; nothing cryptographic reacts to the drag — only *decisions* do.
2. **Certificate validity (RFC 5280 §4.1.2.5).** A real X.509 cert, verified step-by-step. Parsing and the Ed25519 signature check produce identical output at every clock position; only the final date comparison changes. Includes a "flip one signature bit" toggle so you can contrast attacking the math (caught instantly) with attacking the clock (never caught).
3. **JWT split-brain (RFC 7519 §4.1, HS256).** One token, two verifiers 90 seconds apart — simultaneously valid at the auth server and expired at the resource server. A leeway control shows the standard skew band-aid and exactly what it costs.
4. **TOTP acceptance window (RFC 6238).** A real code and a verifier whose ±W tolerance band you widen — watching the replay window open with it. Intercept a code and replay it: with the RFC 6238 §5.2 used-code record on, it's caught; off, a real HMAC match lets the replay through.
5. **Signed URL — whose clock? (HMAC expiry).** Roll the *client* clock back on an expired URL: nothing. Roll the *server* clock back: the dead URL works again, with no forgery. The verifier has no client-clock parameter, and that absence is the lesson.
6. **Replay cache across skewed clocks (RFC 4120 §3.2.3).** "Reject anything older than 5 minutes" on three servers with disagreeing clocks and per-server caches. A replay slips through the server whose slow clock still calls it fresh.
7. **Distributed nodes, one token (Ed25519).** One signed token, three independent node clocks. The accept/reject matrix shifts as you drag skews, while a counter proves the signature was verified valid every single time.
8. **Closing frame.** Which failures does NTP fix, which does Roughtime address, and which are unfixable by better timekeeping (the attacker who owns the clock source)?

## When to Use It

- **Use it** to build intuition for why "the signature is valid" and "accept this request" are different statements, and to explain time-skew incidents (expired-cert outages, replay windows, JWT clock-skew bugs) to newcomers.
- **Do NOT use it** as a cryptographic library, a certificate/JWT validator, or an NTP/Roughtime implementation. The DER and X.509 code implements only the minimal profile the demo needs and is not a general-purpose parser.

## Live Demo

At https://systemslibrarian.github.io/crypto-lab-time-trust/ you can drag one clock and watch six real verifiers change their decisions about bytes that never change; force a JWT split-brain; widen a TOTP band until a replay fits; resurrect an expired signed URL by rolling a server clock back; and replay a captured request through the one server whose clock still trusts it. The [Challenge](#challenge-whose-clock-accepts) asks for a Python program that predicts which wrong clocks accept.

## Challenge: Whose Clock Accepts?

The [Challenge panel](https://systemslibrarian.github.io/crypto-lab-time-trust/#challenge) lets students write and run Python in the page. It has one exercise, at intermediate level.

| The program receives | It must return |
| --- | --- |
| one true time and eight checks of certificates, JWTs and TOTP codes, each with the error of the verifier's clock | a list of eight answers, in the order of the checks: `True` if the verifier accepts |

A game is won only when all answers agree with the lab. The lab computes no outcome before it has the answers. It then makes every credential and checks it with the same verifiers as the exhibits, each at its own wrong clock.

| Program | Predicted wins | Why |
| --- | --- | --- |
| The worked solution | every game | It adds the error to the true time, and then uses the rule of each kind: the edges of a certificate, the leeway of a JWT, and whole time steps for a TOTP code. |
| The starter, which answers `False` for every check | none | In every game at least two checks accept. |
| A program that uses the true time | none | Every game has a check in which the verifier's wrong clock decides otherwise. |
| The best guess without the times | 1 in 187 | The answers are drawn first, and the 187 possible lists are equally likely. |

The page counts wins over 10 to 20 fresh games and shows the success rate with a 95% interval. An exception, a wrong return type or a timeout stops the run as an error and is never counted as a win. All credentials are genuine, so only the clock decides.

The rules of the game are in `src/challenge/whose-clock-accepts.ts`. Python runs in the browser with Pyodide, which is served from this site and is loaded only after the first run.

**Python kit.** The panel links to `time-trust-python-kit.zip`, which plays the same game on your own computer. It needs Python 3.10 or newer and nothing else, so it signs the certificates with HMAC-SHA-256 instead of Ed25519. Its source is in [`python/`](python/), with its own [README](python/README.md).

## What Can Go Wrong

These are the failures the lab *demonstrates*, each against the real primitive:

- **Rolled-back clock resurrects expired credentials.** An attacker who sets the verifier's clock (NTP spoofing, hypervisor control, a root shell) turns "expired" into "valid" — the MAC/signature never stopped being valid, so nothing flags it.
- **Skew splits a distributed system's mind.** The same token is accepted and rejected simultaneously by machines that disagree about the time; a "revoke in 5 minutes" happens at different real moments on every node.
- **Widening the skew tolerance widens the replay window.** The band that absorbs clock drift is the same band an intercepted code or request can be replayed within.
- **Per-server replay caches don't compose.** A request one server has already seen replays cleanly through another that never saw it and whose clock still calls it fresh.

**Precision note (what is and isn't claimed).** The consequences above are about **bypassing time-based acceptance** — using still-valid authenticators outside their intended window. This lab does **not** show, and time manipulation does not grant: recovery of any signing key, recovery of the HMAC/TOTP secret, or forging a signature over new content. Attacking the *math* (the "flip a bit" toggle) is caught instantly; the clock attacks are dangerous precisely because they require no such forgery.

## Real-World Usage

The clock is load-bearing in TLS certificate validity (RFC 5280), JWT/OAuth `exp`/`nbf` (RFC 7519), TOTP authenticators (RFC 6238), Kerberos authenticator freshness (RFC 4120), AWS S3 presigned URLs and CDN signed URLs, and signed-cookie/session expiry. Documented incidents in this family include mass outages from expired certificates, JWT clock-skew authentication bugs, and replay windows created by generous skew tolerances. Plain NTP reduces drift but does not authenticate its packets; Network Time Security (NTS, RFC 8915) adds TLS key establishment and AEAD protection for client-server NTP exchanges. [Roughtime (RFC 10049)](https://www.rfc-editor.org/rfc/rfc10049.html) authenticates time reports and supports reporting inconsistencies under its trust assumptions. None of them protects a verifier whose host or local clock is already compromised.

## How to Run Locally

```bash
npm install
npm run dev        # Vite dev server
npm test           # Python kit tests, then the unit tests (RFC KATs + verifiers + Challenge)
npm run build      # typecheck + production build
npm run test:a11y  # axe-core WCAG 2.1 AA gate, dark theme at desktop + 380px (needs: npx playwright install chromium)
```

## Build & Verify

- **102 unit tests** (Vitest) of the exhibits, of which **42 are spec known-answer tests**:
  - Ed25519 — RFC 8032 §7.1 TEST 1–3 (`src/crypto/kats.test.ts`) ×3
  - HMAC-SHA-256 — RFC 4231 TC1–4, 6, 7 (`src/crypto/kats.test.ts`) ×6
  - HMAC-SHA-512 — RFC 4231 TC1–2 ×2, HMAC-SHA-1 — RFC 2202 TC1–2 ×2
  - HOTP — RFC 4226 Appendix D, counters 0–9 (`src/otp/otp.test.ts`) ×10
  - TOTP — RFC 6238 Appendix B, 6 times × 3 hashes (`src/otp/otp.test.ts`) ×18
  - JWS HS256 — RFC 7515 Appendix A.1 (`src/jwt/jwt.test.ts`) ×1
- The remaining tests cover DER round-trips and strict fail-closed parsing, the X.509 validity state machine (inclusive bounds), the JWT/URL/replay/token verifiers, the fail-closed decision combinator, and the specific "system fails, primitive holds" outcomes each panel demonstrates.
- **Accessibility gate:** `@axe-core/playwright` scans every driven state in the supported **dark** theme at desktop and 380 px for zero WCAG 2.1 A/AA violations (`e2e/a11y.spec.ts`); the GitHub Pages deploy is blocked if it fails.

The Challenge adds:

- 11 unit tests: scenarios worked out by hand and run with the lab's own code, the win and lose check, fresh scenarios, and every refused answer.
- 16 tests of the Python kit, which run with `npm test` and need only Python 3.10 or newer.
- 13 browser tests that run real Python in the page, with an axe check of the finished panel at three widths.
- `npm run test:challenge-mutations`, which makes 5 deliberate mistakes in the rules, one at a time, and requires a named test to fail for each. The record is `mutation-evidence-challenge.json`.


## Performance

Everything runs client-side. Dragging updates the expiry displays and TOTP window. TOTP submissions and request deliveries use the current inputs when the learner submits them. A prior delivery stays labeled as a past result. No idle or decorative animation; the only motion is the step-through verifier, tied to a button.

## Further reading

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **Time-based one-time passwords.** D. M'Raihi, S. Machani, M. Pei, J. Rydell. TOTP: Time-Based One-Time Password Algorithm. RFC 6238, 2011. [doi:10.17487/RFC6238](https://doi.org/10.17487/RFC6238). The TOTP specification used in the clock-dependent authentication examples.
- **Authenticated network time.** D. Franke, D. Sibold, K. Teichel, M. Dansarie, R. Sundblad. Network Time Security for the Network Time Protocol. RFC 8915, 2020. [doi:10.17487/RFC8915](https://doi.org/10.17487/RFC8915). The NTS specification in the lab’s clock-source comparison.
- **Certificate validity context.** D. Cooper, S. Santesson, S. Farrell, S. Boeyen, R. Housley, W. Polk. Internet X.509 Public Key Infrastructure Certificate and Certificate Revocation List (CRL) Profile. RFC 5280, RFC Editor, 2008. [doi:10.17487/RFC5280](https://doi.org/10.17487/RFC5280). The X.509 profile for the certificate validity checks.
- **JWT time claims.** M. Jones, J. Bradley, N. Sakimura. JSON Web Token (JWT). RFC 7519, RFC Editor, 2015. [doi:10.17487/RFC7519](https://doi.org/10.17487/RFC7519). Defines the expiration and not-before claims used by the clock-skew comparison, including their dependence on the verifier’s current time.
- **HOTP construction and vectors.** D. M'Raihi, M. Bellare, F. Hoornaert, D. Naccache, O. Ranen. HOTP: An HMAC-Based One-Time Password Algorithm. RFC 4226, RFC Editor, 2005. [doi:10.17487/RFC4226](https://doi.org/10.17487/RFC4226). Defines the counter-based HMAC and dynamic-truncation construction underlying TOTP, plus the Appendix D values used by the existing known-answer tests.
- **Timestamps against replay.** D. E. Denning, G. M. Sacco. Timestamps in Key Distribution Protocols. Communications of the ACM 24(8), 1981. [doi:10.1145/358722.358740](https://doi.org/10.1145/358722.358740). Shows that timestamps in key distribution protocols prevent replays of compromised keys, the freshness check that the replay-cache exhibit runs on three servers whose clocks disagree.
- **Time-shifting attacks on NTP.** A. Malhotra, I. E. Cohen, E. Brakke, S. Goldberg. Attacking the Network Time Protocol. Network and Distributed System Security Symposium (NDSS), Internet Society, 2016. [doi:10.14722/ndss.2016.23090](https://doi.org/10.14722/ndss.2016.23090). Shows how on-path and off-path network attackers can exploit unauthenticated NTP traffic to shift a client's clock or stop it from synchronizing, a network route to the rolled-back verifier clock of the certificate and signed-URL exhibits.
- **Time-shifting despite authenticated time.** O. Deutsch, N. Rozen-Schiff, D. Dolev, M. Schapira. Preventing (Network) Time Travel with Chronos. Network and Distributed System Security Symposium (NDSS), Internet Society, 2018. [doi:10.14722/ndss.2018.23231](https://doi.org/10.14722/ndss.2018.23231). Notes that time-shifting attacks on NTP remain possible even when every NTP message is encrypted and authenticated, and builds a client that queries many servers and discards suspicious answers, the gap between authenticated time and a trustworthy clock that the closing comparison draws.

<!-- END GENERATED FURTHER READING -->

The page and this list share `src/reading.json`. Run `npm run reading:write` in the application directory after editing it; the build runs `npm run reading:check`. [The verification record](docs/doi-verification.json) records bibliographic metadata and editions. Existing cryptographic code and dated research claims are unchanged.

## Related demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [PKI Chain](https://systemslibrarian.github.io/crypto-lab-pki-chain/)
- [Kerberos v5](https://systemslibrarian.github.io/crypto-lab-kerberos/)
- [JWT Forge](https://systemslibrarian.github.io/crypto-lab-jwt-forge/)
- [Chain of Trust](https://systemslibrarian.github.io/crypto-lab-chain-of-trust/)
- [WebAuthn](https://systemslibrarian.github.io/crypto-lab-webauthn/)

<!-- END GENERATED RELATED DEMOS -->

---

*Part of the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*
