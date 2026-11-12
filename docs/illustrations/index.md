# BADRI pitch illustrations

Five English illustrations for the 3rd MedBio Hackathon, Khalifa University. Each PNG is **2560 × 1440, 16:9**. The cream background, crimson/burgundy accents, muted labels, recurring device and deadpan black worker form one visual system.

The Ian Xiaohei illustration skill was located and read, including its style DNA, character, composition, prompt and QA references. Five separate built-in ImageGen drafts explored that language. Final artwork was then constructed as editable vector masters with deterministic text and geometry. User requirements take precedence over the skill's defaults for Chinese labels, white backgrounds and sparse annotation counts. Engineering clarity takes precedence over visual whimsy.

## Files and editing

- `01-the-gap.png` / `01-the-gap.svg`
- `02-what-badri-is.png` / `02-what-badri-is.svg`
- `03-into-the-skin.png` / `03-into-the-skin.svg`
- `04-one-reading.png` / `04-one-reading.svg`
- `05-catch-it-early.png` / `05-catch-it-early.svg`
- [contact-sheet.png](contact-sheet.png): all five in narrative order, read across each row.
- [generate.py](generate.py): editable text, geometry, palette and rendering source; run `python docs/illustrations/generate.py` from the repository root. Requires Pillow and Windows Segoe Print / Segoe UI fonts. It generates both the SVGs and PNGs. Edit this script to keep exports synchronized, or edit SVGs directly for independent revisions. SVG text remains editable and uses those fonts; PNGs have no font dependency.
- [generation-prompts.json](generation-prompts.json): complete five-prompt set used for the visual drafts; these are process references, not final artwork specifications.
- [layout-audit.json](layout-audit.json): final label strings, font sizes and horizontal bounds.

Every final label is at least 28 px. Fonts are generally 30–43 px for technical labels, with larger headlines and takeaways. PNGs are drawn at double resolution and downsampled for clean strokes, rather than enlarged from the ImageGen drafts. Every image includes the concept-prototype / not-a-medical-device footer. Needle drawings are representative, not a literal full-array count; the full 14-needle allocation is written on image 03. Needles are explicitly illustrated far larger than real.

## 01 — The gap between blood tests

**Caption:** A reassuring triage snapshot can miss deterioration before the next routine check.

**Alt text:** On a cream background, a black worker holds Fatima's triage card: age 34, two months after childbirth, chills and fast breathing, quick score 1 of 3, no triage alarm. Across a broad gap, a crimson qualitative deterioration curve crosses a dashed reassessment line before the next vitals or blood draw. The takeaway reads, “Sepsis can be missed in the gap.”

**Evidence status:** **Assumption / fictional scenario.** The curve has no clinical units or numeric timing and is not measured data. The repository describes checks often being hours apart, but does not establish a universal ED schedule. qSOFA nomenclature is literature-derived; Fatima's score and story are fictional.

**Suggested placement:** Opening problem sentence: “Fatima arrives with one warning sign; without Badri, she waits for the next routine check while her condition changes in the gap.”

**Repository basis:** [README: Why and Honest limits](../../README.md); [engine: Fatima case](../../src/engine.js); [home: How it works](../../src/home.html).

## 02 — What Badri is

**Caption:** Keep the Reader cover and Electronics module; replace the Sensing array and Adhesive base.

**Alt text:** A black worker lifts the Reader cover above an exploded four-layer Badri patch. Reader cover and Electronics module are marked Reusable. Sensing array and Adhesive base are marked Disposable. A Bluetooth LE arrow leads toward a sketch of the Clinician dashboard. The takeaway reads, “Disposable sensing. Reusable electronics.”

**Evidence status:** **Design target.** Layer names, intended reuse and system architecture come from the repository, not validated material, lifetime, sealing, cost or cleaning performance. The front-elevation geometry and representative needle silhouettes are illustrative.

**Suggested placement:** Product reveal sentence: “Badri combines a disposable microneedle patch, a reusable reader, and a clinician dashboard; we discard the sensing layers and keep the electronics.”

