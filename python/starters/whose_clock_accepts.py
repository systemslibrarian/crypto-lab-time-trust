def predict(scenario) -> list[bool]:
    info = scenario.info()
    print("True time:", info["true_time"], "seconds after 12:00")

    answers = []
    for check in info["checks"]:
        print(check)
        if check["kind"] == "certificate":
            # TODO: compare not_before and not_after with the time that this verifier sees.
            answers.append(True)
        elif check["kind"] == "jwt":
            # TODO: do the same with nbf and exp. What does the leeway change?
            answers.append(True)
        else:
            # TODO: a TOTP code belongs to a time step of 30 seconds.
            answers.append(True)

    # One answer for each check, in this order: True if the verifier accepts.
    # For now this says that everything is accepted.
    return answers
