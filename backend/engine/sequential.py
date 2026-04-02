import numpy as np
import pandas as pd


def sequential_test_sprt(df, metric_col, variant_col, control, treatment, alpha, power, is_proportion):
    beta = 1 - power
    A = (1 - beta) / alpha
    B = beta / (1 - alpha)

    control_data = df[df[variant_col] == control][metric_col].values
    treatment_data = df[df[variant_col] == treatment][metric_col].values
    n = min(len(control_data), len(treatment_data))

    p0 = control_data.mean()
    p1 = p0 * 1.1 if not is_proportion else p0 + 0.02

    cumulative_llr = 0
    log_likelihood_ratios = []
    decisions = []

    for i in range(1, n + 1):
        c_val = control_data[i - 1]
        t_val = treatment_data[i - 1]

        if is_proportion:
            p0_safe = np.clip(p0, 1e-9, 1 - 1e-9)
            p1_safe = np.clip(p1, 1e-9, 1 - 1e-9)
            llr = (
                t_val * np.log(p1_safe / p0_safe) +
                (1 - t_val) * np.log((1 - p1_safe) / (1 - p0_safe))
            )
        else:
            mu0 = control_data[:i].mean()
            mu1 = treatment_data[:i].mean()
            sigma = np.std(np.concatenate([control_data[:i], treatment_data[:i]])) + 1e-9
            llr = (mu1 - mu0) / sigma * t_val - (mu1 ** 2 - mu0 ** 2) / (2 * sigma ** 2)

        cumulative_llr += llr
        log_likelihood_ratios.append(round(float(cumulative_llr), 6))

        if cumulative_llr >= np.log(A):
            decisions.append("reject_null")
        elif cumulative_llr <= np.log(B):
            decisions.append("accept_null")
        else:
            decisions.append("continue")

    boundary_upper = float(np.log(A))
    boundary_lower = float(np.log(B))

    stopped_early = False
    stop_n = None
    for i, d in enumerate(decisions):
        if d != "continue":
            stopped_early = True
            stop_n = i + 1
            break

    trajectory = [
        {
            "n": i + 1,
            "llr": llr,
            "decision": d,
            "upper": boundary_upper,
            "lower": boundary_lower
        }
        for i, (llr, d) in enumerate(zip(log_likelihood_ratios, decisions))
    ]

    return {
        "test": "sprt",
        "final_decision": decisions[-1] if decisions else "continue",
        "stopped_early": stopped_early,
        "stop_n": stop_n,
        "total_n": n,
        "boundary_upper": round(boundary_upper, 4),
        "boundary_lower": round(boundary_lower, 4),
        "trajectory": trajectory[-200:] if len(trajectory) > 200 else trajectory
    }