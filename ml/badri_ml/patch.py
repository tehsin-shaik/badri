"""Semi-synthetic patch readings for real PhysioNet patients.

No public dataset has continuous IL-6, PCT or presepsin, so this module generates them from each
patient's real course. Every number below is an assumption; the ones tied to a source say so.
Results from these readings test methods, not clinical validity.

Model, per marker, per patient (hourly grid):
  blood(t) = base + A * x(t),   dx/dt = k_el * (stim(t - delay) - x),   k_el = ln2 / half-life
  stim = 1 while inflammation is active, else 0
  patch(t) = ISF/blood ratio * blood(t) * sensor gain drift * multiplicative noise, with dropouts

Septic patients: inflammation starts `lead` hours before the labelled Sepsis-3 onset,
lead ~ Uniform(0, lead_max_h). lead_max_h is the key knob: it sets how much warning the markers
can carry at all, so results should be reported across several values.
Non-septic patients: a fraction get a non-infectious (sterile) inflammation episode with a strong
IL-6 response but weak PCT/presepsin, so a raised marker is not the same thing as sepsis.
"""
from dataclasses import dataclass, field

import numpy as np
import pandas as pd

LN2 = np.log(2)

# base: typical non-infected ICU level (approximate, assumption)
# amp: median increase in sepsis, set near the sepsis-cohort medians in Zhou et al. 2025
#      (J Thorac Dis, doi:10.21037/jtd-24-1714): PSEP 913 pg/mL, PCT 1.32 ng/mL, IL-6 113 pg/mL
# amp_sigma: log-normal spread; their IQRs are very wide (PCT 0.23-11.69 ng/mL)
# half_life_h, delay_h: kinetics; PCT rises 3-4 h after the trigger, half-life 22-35 h
#      (PMC9807102 review); IL-6 and presepsin values are rough assumptions
MARKERS = {
    "IL6":  dict(unit="pg/mL", base=8.0,  amp=110.0, amp_sigma=1.2, half_life_h=4.0,  delay_h=0.0, sterile_frac=0.8),
    "PCT":  dict(unit="ng/mL", base=0.08, amp=1.3,   amp_sigma=1.5, half_life_h=24.0, delay_h=3.0, sterile_frac=0.1),
    "PSEP": dict(unit="pg/mL", base=300., amp=650.0, amp_sigma=1.0, half_life_h=5.0,  delay_h=1.0, sterile_frac=0.25),
}


@dataclass
class PatchConfig:
    lead_max_h: float = 12.0          # inflammation starts 0..lead_max_h before labelled onset
    weak_responder_frac: float = 0.2  # septic patients whose markers barely move
    weak_scale: float = 0.15
    sterile_frac: float = 0.3         # non-septic patients with a sterile inflammation episode
    episode_h: tuple = (24.0, 96.0)   # how long inflammation stays active
    isf_ratio: float = 0.52           # ISF/serum, CRP in neonatal rats (Li et al. 2026); assumed for all markers
    isf_ratio_sigma: float = 0.2
    noise_cv: float = 0.15
    drift_sd_per_h: float = 0.01      # random walk in log sensor gain
    dropout: float = 0.05
    markers: tuple = ("IL6", "PCT", "PSEP")
    seed: int = 0
    extra: dict = field(default_factory=dict)


def _blood(t, t_on, t_off, m, amp):
    """Closed-form first-order response on an hourly grid."""
    k = LN2 / m["half_life_h"]
    on, off = t_on + m["delay_h"], t_off + m["delay_h"]
    x = np.zeros_like(t, dtype=float)
    a = (t >= on) & (t < off)
    x[a] = 1 - np.exp(-k * (t[a] - on))
    b = t >= off
    peak = 1 - np.exp(-k * (off - on))
    x[b] = peak * np.exp(-k * (t[b] - off))
    return m["base"] + amp * x


def simulate(df, cfg=PatchConfig()):
    """Return a DataFrame aligned with df: true blood level `<M>_blood` and patch reading `<M>_isf`
    (taken every hour; subsample later for other intervals)."""
    rng = np.random.default_rng(cfg.seed)
    cols = {}
    for mk in cfg.markers:
        cols[f"{mk}_blood"] = np.full(len(df), np.nan)
        cols[f"{mk}_isf"] = np.full(len(df), np.nan)
    for (pid, septic, ts), g in df.groupby(["pid", "septic", "t_sepsis"], sort=False, dropna=False):
        n = len(g)
        t = g.t.to_numpy(dtype=float)
        dur = rng.uniform(*cfg.episode_h)
        scale = 1.0
        if septic:
            t_on = ts - rng.uniform(0, cfg.lead_max_h)
            if rng.random() < cfg.weak_responder_frac:
                scale = cfg.weak_scale
            sterile = False
        elif rng.random() < cfg.sterile_frac:
            t_on = rng.uniform(-24, max(n, 1))
            sterile = True
        else:
            t_on = np.inf
            sterile = False
        ratio = cfg.isf_ratio * np.exp(rng.normal(0, cfg.isf_ratio_sigma))
        gain = np.exp(np.cumsum(rng.normal(0, cfg.drift_sd_per_h, n)))
        for mk in cfg.markers:
            m = MARKERS[mk]
            amp = m["amp"] * np.exp(rng.normal(0, m["amp_sigma"])) * scale
            if sterile:
                amp *= m["sterile_frac"]
            base = m["base"] * np.exp(rng.normal(0, 0.3))
            blood = _blood(t, t_on, t_on + dur, {**m, "base": base}, amp)
            isf = ratio * blood * gain * np.exp(rng.normal(0, cfg.noise_cv, n))
            isf[rng.random(n) < cfg.dropout] = np.nan
            idx = g.index.to_numpy()
            cols[f"{mk}_blood"][idx] = blood
            cols[f"{mk}_isf"][idx] = isf
    return pd.DataFrame(cols, index=df.index)


def sample_every(df, readings, interval_h, markers):
    """Keep patch readings only every `interval_h` hours from ICU admission; NaN elsewhere."""
    keep = (df.t.to_numpy() % interval_h) == 0
    out = pd.DataFrame(index=df.index)
    for mk in markers:
        v = readings[f"{mk}_isf"].to_numpy().copy()
        v[~keep] = np.nan
        out[mk] = v
    return out
