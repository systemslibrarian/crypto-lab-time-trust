"""The Time Trust game: eight checks by servers whose clocks are wrong.

Your job is to predict which certificates, tokens (JWTs) and one-time codes (TOTP) are accepted.

This file is a separate Python version of the game on the page. The tokens are real JWTs with
HMAC-SHA-256 and the codes are real TOTP codes (RFC 6238). The page signs its certificates with
Ed25519. Python's standard library has no public-key signatures, so this kit puts an HMAC-SHA-256
tag on the certificate instead. Nothing here is forged, so what decides is the clock.
"""

import base64
import hashlib
import hmac
import json
import secrets

from labkit.scenario import Game, Outcome, Round, shuffled, yes_or_no

EXERCISES = ("whose-clock-accepts",)
KINDS = ("certificate", "certificate", "jwt", "jwt", "jwt", "totp", "totp", "totp")
LEAST = 2  # at least this many checks accept, and at least this many refuse
START = 1784116800  # all times are seconds after 12:00:00 UTC on 15 July 2026
STEP = 30  # seconds in one TOTP time step

RULES = yes_or_no("check", "True if the verifier accepts, False if it refuses.",
                  "that the verifier accepts", "that the verifier refuses")


# ---------- Making and checking the three kinds of credentials ----------

def tag(key, data):
    return hmac.digest(key, data, hashlib.sha256)


