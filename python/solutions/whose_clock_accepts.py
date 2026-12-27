def predict(scenario) -> list[bool]:
    info = scenario.info()
    answers = []
    for check in info["checks"]:
        # A verifier does not know the true time. It knows only its own clock.
        clock = info["true_time"] + check["clock_skew"]
        if check["kind"] == "certificate":
            # Both ends of the validity period are included.
            answers.append(check["not_before"] <= clock <= check["not_after"])
        elif check["kind"] == "jwt":
            # The leeway stretches both ends. At exp itself the token is already too old.
            leeway = check["leeway"]
            answers.append(check["nbf"] - leeway <= clock < check["exp"] + leeway)
        else:
            # Count whole time steps of 30 seconds on each clock, then compare the two numbers.
            phone = info["true_time"] + check["phone_skew"]
            answers.append(abs(phone // 30 - clock // 30) <= check["tolerance"])
    return answers
