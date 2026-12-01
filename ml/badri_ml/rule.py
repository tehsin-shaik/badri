"""Python port of Badri's alert rule (src/engine.js, monitorRule).

PhysioNet 2019 has no GCS, so qSOFA here uses only breathing rate and systolic BP (max 2).
Lactate comes from real blood draws, carried forward up to 24 h.
"""
import numpy as np


def qsofa(rr, sbp):
    return (np.nan_to_num(rr, nan=0) >= 22).astype(int) + (np.nan_to_num(sbp, nan=999) <= 100).astype(int)


def badri_alert(rr, sbp, lac):
    q = qsofa(rr, sbp)
    lac = np.nan_to_num(lac, nan=0)
    return ((q >= 2) | (lac >= 4) | ((lac >= 2) & (q >= 1))).astype(int)
