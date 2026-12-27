"""Checks for the take-home kit. Run from the kit's folder: python3 -m unittest discover -s tests"""

import json
import unittest
from collections import Counter
from datetime import datetime, timezone

from kit_checks import ROOT, FrameChecks, oracle, run_game

SCENES = json.loads((ROOT / "fixtures" / "scenes.json").read_text(encoding="utf-8"))["scenes"]


class TimeTrustTests(FrameChecks, unittest.TestCase):
    EXERCISE = "whose-clock-accepts"
    SOLUTION = STARTER = "whose_clock_accepts.py"
    # This program uses the true time, which no verifier knows.
    CONTROL = (' + check["clock_skew"]', "")
    WRONG_ITEMS = (1, 0, "True", None, [True])

    def test_checks_worked_out_by_hand_are_reproduced(self):
        for one in SCENES:
            with self.subTest(one["why"]):
                scene = one["scene"]
                self.assertEqual([oracle.run_check(scene["true_time"], check).answer for check in scene["checks"]], one["accepted"])
                self.assertEqual(oracle.on_paper(scene), one["accepted"])
                game = oracle.create_game(self.EXERCISE, scene)
                self.assertEqual(self.program()(run_game.open_oracle(game)[0]), one["accepted"])

    def test_every_scene_makes_sense_and_all_answers_are_equally_likely(self):
        careless = {
            "uses the true time": self.program(*self.CONTROL),
            "turns the skew around": self.program(' + check["clock_skew"]', ' - check["clock_skew"]'),
            "forgets the leeway": self.program('leeway = check["leeway"]', "leeway = 0"),
            "compares seconds, not time steps": self.program("abs(phone // 30 - clock // 30)", "abs(phone - clock) / 30"),
        }
        lists, on_the_edge = Counter(), 0
        for _ in range(3000):
            scene = oracle.draw_scene()
            game = oracle.create_game(self.EXERCISE, scene)
            right = oracle.on_paper(scene)
            for name, program in careless.items():
                self.assertNotEqual(program(run_game.open_oracle(game)[0]), right, name)
            self.assertEqual(Counter(check["kind"] for check in scene["checks"]), {"certificate": 2, "jwt": 3, "totp": 3})
            for check in scene["checks"]:
                self.assertNotEqual(check["clock_skew"], 0)
                clock = scene["true_time"] + check["clock_skew"]
                if check["kind"] == "certificate":
                    self.assertTrue(0 <= check["not_before"] < check["not_after"])
                    on_the_edge += clock in (check["not_before"], check["not_after"])
                elif check["kind"] == "jwt":
                    self.assertTrue(0 <= check["nbf"] < check["exp"] and 0 <= check["leeway"] <= 120)
                    on_the_edge += clock == check["exp"] + check["leeway"]
            # Sort the answers by kind, so that the same list of answers has the same place in every game.
            lists[tuple(answer for kind in ("certificate", "jwt", "totp")
                        for check, answer in zip(scene["checks"], right) if check["kind"] == kind)] += 1
        # 4 * 7 * 7 lists with a JWT and a TOTP code accepted, minus 9 with fewer than two refusals: 187 lists.
        self.assertEqual(len(lists), 187)
        self.assertLess(max(lists.values()), 45)  # 16 on average, 4 is about one deviation
        self.assertGreater(on_the_edge, 300)

    def test_the_start_is_the_one_of_the_page_and_begins_a_time_step(self):
        self.assertEqual(oracle.START, int(datetime(2026, 7, 15, 12, tzinfo=timezone.utc).timestamp()))
        self.assertEqual(oracle.START % oracle.STEP, 0)

    def test_hotp_matches_the_published_values(self):
        # RFC 4226, Appendix D, counters 0 to 9.
        published = "755224 287082 359152 969429 338314 254676 287922 162583 399871 520489".split()
        self.assertEqual([oracle.hotp(b"12345678901234567890", counter) for counter in range(10)], published)

    def test_a_changed_credential_is_refused_at_every_time(self):
        key = bytes(32)
        body, signature = oracle.make_certificate(key, 100, 200)
        self.assertTrue(oracle.check_certificate(key, (body, signature), 150))
        self.assertFalse(oracle.check_certificate(key, (body.replace(b"200", b"900"), signature), 150))
        token = oracle.make_jwt(key, {"sub": "alice", "nbf": 100, "exp": 200})
        later = oracle.make_jwt(key, {"sub": "alice", "nbf": 100, "exp": 900})
        self.assertTrue(oracle.check_jwt(key, token, 150, 0))
        forged = later.rpartition(b".")[0] + b"." + token.rpartition(b".")[2]
        self.assertFalse(oracle.check_jwt(key, forged, 150, 0))
        self.assertFalse(oracle.check_jwt(bytes(31) + b"\x01", token, 150, 0))


if __name__ == "__main__":
    unittest.main()
