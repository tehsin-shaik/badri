"""Load the PhysioNet/CinC 2019 sepsis challenge data (hourly ICU records, hospitals A and B)."""
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd

VITALS = ["HR", "O2Sat", "Temp", "SBP", "MAP", "DBP", "Resp", "EtCO2"]
LABS = [
    "BaseExcess", "HCO3", "FiO2", "pH", "PaCO2", "SaO2", "AST", "BUN", "Alkalinephos",
    "Calcium", "Chloride", "Creatinine", "Bilirubin_direct", "Glucose", "Lactate",
    "Magnesium", "Phosphate", "Potassium", "Bilirubin_total", "TroponinI", "Hct", "Hgb",
    "PTT", "WBC", "Fibrinogen", "Platelets",
]
DEMO = ["Age", "Gender", "Unit1", "Unit2", "HospAdmTime"]
SITES = {"A": "training_setA", "B": "training_setB"}

# Challenge labels are shifted: SepsisLabel = 1 from t_sepsis - 6 h onwards.
LABEL_SHIFT_H = 6


def _read(args):
    path, site = args
    d = pd.read_csv(path, sep="|")
    d.insert(0, "pid", f"{site}_{path.stem}")
    d.insert(1, "site", site)
    d.insert(2, "t", np.arange(len(d), dtype=np.int32))
    return d


def load(root, cache=None, workers=8, limit=None):
    """Return one row per patient-hour with pid, site, t (hours since ICU admission) and t_sepsis."""
    if cache and Path(cache).exists():
        return pd.read_parquet(cache)
    jobs = [(p, s) for s, sub in SITES.items() for p in sorted((Path(root) / sub).glob("*.psv"))[:limit]]
    if not jobs:
        raise FileNotFoundError(f"no .psv files under {root}")
    with ProcessPoolExecutor(workers) as ex:
        df = pd.concat(ex.map(_read, jobs, chunksize=256), ignore_index=True)

    first = df[df.SepsisLabel == 1].groupby("pid").t.min()
    df["septic"] = df.pid.isin(first.index).astype(np.int8)
    df["t_sepsis"] = df.pid.map(first + LABEL_SHIFT_H).astype(float)  # NaN for non-septic
    # Patients labelled from their first hour have an onset we cannot place in time.
    df["onset_known"] = (df.pid.map(first).fillna(1) > 0).astype(np.int8)
    if cache:
        Path(cache).parent.mkdir(parents=True, exist_ok=True)
        df.to_parquet(cache)
    return df