**Repository basis:** [README: What Badri is](../../README.md); [product: PART_INFO, device model and tour](../../src/product.js); [exploded screenshot](../exploded.jpg).

## 03 — Into the skin

**Caption:** Proposed 0.7 mm tips sample interstitial fluid in the dermis; the chosen markers move earlier than CRP.

**Alt text:** A skin cross-section shows the Epidermis, Dermis with Interstitial fluid, Fat, and Larger blood vessels below representative needle tips. A 0.7 mm bracket is marked Design target. A worker inspects the fluid with a magnifier. The stated full array is 14 needles: two per marker, two Ag/AgCl reference, two counter and two anchors. At right, lactate is linked to the hour-1 sepsis bundle and lactate oxidase producing current; IL-6 peaks within 2 hours, presepsin rises within 2–3 hours, and PCT rises within 2–4 hours. Protein sensors are marked under investigation. CRP is excluded because it rises over 1–2 days.

**Evidence status:** **Literature timing as stated in the repository + design targets + anatomical assumption.** The timing statements are not BADRI measurements and are not validated interstitial-fluid timing. The repository does not provide traceable primary literature citations for each biomarker time; those claims need source validation before a scientific publication. Lactate's hour-1 bundle association is not a claim that lactate rises within one hour. Protein sensing is proposed and under investigation. Nominal needle length does not establish achieved insertion depth or guarantee vessel avoidance; anatomy varies. No claim of being painless or incapable of bleeding is made.

**Suggested placement:** Sensing explanation sentence: “The proposed tips stop in the fluid around skin cells, where we target early markers without a blood draw; lactate comes first, while the protein sensors remain under investigation.”

**Repository basis:** [README: What the needles read, Into the skin, Honest limits](../../README.md); [product: BIO, SUPPORT and skin tour](../../src/product.js); [skin screenshot](../skin.jpg); [needle screenshot](../needles.jpg).

## 04 — One reading

**Caption:** Follow one proposed reading from the sensing needle through the reader to the dashboard.

**Alt text:** A left-to-right sequence shows the Sensing array, an 8-channel selector TI TMUX1108 with address bits A2 A1 A0, the TI LMP91000 potentiostat or equivalent, a transimpedance amplifier plus filtering, and the Seeed XIAO nRF52840 controller with Bluetooth LE, ending at the Clinician dashboard. A worker operates the selector. The patch reads every 5 minutes and the dashboard re-scores every 15 minutes. Reference and counter electrodes connect directly to the potentiostat. The takeaway reads, “One sequence. Repeated automatically.”

**Evidence status:** **Design target.** These are proposed components and intervals, not a built or verified multi-analyte electrochemical system. No measurement, calibration, wireless delivery or assay speed is claimed. The diagram is a conceptual chain, not a production circuit schematic. The final allocation of amplification, filtering and assay-specific measurement functions needs engineering validation. The reference/counter connection is stated explicitly so the main selector flow is not read as switching those electrodes.

**Suggested placement:** Engineering sentence: “Every five minutes, the proposed reader selects a sensing channel, measures and conditions its signal, and sends it over Bluetooth; Badri re-scores every fifteen minutes.”

**Repository basis:** [README: One reading](../../README.md); [product: COMP and CHAIN](../../src/product.js); [engine: PATCH_SAMPLE and rescore](../../src/engine.js); [reading screenshot](../reading.jpg); [dashboard screenshot](../dashboard.jpg).

## 05 — Catch it early

**Caption:** Explicit demo alert rules lead to an acknowledgement-based escalation policy.

