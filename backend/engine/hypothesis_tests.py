from scipy import stats
import numpy as np
import pandas as pd
from statsmodels.stats.multitest import multipletests


def test_proportions(control, treatment, alpha):
    n_control = len(control)
    n_treatment = len(treatment)
    conv_control = control.sum()
    conv_treatment = treatment.sum()
    rate_control = conv_control / n_control
    rate_treatment = conv_treatment / n_treatment
    pooled = (conv_control + conv_treatment) / (n_control + n_treatment)
    se = np.sqrt(pooled * (1 - pooled) * (1 / n_control + 1 / n_treatment))
    z_stat = (rate_treatment - rate_control) / se
    p_value = 2 * (1 - stats.norm.cdf(abs(z_stat)))
    z_crit = stats.norm.ppf(1 - alpha / 2)
    ci_se = np.sqrt(rate_control * (1 - rate_control) / n_control + rate_treatment * (1 - rate_treatment) / n_treatment)
    diff = rate_treatment - rate_control
    ci_lower = diff - z_crit * ci_se
    ci_upper = diff + z_crit * ci_se
    relative_lift = (rate_treatment - rate_control) / rate_control if rate_control > 0 else 0
    return {
        "test": "two_proportion_z_test",
        "control_rate": round(rate_control, 6),
        "treatment_rate": round(rate_treatment, 6),
        "absolute_lift": round(diff, 6),
        "relative_lift": round(relative_lift, 6),
        "z_statistic": round(z_stat, 4),
        "p_value": round(p_value, 6),
        "ci_lower": round(ci_lower, 6),
        "ci_upper": round(ci_upper, 6),
        "significant": bool(p_value < alpha),
        "n_control": n_control,
        "n_treatment": n_treatment
    }


def test_continuous(control, treatment, alpha):
    t_stat, p_value = stats.ttest_ind(treatment, control, equal_var=False)
    mean_control = control.mean()
    mean_treatment = treatment.mean()
    diff = mean_treatment - mean_control
    relative_lift = diff / mean_control if mean_control != 0 else 0
    n_control = len(control)
    n_treatment = len(treatment)
    se_diff = np.sqrt(control.var() / n_control + treatment.var() / n_treatment)
    z_crit = stats.t.ppf(1 - alpha / 2, df=n_control + n_treatment - 2)
    ci_lower = diff - z_crit * se_diff
    ci_upper = diff + z_crit * se_diff
    return {
        "test": "welch_t_test",
        "control_mean": round(mean_control, 6),
        "treatment_mean": round(mean_treatment, 6),
        "control_std": round(control.std(), 6),
        "treatment_std": round(treatment.std(), 6),
        "absolute_lift": round(diff, 6),
        "relative_lift": round(relative_lift, 6),
        "t_statistic": round(t_stat, 4),
        "p_value": round(p_value, 6),
        "ci_lower": round(ci_lower, 6),
        "ci_upper": round(ci_upper, 6),
        "significant": bool(p_value < alpha),
        "n_control": n_control,
        "n_treatment": n_treatment
    }


def test_multivariant(df, metric_col, variant_col, control, alpha, is_proportion):
    variants = [v for v in df[variant_col].unique() if v != control]
    groups = [df[df[variant_col] == v][metric_col].values for v in [control] + variants]
    if is_proportion:
        f_stat, p_value = stats.chi2_contingency(
            pd.crosstab(df[variant_col], df[metric_col])
        )[:2]
        overall_test = "chi_squared"
    else:
        f_stat, p_value = stats.f_oneway(*groups)
        overall_test = "one_way_anova"
    raw_pvalues = []
    comparisons = []
    for v in variants:
        control_data = df[df[variant_col] == control][metric_col]
        treatment_data = df[df[variant_col] == v][metric_col]
        if is_proportion:
            result = test_proportions(control_data, treatment_data, alpha)
        else:
            result = test_continuous(control_data, treatment_data, alpha)
        raw_pvalues.append(result["p_value"])
        comparisons.append((control, v, result))
    reject, corrected_pvals, _, _ = multipletests(raw_pvalues, alpha=alpha, method="holm")
    pairwise = []
    for i, (ctrl, trt, result) in enumerate(comparisons):
        result["p_value_corrected"] = round(float(corrected_pvals[i]), 6)
        result["significant_corrected"] = bool(reject[i])
        pairwise.append({"control": ctrl, "treatment": trt, **result})
    return {
        "test": overall_test,
        "f_statistic": round(float(f_stat), 4),
        "p_value_overall": round(float(p_value), 6),
        "significant_overall": bool(p_value < alpha),
        "correction_method": "holm_bonferroni",
        "pairwise": pairwise
    }