def b64url(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=")


def from_b64url(text):
    return base64.urlsafe_b64decode(text + b"=" * (-len(text) % 4))


def make_certificate(key, not_before, not_after):
    body = json.dumps({"subject": "demo.time-trust.example", "not_before": not_before, "not_after": not_after}).encode()
    return body, tag(key, body)


def check_certificate(key, certificate, now):
    """RFC 5280: valid from not_before through not_after, both included."""
    body, signature = certificate
    fields = json.loads(body)
    return hmac.compare_digest(signature, tag(key, body)) and not (now < fields["not_before"] or now > fields["not_after"])


def make_jwt(key, claims):
    signing_input = b64url(b'{"alg":"HS256","typ":"JWT"}') + b"." + b64url(json.dumps(claims).encode())
    return signing_input + b"." + b64url(tag(key, signing_input))


def check_jwt(key, token, now, leeway):
    """RFC 7519: the time must be before exp and not before nbf. The leeway stretches both ends."""
    signing_input, _, signature = token.rpartition(b".")
    if not hmac.compare_digest(from_b64url(signature), tag(key, signing_input)):
        return False
    claims = json.loads(from_b64url(signing_input.partition(b".")[2]))
    too_early = now + leeway < claims["nbf"]
    too_late = now - leeway >= claims["exp"]
    return not too_early and not too_late


def hotp(key, counter):
    """RFC 4226: six digits from HMAC-SHA-1 of the counter."""
    mac = hmac.digest(key, counter.to_bytes(8, "big"), hashlib.sha1)
    start = mac[-1] & 15
    return f"{(int.from_bytes(mac[start:start + 4], 'big') & 0x7FFFFFFF) % 10**6:06d}"


def check_totp(key, code, now, tolerance):
    """Compare with the code of the verifier's own time step and of its neighbours."""
    step = now // STEP
    return any(hmac.compare_digest(hotp(key, near), code) for near in range(step - tolerance, step + tolerance + 1))


def fresh_totp_key(steps):
    """Two time steps have the same six digits about once in a million. Such a key is not used."""
    while True:
        key = secrets.token_bytes(20)
        if len({hotp(key, step) for step in steps}) == len(steps):
            return key


# ---------- Drawing the checks ----------

def _between(low, high, step=1):
    return low + step * secrets.randbelow((high - low) // step + 1)


def _skew(limit):
    while True:
        skew = _between(-limit, limit, 5)
        if skew:
            return skew


def _gap(may_be_zero):
    """Seconds to the edge of the valid time. One check in four stands exactly on the edge or next to it."""
    return (0 if may_be_zero else 1) if secrets.randbelow(4) == 0 else _between(1, 120)


def _certificate(true_time, accepted):
    skew = _skew(300)
    clock, length = true_time + skew, _between(7200, 28800, 60)
    if secrets.randbelow(2):
        end = clock + _gap(True) if accepted else clock - _gap(False)
        start = end - length
    else:
        start = clock - _gap(True) if accepted else clock + _gap(False)
        end = start + length
    return {"kind": "certificate", "clock_skew": skew, "not_before": start, "not_after": end}


def _jwt(true_time, accepted):
    skew, leeway, length = _skew(300), _between(0, 120, 15), _between(900, 3600, 60)
    clock = true_time + skew
    if secrets.randbelow(2):
        exp = clock - leeway + (_gap(False) if accepted else -_gap(True))
        nbf = exp - length
    else:
        nbf = clock + leeway + (-_gap(True) if accepted else _gap(False))
        exp = nbf + length
    return {"kind": "jwt", "clock_skew": skew, "leeway": leeway, "nbf": nbf, "exp": exp}


def _totp(true_time, accepted):
    while True:
        skew, phone_skew, tolerance = _skew(120), _between(-120, 120, 5), _between(0, 2)
        near_the_limit = abs(abs(phone_skew - skew) - STEP * tolerance) <= STEP
        steps_apart = abs((true_time + phone_skew) // STEP - (true_time + skew) // STEP)
        if near_the_limit and (steps_apart <= tolerance) == accepted:
            return {"kind": "totp", "clock_skew": skew, "tolerance": tolerance, "phone_skew": phone_skew}


def draw_answers(kinds):
    """At least 2 accepted and 2 refused, and at least one JWT and one TOTP code accepted. All such lists are equally likely."""
    while True:
        answers = [secrets.randbelow(2) == 1 for _ in kinds]
        accepted = {kind for kind, answer in zip(kinds, answers) if answer}
        if LEAST <= sum(answers) <= len(kinds) - LEAST and {"jwt", "totp"} <= accepted:
            return answers


def on_paper(scene, skew=1, leeway=True, whole_steps=True):
    """Work the answers out from the public facts. The three options are three careless ways to do it."""
    answers = []
    for check in scene["checks"]:
        clock = scene["true_time"] + skew * check["clock_skew"]
        if check["kind"] == "certificate":
            answers.append(check["not_before"] <= clock <= check["not_after"])
        elif check["kind"] == "jwt":
            extra = check["leeway"] if leeway else 0
            answers.append(check["nbf"] - extra <= clock < check["exp"] + extra)
        else:
            phone = scene["true_time"] + check["phone_skew"]
            apart = abs(phone // STEP - clock // STEP) if whole_steps else abs(phone - clock) / STEP
            answers.append(apart <= check["tolerance"])
    return answers


def draw_scene():
    """Draw the answers first, then checks that have them and that catch every careless rule."""
    kinds = shuffled(KINDS)
    answers = draw_answers(kinds)
    make = {"certificate": _certificate, "jwt": _jwt, "totp": _totp}
    while True:
        true_time = _between(36000, 72000)
        checks = [{"name": f"C{place}", **make[kind](true_time, answer)} for place, (kind, answer) in enumerate(zip(kinds, answers), 1)]
        scene = {"true_time": true_time, "checks": checks}
        careless = (on_paper(scene, skew=0), on_paper(scene, skew=-1), on_paper(scene, leeway=False), on_paper(scene, whole_steps=False))
        if answers not in careless:
            return scene


# ---------- Running it ----------

def run_check(true_time, check):
    """Make the credential, then check it with the clock of this verifier."""
    clock = true_time + check["clock_skew"]
    shows = f"The verifier's clock shows {clock} s."
    if check["kind"] == "certificate":
        key = secrets.token_bytes(32)
        certificate = make_certificate(key, START + check["not_before"], START + check["not_after"])
        return Outcome(check_certificate(key, certificate, START + clock),
                       f"{shows} The certificate is valid from {check['not_before']} s to {check['not_after']} s, both included.")
    if check["kind"] == "jwt":
        key, leeway = secrets.token_bytes(32), check["leeway"]
        token = make_jwt(key, {"sub": "alice", "nbf": START + check["nbf"], "exp": START + check["exp"]})
        return Outcome(check_jwt(key, token, START + clock, leeway),
                       f"{shows} With {leeway} s of leeway it accepts the token from {check['nbf'] - leeway} s until just before {check['exp'] + leeway} s.")
    tolerance, phone = check["tolerance"], true_time + check["phone_skew"]
    here, there = (START + clock) // STEP, (START + phone) // STEP
    key = fresh_totp_key({there, *range(here - tolerance, here + tolerance + 1)})
    return Outcome(check_totp(key, hotp(key, there), START + clock, tolerance),
                   f"{shows} That is time step {clock // STEP}, and the phone made its code in time step {phone // STEP}. The tolerance is {tolerance}.")


def create_game(exercise, scene=None):
    if exercise not in EXERCISES:
        raise ValueError(f"choose one of: {', '.join(EXERCISES)}")
    scene = scene or draw_scene()
    words = {"certificate": "certificate", "jwt": "JWT", "totp": "TOTP code"}
    names = [f"check {check['name']} ({words[check['kind']]})" for check in scene["checks"]]
    return Game(RULES, Round(scene, names, lambda: [run_check(scene["true_time"], check) for check in scene["checks"]]))