**Alt text:** A qSOFA quick-score card gives one point each for breathing at least 22 per minute, systolic blood pressure at most 100 mmHg, and new confusion. The alert card states quick score at least 2, or lactate at least 2 mmol/L with at least one quick-score point, or lactate at least 4 mmol/L alone. Fatima's fictional lactate trace rises from 1.6 to 2.3 mmol/L over 25 minutes, crossing the 2 mmol/L line with quick score 1 of 3. An alert occurs at the next re-score. A black worker rings the escalation bell. A proposed ladder pages Ward nurse, ER doctor, Responsible physician and ICU team, with five minutes without acknowledgement before each next page. The pitch scenario ends with antibiotics within the first hour and “Caught before her blood pressure fell.”

**Evidence status:** **Literature: qSOFA components / thresholds; design target: combined alert logic and five-minute ladder; assumption: fictional patient trace and treatment outcome.** The rules support reassessment and do not diagnose sepsis. Full SOFA from blood tests follows. No sensitivity, specificity, survival benefit or treatment-time improvement has been measured. Antibiotics in the first hour is a fictional pitch outcome, not a device guarantee.

**Suggested placement:** Clinical workflow and payoff sentences: “With one quick-score point, Fatima's rising lactate crosses our demo alert line. The alarm pages the next person until someone acknowledges. In this fictional scenario, antibiotics start in the first hour—caught before her blood pressure fell.”

**Repository basis:** [product: LAC_LINE, mockCard, alert copy](../../src/product.js); [engine: qsofa, monitorRule, raiseAlert, Fatima case](../../src/engine.js); [README: Scoring and escalation](../../README.md).

## Unresolved assumptions and repository differences

1. **Escalation timing differs.** The requested illustration follows the pitch / README policy: Ward nurse → ER doctor → Responsible physician → ICU team, five minutes per unacknowledged step. In `src/engine.js`, `ACK_WINDOW = 5` pages the ER doctor; `SECOND_WINDOW = 10` then pages the responsible physician and ICU simultaneously if unanswered. The illustration is labelled “Proposed” and says engine timing differs. No engine changes were made.
2. **The 25-minute trace is a dashboard illustration, not the simulated case trajectory.** Image 05 uses `src/product.js`'s `LAC_LINE = [1.6, 1.7, 1.75, 1.85, 2.1, 2.3]`, five minutes apart. The engine's Fatima case starts at lactate 1.7 and uses different time keys. Those two repository narratives are not presented as one measured dataset. No exact alert minute is asserted: crossing a sampled threshold and the next scheduled re-score are different events.
3. **Interstitial-fluid performance is unknown.** Biomarker transport lag, concentration, interference, drift, sensitivity, duplicate-channel handling and protein assay regeneration / repeat-read feasibility remain unvalidated. The 8-channel selector's specific channel allocation differs between component prose and duplicate-needle read-cycle code; the illustrations name the part without inventing a channel map.
4. **Anatomical placement is a design target.** Needles are nominally 0.7 mm long; insertion and vascular proximity vary with site, force and skin anatomy. Larger vessels are drawn below tips in the illustrative target geometry, not as a safety guarantee.
5. **Clinical interpretation needs validation.** qSOFA is presented as the repository's quick score, not as a stand-alone diagnostic or a validated wearable screening strategy. The combined lactate thresholds, re-score schedule and escalation windows are demo design values. Translating blood-based thresholds to skin-fluid readings has not been established.
6. **Literature timing needs traceable references.** The repository states the marker timing ranges but does not cite a primary source for each. This deliverable reproduces those ranges with that limitation, without adding new specifications or clinical claims.

The repository's broad statement about no wearable sepsis patch on the market was not independently researched and is not reproduced in the artwork. This work used repository evidence and the supplied brief; it is not a new literature review.

## Verification

Inspected all five final PNGs at full 2560 × 1440 resolution for spelling, readable English text, exact part names, quick-score naming, flow direction, anatomical placement, units, evidence tags and scientific overclaims. Corrected the small reader's chip geometry after the first inspection, then re-rendered and rechecked. The final contact sheet was inspected as well. Programmatic checks confirm 16:9 PNG dimensions, editable SVG validity, all label sizes ≥ 28 px, and labels within horizontal margins. Only `docs/illustrations/` was added; no commit, push or publication was performed.
