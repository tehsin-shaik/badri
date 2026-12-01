"""Hourly and patient-level metrics for early-warning scores."""
import numpy as np
import pandas as pd
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score

LEAD_WINDOW_H = 12


def ece(y, p, bins=10):
    edges = np.linspace(0, 1, bins + 1)
    idx = np.clip(np.digitize(p, edges) - 1, 0, bins - 1)
    out = 0.0
    for b in range(bins):
        m = idx == b
        if m.any():
            out += m.mean() * abs(y[m].mean() - p[m].mean())
    return out


def threshold_for_alert_rate(score, rate):
    """Score cut-off that puts about `rate` of patient-hours above it."""
    if rate <= 0:
        return np.inf
    return np.quantile(score, 1 - rate)


def evaluate(df, score, alert):
    """df needs pid, t, SepsisLabel, septic, t_sepsis, onset_known. score: risk, alert: 0/1 per hour."""
    y = df.SepsisLabel.to_numpy()
    out = {}
    out["auroc"] = float(roc_auc_score(y, score))
    out["auprc"] = float(average_precision_score(y, score))
    if 0 <= score.min() and score.max() <= 1 and len(np.unique(score)) > 2:
        out["brier"] = float(brier_score_loss(y, score))
        out["ece"] = float(ece(y, score))
    out["alert_hour_rate"] = float(alert.mean())

    d = pd.DataFrame({"pid": df.pid.to_numpy(), "t": df.t.to_numpy(), "a": alert,
                      "septic": df.septic.to_numpy(), "ts": df.t_sepsis.to_numpy(),
                      "known": df.onset_known.to_numpy()})

    # Septic patients with a placeable onset: first alert in the 12 h before onset.
    s = d[(d.septic == 1) & (d.known == 1)]
    win = s[(s.t <= s.ts) & (s.t >= s.ts - LEAD_WINDOW_H) & (s.a == 1)]
    first = win.groupby("pid").t.min()
    ts = s.groupby("pid").ts.first()
    out["n_septic"] = int(ts.size)
    out["sensitivity"] = float(first.size / max(ts.size, 1))
    lead = (ts.loc[first.index] - first)
    out["lead_median_h"] = float(lead.median()) if lead.size else np.nan

    # Non-septic patients: alert episodes (rising edges) per patient-day.
    n = d[d.septic == 0].copy()
    prev = n.groupby("pid").a.shift(fill_value=0)
    edges = ((n.a == 1) & (prev == 0)).sum()
    out["false_alerts_per_patient_day"] = float(edges / (len(n) / 24.0))
    out["nonseptic_ever_alerted"] = float(n.groupby("pid").a.max().mean())
    return out
