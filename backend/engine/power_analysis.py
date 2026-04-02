from scipy import stats
import numpy as np


def power_analysis_proportions(baseline_rate, mde, alpha, power):
    p1 = baseline_rate
    p2 = baseline_rate + mde
    effect_size = abs(p2 - p1) / np.sqrt((p1 * (1 - p1) + p2 * (1 - p2)) / 2)
    z_alpha = stats.norm.ppf(1 - alpha / 2)
    z_beta = stats.norm.ppf(power)
    n = ((z_alpha + z_beta) / effect_size) ** 2
    n_per_variant = int(np.ceil(n))
    curve = []
    for mde_val in np.linspace(0.01, 0.20, 40):
        p2_temp = baseline_rate + mde_val
        es = abs(p2_temp - p1) / np.sqrt((p1 * (1 - p1) + p2_temp * (1 - p2_temp)) / 2)
        n_temp = int(np.ceil(((z_alpha + z_beta) / es) ** 2))
        curve.append({"mde": round(mde_val, 4), "sample_size": n_temp})
    return {
        "n_per_variant": n_per_variant,
        "total_n": n_per_variant * 2,
        "effect_size": round(effect_size, 4),
        "power_curve": curve
    }


def power_analysis_continuous(baseline_mean, baseline_std, mde, alpha, power):
    effect_size = mde / baseline_std
    z_alpha = stats.norm.ppf(1 - alpha / 2)
    z_beta = stats.norm.ppf(power)
    n = ((z_alpha + z_beta) / effect_size) ** 2
    n_per_variant = int(np.ceil(n))
    curve = []
    for mde_val in np.linspace(baseline_std * 0.05, baseline_std * 0.50, 40):
        es = mde_val / baseline_std
        n_temp = int(np.ceil(((z_alpha + z_beta) / es) ** 2))
        curve.append({"mde": round(mde_val, 4), "sample_size": n_temp})
    return {
        "n_per_variant": n_per_variant,
        "total_n": n_per_variant * 2,
        "effect_size": round(effect_size, 4),
        "power_curve": curve
    }