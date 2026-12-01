"""Step 1-2 baselines: Badri's rule vs gradient boosting, with and without simulated patch readings
at fixed sampling intervals, trained on one hospital and tested on the other.

    python scripts/run_baselines.py --root ~/data/physionet2019/training
"""
import argparse
import json
import sys
import time
from dataclasses import asdict, replace
from pathlib import Path

import matplotlib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

ML = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML))
from badri_ml import data, features, patch  # noqa: E402
from badri_ml import evaluate as ev  # noqa: E402
from badri_ml.energy import EnergyModel  # noqa: E402

INTERVALS = [1, 2, 4, 8, 12, 24]
SPLITS = [("A", "B"), ("B", "A")]


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


def fit(X, y, seed=0):
    m = HistGradientBoostingClassifier(
        max_iter=300, learning_rate=0.05, max_leaf_nodes=31, min_samples_leaf=100,
        l2_regularization=1.0, early_stopping=True, validation_fraction=0.1,
        n_iter_no_change=20, random_state=seed)
    return m.fit(X, y)


def run(name, X, df, rule_rate, train, test, **extra):
    tr, te = (df.site == train).to_numpy(), (df.site == test).to_numpy()
    m = fit(X[tr], df.SepsisLabel.to_numpy()[tr])
    thr = ev.threshold_for_alert_rate(m.predict_proba(X[tr])[:, 1], rule_rate[train])
    p = m.predict_proba(X[te])[:, 1]
    res = ev.evaluate(df[te], p, (p >= thr).astype(int))
    res.update(model=name, train=train, test=test, n_features=X.shape[1], **extra)
    log(name, f"{train}->{test}", {k: round(v, 3) for k, v in res.items() if isinstance(v, float)})
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=str(Path.home() / "data/physionet2019/training"))
    ap.add_argument("--cache", default=str(ML / "data/physionet2019.parquet"))
    ap.add_argument("--limit", type=int, default=None, help="patients per hospital (smoke test)")
    ap.add_argument("--out", default=str(ML / "results"))
    ap.add_argument("--no-sweep", action="store_true")
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    cache = None if a.limit else a.cache

    df = data.load(a.root, cache=cache, limit=a.limit)
    log("rows", len(df), "patients", df.pid.nunique(), "septic", df.groupby("pid").septic.first().sum())
    E = features.ehr_features(df)
    log("ehr features", E.shape)

    rows, rule_rate = [], {}
    for train, test in SPLITS:
        rule_rate[train] = float(E.badri_rule[df.site == train].mean())
    for _, test in SPLITS:
        te = (df.site == test).to_numpy()
        r = ev.evaluate(df[te], E.badri_rule.to_numpy()[te], E.badri_rule.to_numpy()[te].astype(int))
        r.update(model="badri_rule", train="-", test=test, n_features=0)
        rows.append(r)
        log("badri_rule", test, {k: round(v, 3) for k, v in r.items() if isinstance(v, float)})

    for train, test in SPLITS:
        rows.append(run("gbm_ehr", E.to_numpy(), df, rule_rate, train, test))

    energy = EnergyModel()
    cfg = patch.PatchConfig()
    sim = patch.simulate(df, cfg)
    log("patch simulated")

    def patch_X(sim_, k, with_ehr=True):
        P = features.patch_features(df, patch.sample_every(df, sim_, k, cfg.markers), cfg.markers)
        if with_ehr:
            return np.hstack([E.to_numpy(), P.to_numpy()])
        return np.hstack([P.to_numpy(), E[["ICULOS"]].to_numpy()])

    for k in INTERVALS:
        X = patch_X(sim, k)
        for train, test in SPLITS:
            rows.append(run("gbm_ehr_patch", X, df, rule_rate, train, test, interval_h=k,
                            lead_max_h=cfg.lead_max_h, energy_mJ_day=energy.per_day_mJ(len(cfg.markers), k)))
    X = patch_X(sim, 1, with_ehr=False)
    for train, test in SPLITS:
        rows.append(run("gbm_patch_only", X, df, rule_rate, train, test, interval_h=1,
                        lead_max_h=cfg.lead_max_h, energy_mJ_day=energy.per_day_mJ(len(cfg.markers), 1)))

    if not a.no_sweep:
        for lm in [0.0, 6.0, 24.0]:
            s2 = patch.simulate(df, replace(cfg, lead_max_h=lm))
            for k in [1, 4]:
                rows.append(run("gbm_ehr_patch", patch_X(s2, k), df, rule_rate, "A", "B", interval_h=k,
                                lead_max_h=lm, energy_mJ_day=energy.per_day_mJ(len(cfg.markers), k)))

    res = pd.DataFrame(rows)
    res.to_csv(out / "metrics.csv", index=False)
    (out / "config.json").write_text(json.dumps({"patch": asdict(cfg), "markers": patch.MARKERS,
                                                 "energy": asdict(energy), "rule_alert_hour_rate": rule_rate},
                                                indent=2, default=str))
    plots(res, df, sim, cfg, out)
    log("done")


