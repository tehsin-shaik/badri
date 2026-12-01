"""Hour-by-hour features using only information available up to that hour."""
import numpy as np
import pandas as pd

from .data import DEMO, LABS, VITALS
from .rule import badri_alert, qsofa

ROLL_H = 6


def _hours_since(df, col):
    seen = df.t.where(df[col].notna())
    return df.t - seen.groupby(df.pid).ffill()


def ehr_features(df):
    """Real vitals, labs and demographics."""
    g = df.groupby("pid", sort=False)
    f = pd.DataFrame(index=df.index)
    ff = g[VITALS + LABS].ffill()
    for c in VITALS:
        f[c] = ff[c]
        r = ff[c].groupby(df.pid).rolling(ROLL_H, min_periods=1)
        f[f"{c}_mean6"] = r.mean().reset_index(level=0, drop=True)
        f[f"{c}_min6"] = r.min().reset_index(level=0, drop=True)
        f[f"{c}_max6"] = r.max().reset_index(level=0, drop=True)
        f[f"{c}_d6"] = ff[c] - ff[c].groupby(df.pid).shift(ROLL_H)
    for c in LABS:
        f[c] = ff[c]
        f[f"{c}_age"] = _hours_since(df, c)
    for c in DEMO:
        f[c] = df[c]
    f["ICULOS"] = df.ICULOS
    lac = ff.Lactate.where(f.Lactate_age <= 24)
    f["qsofa"] = qsofa(ff.Resp.to_numpy(), ff.SBP.to_numpy())
    f["badri_rule"] = badri_alert(ff.Resp.to_numpy(), ff.SBP.to_numpy(), lac.to_numpy())
    return f.astype(np.float32)


def patch_features(df, sampled, markers):
    """From sparse patch readings: last value, change since previous reading, slope, reading age."""
    f = pd.DataFrame(index=df.index)
    pid = df.pid
    for mk in markers:
        v = np.log(sampled[mk])
        seen_t = df.t.where(v.notna())
        last = v.groupby(pid).ffill()
        last_t = seen_t.groupby(pid).ffill()
        # previous reading: value of the last reading strictly before the current last one
        obs = pd.DataFrame({"pid": pid, "v": v, "t": seen_t}).dropna()
        obs["pv"] = obs.groupby("pid").v.shift()
        obs["pt"] = obs.groupby("pid").t.shift()
        obs["p2v"] = obs.groupby("pid").v.shift(2)
        obs["p2t"] = obs.groupby("pid").t.shift(2)
        prev = obs[["pv", "pt", "p2v", "p2t"]].reindex(df.index).groupby(pid).ffill()
        f[f"{mk}_log"] = last
        f[f"{mk}_age"] = df.t - last_t
        f[f"{mk}_delta"] = last - prev.pv
        f[f"{mk}_slope"] = (last - prev.p2v) / (last_t - prev.p2t)
        f[f"{mk}_max_log"] = v.groupby(pid).cummax().groupby(pid).ffill()
        f[f"{mk}_rise_from_min"] = last - v.groupby(pid).cummin().groupby(pid).ffill()
    return f.astype(np.float32)
