# Badri (بدري) — sepsis early-warning simulation

Live demo: https://badri-sepsis.vercel.app

Two pages:

- **Prototype** (`index.html`): a 3D product page for the Badri patch. The device explodes into its four layers as you scroll (reader cover, electronics module, sensing array, adhesive base). Click a part to look inside: the needle view lets you pick a biomarker and see its proposed role and sensing mechanism, the electronics view follows a signal from needle to Bluetooth, and a guided tour plays through everything.
- **Simulation** (`simulation.html`): a 3D walk-through of how Badri catches sepsis early: triage vitals give a quick score, a near-threshold patient gets the Badri patch and reader, the score is re-checked on a schedule, and an alert escalates nurse → ER doctor → responsible physician / ICU while the first-hour clock runs.

Built for the 3rd MedBio Hackathon, Khalifa University, November 2026.

**This is a concept demo, not a medical device.** The thresholds are demo thresholds and the patient cases are made up. The prototype page shows a concept design: part names, materials and components are proposals, the geometry is illustrative and the needles are drawn far larger than real.

## Files
- `index.html`, `simulation.html`: the built pages (what Vercel serves)
- `assets/`: the Badri mark, avatars, textures and animation clips
- `src/`: the source. Prototype page: `home.html` is the page shell and `product.js` the 3D device, exploded view, detail views and tour. Simulation: `engine.js` holds the scoring and case logic, `world.js` the 3D hospital, `avatars.js` the people, `ui.js` the controls, and `app.html` the page shell

## Rebuild after editing `src/`
```
python3 src/build.py
```

## Credits
People are from the Microsoft Rocketbox Avatar Library (MIT licence, see `ROCKETBOX-LICENSE.md`). 3D engine: three.js.