def plots(res, df, sim, cfg, out):
    main = res[(res.model == "gbm_ehr_patch") & (res.lead_max_h == cfg.lead_max_h)]
    fig, axes = plt.subplots(1, 3, figsize=(15, 4.2))
    for ax, metric, label in zip(axes, ["auprc", "sensitivity", "lead_median_h"],
                                 ["AUPRC (hourly)", "Septic patients warned (matched alert burden)",
                                  "Median warning before onset (h)"]):
        for (train, test), c in zip(SPLITS, ["tab:blue", "tab:orange"]):
            m = main[main.test == test].sort_values("energy_mJ_day")
            ax.plot(m.energy_mJ_day, m[metric], "o-", color=c, label=f"EHR + patch, {train}→{test}")
            for _, r in m.iterrows():
                ax.annotate(f"{int(r.interval_h)}h", (r.energy_mJ_day, r[metric]), fontsize=7,
                            xytext=(3, 3), textcoords="offset points")
            e = res[(res.model == "gbm_ehr") & (res.test == test)][metric].iloc[0]
            ax.axhline(e, color=c, ls="--", lw=1, label=f"EHR only, {train}→{test}")
            rr = res[(res.model == "badri_rule") & (res.test == test)][metric].iloc[0]
            ax.axhline(rr, color=c, ls=":", lw=1, label=f"Badri rule, test {test}")
        ax.set_xscale("log")
        ax.set_xlabel("Patch energy per day (mJ, illustrative)")
        ax.set_title(label, fontsize=10)
    axes[0].legend(fontsize=7)
    fig.suptitle("Fixed-interval sampling: performance vs energy (simulated markers, lead_max = "
                 f"{cfg.lead_max_h:g} h)", fontsize=11)
    fig.tight_layout()
    fig.savefig(out / "fig_energy_tradeoff.png", dpi=140)
    plt.close(fig)

    sw = res[(res.model == "gbm_ehr_patch") & (res.test == "B") & res.interval_h.isin([1, 4])]
    if sw.lead_max_h.nunique() > 1:
        fig, ax = plt.subplots(figsize=(5.5, 4))
        for k, g in sw.groupby("interval_h"):
            g = g.sort_values("lead_max_h")
            ax.plot(g.lead_max_h, g.auprc, "o-", label=f"every {int(k)} h")
        ax.axhline(res[(res.model == "gbm_ehr") & (res.test == "B")].auprc.iloc[0], ls="--", c="k", lw=1,
                   label="EHR only")
        ax.set_xlabel("Assumed max. marker lead before onset (h)")
        ax.set_ylabel("AUPRC, A→B")
        ax.set_title("How much the result depends on the simulator", fontsize=10)
        ax.legend(fontsize=8)
        fig.tight_layout()
        fig.savefig(out / "fig_lead_sensitivity.png", dpi=140)
        plt.close(fig)

    # Example: a hospital-B septic patient whose simulated PCT rises well before onset.
    s = df[(df.site == "B") & (df.septic == 1) & (df.onset_known == 1) & (df.t_sepsis > 36)]
    pct = sim.loc[s.index, "PCT_blood"]
    risen = s.t.where(pct > 3 * pct.groupby(s.pid).transform("min"))
    lead = (s.t_sepsis - risen.groupby(s.pid).transform("min")).groupby(s.pid).first().dropna()
    pid = lead.sort_values().index[-1] if len(lead) else df.pid.iloc[0]
    g = df[df.pid == pid]
    g = g[g.t >= g.t_sepsis.iloc[0] - 48]
    fig, axes = plt.subplots(len(cfg.markers) + 1, 1, figsize=(9, 8), sharex=True)
    for ax, mk in zip(axes, cfg.markers):
        ax.plot(g.t, sim.loc[g.index, f"{mk}_blood"], c="k", lw=1, label="blood (simulated)")
        r4 = patch.sample_every(g, sim.loc[g.index], 4, [mk])[mk]
        ax.plot(g.t, sim.loc[g.index, f"{mk}_isf"], ".", c="tab:blue", ms=3, label="patch, hourly")
        ax.plot(g.t, r4, "o", c="tab:red", ms=4, label="patch, every 4 h")
        ax.set_ylabel(f"{mk} ({patch.MARKERS[mk]['unit']})", fontsize=8)
        ax.axvline(g.t_sepsis.iloc[0], c="tab:red", ls="--", lw=1)
    axes[0].legend(fontsize=7)
    axes[-1].plot(g.t, g.HR, label="HR")
    axes[-1].plot(g.t, g.Resp, label="Resp")
    axes[-1].axvline(g.t_sepsis.iloc[0], c="tab:red", ls="--", lw=1, label="Sepsis-3 onset (label)")
    axes[-1].legend(fontsize=7)
    axes[-1].set_xlabel("Hours since ICU admission")
    fig.suptitle(f"Real vitals + simulated patch markers, patient {pid}", fontsize=10)
    fig.tight_layout()
    fig.savefig(out / "fig_example_patient.png", dpi=140)
    plt.close(fig)


if __name__ == "__main__":
    main()
