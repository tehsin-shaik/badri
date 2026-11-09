<p align="center">
  <img src="assets/badri-mark.svg" alt="Badri" width="88">
</p>

<h1 align="center">Badri (بدري)</h1>

<p align="center"><strong>Sepsis, caught between blood tests.</strong><br>
A disposable microneedle patch, a reusable reader and a clinician dashboard that keep re-scoring an emergency-department patient while the blood tests are still hours apart.</p>

<p align="center">
  <a href="#the-prototype-page">Prototype page</a> ·
  <a href="#the-simulation">Simulation</a> ·
  <a href="#how-badri-works">How it works</a> ·
  <a href="#run-it-locally">Run it locally</a>
</p>

<p align="center">
  <img src="docs/hero.jpg" alt="Badri prototype page: the assembled patch on a cream background with the headline 'Sepsis, caught between blood tests.'" width="900">
</p>

> **Built for the 3rd MedBio Hackathon, Khalifa University, November 2026.**
> Badri is a concept prototype, not a medical device. Part names, materials and components are proposals from our research; the 3D geometry is illustrative (needles are drawn far larger than real); the alert thresholds are demo values to be set with clinicians; the patient cases are fictional.

---

## Why

Sepsis kills when it is noticed late. In an emergency department a patient is scored on arrival, then re-checked when the next round of vitals or the next blood draw comes around, often hours later. A patient who is "close to the line" at triage can cross it in that gap.

Our pitch starts with **Fatima**: 34, two months after giving birth, chills and fast breathing. One borderline sign at triage: not enough for an alarm. Nobody was watching the gap, and she died of sepsis that was diagnosed too late.

**Value proposition.** For emergency department clinicians who need to identify sepsis quickly when patients arrive, Badri is a disposable microneedle patch with a clinician dashboard that provides additional information between blood biomarkers and supports timely reassessment and escalation. There are currently no wearable patches for sepsis on the market.

## What Badri is

| | Part | Role | |
|---|---|---|---|
| 01 | **Reader cover** | Low-profile, splash-proof shell with the Badri mark and a status light | Reusable |
| 02 | **Electronics module** | Selector, potentiostat, signal conditioning, microcontroller with Bluetooth, battery | Reusable |
| 03 | **Sensing array** | 14 microneedles on a flexible backing with gold traces; the only part that touches the skin fluid | Disposable |
| 04 | **Adhesive base** | Skin-safe adhesive with a window for the needles; clicks the array onto the reader | Disposable |

<p align="center">
  <img src="docs/exploded.jpg" alt="Exploded view of the patch: reader cover, electronics module, sensing array and adhesive base, each labelled reusable or disposable" width="900">
</p>

Only the array and adhesive are thrown away after use. Everything electronic stays in the reader, which is where the per-patient cost does not sit.

## How Badri works

### 1. What the needles read

Fourteen 0.7 mm needles: two per biomarker, two reference, two counter, two anchors. The four biomarkers were chosen because they are the **earliest sepsis signals that move**, hours before a patient looks sick, and because they are present in the interstitial fluid under the skin, so no blood draw is needed.

| Biomarker | Why | Timing | How the needle senses it |
|---|---|---|---|
| **Lactate** (initial target) | Metabolic stress; already part of the hour-1 sepsis bundle | continuous | Enzyme sensor: lactate oxidase on the tip turns lactate into a small current |
| **PCT** (procalcitonin) | Rises with bacterial infection | within 2–4 h | Antibody sandwich on a nanostructured gold electrode; a redox tag gives a current peak |
| **IL-6** | Early inflammation messenger | peaks within 2 h | Same antibody sandwich, tuned for pg/mL levels |
| **Presepsin** | Released when immune cells meet bacteria | within 2–3 h | Engineered binders (affimers) on carbon; binding changes the surface charge |

Supporting needles: Ag/AgCl **reference**, **counter**, and non-sensing **anchors** that hold the array steady. CRP was left out of the patch because it rises over 1–2 days; it suits home monitoring after discharge, not the first hours. Blood-cell ratios (NLR, PLR) and CK-MB stay in the lab.

<p align="center">
  <img src="docs/needles.jpg" alt="Needle close-up: the 14-needle array with a selected lactate needle, and a panel explaining how the enzyme coating senses lactate" width="900">
</p>

### 2. Into the skin

Each needle passes through the epidermis and stops in the dermis, in the interstitial fluid around the cells. The larger blood vessels sit deeper than the tips, so wearing Badri is closer to a sticker than an injection, and the markers are read once they have crossed from the blood into the skin fluid.

<p align="center">
  <img src="docs/skin.jpg" alt="Cut-away of the skin under the patch: epidermis, dermis with interstitial fluid, fat, larger blood vessels below the dashed 0.7 mm needle-tip line" width="900">
</p>

### 3. One reading

