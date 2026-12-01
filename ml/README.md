# Badri ML: rule vs learned models, with simulated patch markers

Software-only study for the Badri concept. No hardware is built or validated here.

**Question.** Under a fixed energy budget, how often does the patch need to read and transmit
before early-warning quality drops, and can a learned model beat Badri's hand-written rule?

## Data

- **Real:** [PhysioNet 2019 sepsis challenge](https://physionet.org/content/challenge-2019/1.0.0/)
  (40,336 ICU stays, hospitals A and B, hourly vitals and labs). Open access.
- **Simulated:** IL-6, PCT and presepsin patch readings generated per real patient in
  `badri_ml/patch.py` from published ranges and kinetics, plus noise, drift and dropout.
  Non-septic patients get sterile-inflammation episodes so a rise is not a perfect label.

Results that use simulated markers test the *method*, not clinical validity. Energy numbers come
from placeholder constants in `badri_ml/energy.py`, not from a real device.

## Run

```bash
pip install -r requirements.txt
python scripts/run_baselines.py --data /path/to/physionet2019 --out results
python scripts/summarize.py results
```

`--limit N` loads N patients per hospital for a quick smoke run.

## What is compared

| Model | Inputs |
|---|---|
| `badri_rule` | Badri's rule ported from `src/engine.js` (qSOFA ≥ 2, lactate ≥ 4, or lactate ≥ 2 with qSOFA ≥ 1). GCS is not in PhysioNet, so qSOFA uses RR and SBP only |
| `gbm_ehr` | Gradient boosting on real vitals, labs and their recent trends |
| `gbm_ehr_patch` | `gbm_ehr` plus simulated patch readings taken every 1–24 h |
| `gbm_patch_only` | Simulated patch readings only |

Models train on one hospital and are tested on the other. Learned models get an alert threshold
that matches the rule's alert rate on the training hospital, so alert burden is comparable.
Onset is the first `SepsisLabel` hour plus 6 h (PhysioNet labels start 6 h early); a warning
counts if it fires within 12 h before onset.

## Known limits

- The simulator decides how early markers rise (`lead_max_h`), so the patch gain partly reflects
  that choice. The sensitivity sweep reports how results change with it.
- The skin-fluid/blood ratio (0.52) was measured only for CRP in neonatal rats.
- Sepsis-3 labels in PhysioNet are noisy and derived from the same vitals and labs used as inputs.
- Even with `lead_max_h = 0` (markers only rise at onset), the patch adds AUROC (0.82 vs 0.76),
  because hours at and after onset are still scored. Report pre-onset-only metrics before
  claiming any early-warning gain from the patch.

## Results (full data, 40,336 patients)

Full tables: [`results/summary.md`](results/summary.md). Train on A, test on B:

| Model | AUROC | AUPRC | Septic warned ≤12 h before onset | False alerts / patient-day |
|---|---|---|---|---|
| Badri rule | 0.54 | 0.02 | 34% | 0.46 |
| GBM, real vitals and labs | 0.76 | 0.06 | 49% | 0.09 |
| GBM + simulated patch, every 1 h | 0.91 | 0.41 | 92% | 0.33 |
| GBM + simulated patch, every 12 h | 0.81 | 0.20 | 63% | 0.12 |

![Energy trade-off](results/fig_energy_tradeoff.png)

Only the first two rows use real data alone. Patch rows depend on the simulator.