The reader runs the sequence a microcontroller would: an 8-channel **selector** (TI TMUX1108, picked by address bits A2 A1 A0) connects one sensing needle at a time to the **potentiostat** (TI LMP91000 or equivalent), which holds it at the right voltage against the reference needle and measures the tiny current; a transimpedance amplifier and digital filtering clean it up; the **controller** (Seeed XIAO nRF52840) applies calibration, uses the duplicate needle for error checks and drift correction, and sends the result over **Bluetooth Low Energy**. The patch reads every 5 minutes.

<p align="center">
  <img src="docs/reading.jpg" alt="One-reading step: the selector steps through the sensor needles, a card shows channel S4, PCT needle 2, address bits and a signal trace, and a lactate chart approaches the alert line" width="900">
</p>

### 4. Scoring and escalation

Badri does not diagnose sepsis; it tells the right person to look again, early.

- **Quick score** (qSOFA, Sepsis-3): one point each for fast breathing (≥ 22/min), low blood pressure (systolic ≤ 100) and new confusion.
- **Who gets a patch:** anyone near the line at triage (quick score 1, or SIRS-like signs with suspected infection).
- **Re-score every 15 minutes** (adjustable) from the quick score and the patch lactate.
- **Sepsis alert when** the quick score reaches 2, **or** lactate ≥ 2 mmol/L with one quick-score point, **or** lactate ≥ 4 on its own.
- **The alarm climbs:** ward nurse → ER doctor → responsible physician → ICU team, moving to the next person if nobody acknowledges within 5 minutes, while the first-hour bundle clock (cultures, lactate, antibiotics, fluids) runs. Blood tests for the full SOFA score confirm sepsis when they come back, by which time treatment is already running.

<p align="center">
  <img src="docs/dashboard.jpg" alt="Dashboard panel with a mock clinician card: Fatima, 34, quick score 1 of 3, lactate 2.3 crossing the alert line, status 'Sepsis alert · ward nurse notified'" width="900">
</p>

## The prototype page

`index.html` is a 3D product page built with three.js.

- **Hero:** the assembled patch, rotating; drag to explore.
- **Scroll:** the patch explodes into its four layers, each labelled reusable or disposable. Click any part to look inside.
- **Close-ups:** *Reader cover* (lift it off), *Electronics module* (pick a component or "Follow the signal" from needle to dashboard), *Sensing array* (pick a biomarker or supporting electrode; "What it reads" summarises patch vs reader vs lab), *Adhesive base* (watch the array placed in the window).
- **Guided tour:** 16 timed steps, about a minute, with pause, next, back and exit. It ends on Fatima's case with a button into the simulation. Arrow keys skip; space pauses.

## The simulation

`simulation.html` is a 3D walk-through of an emergency department: entrance, triage, ward beds, nurse station and ICU doors, with animated staff and patients.

- **After childbirth** (default): Fatima, 34, chills and fast breathing two months after giving birth. One borderline sign at triage; the patch catches the change before her blood pressure falls.
- **ER walk-in:** a classic presentation where the nurse is busy and the escalation ladder does its job.
- **Healthy check-up:** a routine patient who never crosses the line, so you can see Badri stay quiet.
- **Try it:** your patient. Move the sliders, push the vitals over the line, and watch the score, the alert and the first-hour clock.

Every case shows the timeline, what the dashboard would display, and a side-by-side "without Badri" note: when the next routine check would have happened.

<p align="center">
  <img src="docs/simulation.jpg" alt="The simulation: a 3D emergency department with the patient card for Fatima, quick score and lactate, and the timeline of events" width="900">
</p>

## Run it locally

No build tools or packages are needed to view the pages; they load three.js from a CDN.

```bash
python3 -m http.server 8000
# open http://localhost:8000/ (prototype) and http://localhost:8000/simulation.html
```

After editing anything in `src/`, rebuild the two pages:

```bash
python3 src/build.py
```

## Project layout

```
index.html         built prototype page (deployed as-is)
simulation.html    built simulation page
src/
  home.html        prototype page shell, copy and CSS
  product.js       3D device, exploded view, close-ups, skin cut-away, read cycle, guided tour
  app.html         simulation page shell and CSS
  engine.js        cases, qSOFA / SOFA scoring, alert rules, escalation timeline
  world.js         3D hospital and camera
  avatars.js       people and animation
  ui.js            controls, tabs, speed, patient card
  build.py         inlines src/ into the two HTML files
assets/            Badri mark (SVG), avatars, textures, animation clips
docs/              screenshots used in this README
```

## Honest limits

- Concept demo. Nothing here has been tested on a person, and the patch is not a validated diagnostic.
- Sensing chemistries for PCT, IL-6 and presepsin are "under investigation": the page shows the proposed mechanism, not measured performance.
- Interstitial fluid lags blood, more so for the proteins than for lactate; the dashboard shows trends, not blood-equivalent values.
- Thresholds, re-score interval and escalation windows are demo values.

## Credits

Scores: Sepsis-3 (Singer et al., JAMA 2016); SOFA bands as tabulated by the MSD Manual. 3D: three.js. People in the simulation are from the Microsoft Rocketbox Avatar Library (MIT licence, see `ROCKETBOX-LICENSE.md`).
