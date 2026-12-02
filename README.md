# Hypothesis Lab

**[Open the research workbench](https://gaganajain.github.io/hypothesis-lab/)** · **[Watch the 90-second pendulum demo](https://gaganajain.github.io/hypothesis-lab/media/hypothesis-lab-demo.mp4)**

Hypothesis Lab turns a research question into competing predictions. Researchers can inspect the sources, lock the predictions and see which model survives a pressure test.

**Track 02 · Research** · RTY Buildathon #2 · `roadtoycmu`

**Team** · Gagana Jain, Sudarshan JR, Nipun Agarwal

## Choose a research problem

On **Research note**, use **Researcher profile** to choose one of ten disciplines. The note, problem and evidence shelf load together. Start with the [mathematician](https://gaganajain.github.io/hypothesis-lab/?profile=mathematician#workbench) or the [experimental physicist](https://gaganajain.github.io/hypothesis-lab/?profile=experimental-physicist#workbench).

Each researcher has a live 3D instrument. [Open the pendulum bench](https://gaganajain.github.io/hypothesis-lab/profiles.html?profile=experimental-physicist&view=lab), pull the brass bob to 15° and release it. Pin the photogate reading in A, release from 75° and pin B to compare periods. The angle control also accepts an exact value. Use the instrument selector to try the other nine benches. Each notebook keeps its settings and two trials while you switch instruments in the same page. Reloading starts a new session.

The apparatus uses a bundled copy of [Three.js r187](assets/vendor/three-r187/LICENSE) and WebGL 2. The same numerical controls and measurements work when the browser cannot render 3D. Each bench labels the origin of its readings. Published observations are available through the profile’s benchmark.

- **Researcher** uses the case note and linked sources to frame a bounded set of hypotheses. The demo replays a recorded Llama choice of source, hypothesis and test question. **Find related papers** runs a live Crossref search for the profile’s topic.
- **Tester** locks numerical predictions before revealing the reference, plots the errors and identifies where each hypothesis meets its criterion. The pendulum uses published physical measurements. Other profiles identify their comparison as an exact calculation, an analytical or tabulated reference, or synthetic data.

For the shortest demo, choose the mathematician and prepare hypotheses. In **Protocol**, choose **Pressure test · 1, 3 and 4**, lock predictions and reveal the reference. **Comparison** flags the first miss at six. Largest-first predicts three coins, while two threes make the same amount with two. Open **Simulation** to change the input and compare two pinned trials.

The workbench opens a research note at `./?profile=<id>`. The public instrument route is `./profiles.html?profile=<id>&view=lab`. The ten cases are registered in [the catalog](profiles/catalog.mjs). Each defines a `base` and `stress` condition with the same acceptance rule. The [tester](profiles/runner.mjs) freezes predictions before opening the reference and calculating errors.

## Try the published experiment

1. Keep the example note and choose **Prepare hypotheses**. The default replays two recorded calls to a local Llama 3.2 1B model. Open **Proposal evidence & tool trace** to inspect the inputs and original responses.
2. Select up to three hypotheses, including the constant-period baseline. **Lock protocol** freezes the formulas, parameters and predictions. Inspect the prediction curves before choosing **Reveal measurements**.
3. Select a point on either plot or use **Inspect angle**. At 75°, Table 2 reports 1.557 s and the quadratic correction predicts 1.57282 s. The signed residual is +1.016%.
4. **Re-score limit → 1%** applies a tighter criterion to the same predictions. **Recalculate at 0.495 m** creates a child with new predictions, the same observations and the original 2% criterion. Use **View run** to return to the parent. **Download run** saves the selected protocol, its provenance, observations and scores as JSON.

This is a retrospective replay of a published experiment. Its 19 observations are public. The workbench keeps the seven scored periods outside the model context and loads the published period module only when the user reveals it. On a static site anyone can inspect the source data directly.

## Research question and result

For this apparatus, does each model predict every period from 60° through 90° within the stated relative-error limit? The 19 release angles begin at 1°, then continue from 5° to 90° in 5° steps. The experiment uses an effective length of 0.500 m and gravity of 9.78 m/s². No parameters are fitted.

| Period model | RMSE at 0.500 m | Worst absolute error | Rows within 2% | Rows within 1% | Rows within 2% at 0.495 m |
|---|---:|---:|---:|---:|---:|
| Constant period | 156.33 ms | 13.426% at 90° | 0/7 | 0/7 | 0/7 |
| Quadratic correction | 8.22 ms | 1.016% at 75° | 7/7 | 6/7 | 7/7 |
| Full ideal model | 25.38 ms | 2.187% at 90° | 5/7 | 1/7 | 7/7 |

The full ideal model assumes a lossless pendulum. Its predictions at 90° differ from the quadratic approximation by 37.1 ms on the reference setup. Check the effective pivot-to-bob-centre length and repeat 90° releases with a photogate. For the tighter 1% criterion, repeat 75° as well. A shift of roughly 0.25 ms in the printed period would cross that boundary. Table 2 gives no per-point uncertainty.

## How the harness works

| Component | What runs |
|---|---|
| Evidence tools | A two-source directory exposes an independent theory extract and the paper’s apparatus metadata. Each has a source ID, locator, URL and retrieval date. **Sources → Verify citation with Crossref** checks the paper’s DOI, title, journal and year online. That request sends only the public DOI. |
| Proposal loop | The model selects evidence records, sees their permitted extracts, and proposes executable model IDs. Schema and allowlist checks reject unsupported operations. The loop permits one repair, at most three hypotheses and a 60-second live inference budget. The researcher can deselect rivals before locking. |
| Numerical tools | The constant evaluator computes `T₀ = 2π√(L/g)`. The quadratic evaluator computes `T₀(1 + θ²/16)`. The full ideal evaluator computes `T₀ / AGM(1, cos(θ/2))`. Angles are converted to radians. Each scorer uses unrounded values of `100 × (prediction − observation) / observation`. Every absolute error must meet the limit. |
| Memory | The current tab holds the note, candidate IDs, immutable prediction arrays, run IDs, parent link, observations and trace. Each length change gets its own lock. The session clears on reload. The JSON export lets a researcher replay the same calculations. |
| Guardrails | The model receives validated apparatus values, supported IDs and public extracts. The raw note and uploaded rows stay in the tab. Stop cancels pending preparation. Missing units and invalid CSV rows block scoring. The workflow uses no paid service, API keys, analytics, external writes or automatic publishing. |

### Hypothesis sources

- **Recorded local model** replays the actual prompts and responses from Ollama’s `llama3.2:1b` on the published setup, recorded 2 December 2026 at 11:53 UTC with seed 42 and temperature 0. Every new lock and numerical comparison runs in the browser.
- **Deterministic baseline** selects candidates from the supported catalog using the note’s quantities and an optional line such as `Candidates: quadratic, ideal`. The constant reference is always included. This mode supports changed apparatus assumptions.
- **Live local Ollama** appears on a loopback origin. With Ollama running and `llama3.2:1b` already installed, select this mode and prepare the hypotheses. It calls the local service only after that action. The harness uses the same evidence and schema checks as the recorded run.
- **On-device browser model** uses the browser’s built-in Prompt API when it reports a model already available. Other browsers show that option as unavailable.

### Use your own note or observations

Edit the example or import a UTF-8 text note. Include units, for example `Effective length 49.5 cm; gravity 9.78 m/s²`. Select the deterministic baseline or a live model for changed inputs. Numerical comparisons use the fixed seven-angle high-amplitude protocol.

The optional CSV accepts the columns `angle_deg,period_s` with one positive observed period for each of the 19 reference angles. It replaces the published observations for that tab. JSON export includes any observations the user explicitly supplied. The raw note is excluded.

## Run locally

From a checkout with Python 3 installed:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open [the local workbench](http://127.0.0.1:8000/). The static entry point is `index.html`. No build step, package install or environment variables are required. GitHub Pages can serve the repository root directly.

The app uses native JavaScript ES modules, SVG and browser APIs. Fonts are bundled locally under the SIL Open Font License. The optional model integrations use the browser Prompt API and the local Ollama API.

The demo shows live inference on the local machine, followed by the same experiment running on the public site. Playwright captures the workbench, Remotion composes the screen recordings and captions, and FFmpeg prepares the video for browser playback. [Demo sources and rendering instructions](demo/README.md)

## Verification and bias check

Run the dependency-free tests from the checkout with Node.js 22 or later:

```sh
node --test
```

The tests compare all seven row-level decisions, the unrounded 75° boundary, original and child predictions, source grounding, validation and cancellation. The identity check varies researcher identifiers across gender, age, region, disability, caste, religion and race while holding the physical inputs fixed. The source set, reference candidates, numerical predictions and verdicts stay identical. Run IDs differ for independent locks.

## Sources

- MIT OpenCourseWare, *Classical Mechanics*, Chapter 24, Appendix 24A. The energy integral and series expansion ground the three period evaluators. [Theory passage](https://www.ocw.mit.edu/courses/8-01sc-classical-mechanics-fall-2016/mit8_01scs22_chapter24.pdf#page=17)
- Eduardo Fernandes de Oliveira and Clóves Gonçalves Rodrigues (2023), *Simple pendulum: period dependent on amplitude of oscillation*, Table 2, p. 17681. The apparatus description and measured periods come from the same paper. [Publisher record](https://doi.org/10.55905/cuadv15n12-137) · [Table 2 mirror, PDF p. 20](https://pdfs.semanticscholar.org/25fa/5bec420429938bc1bec048046ad83a5f62a2.pdf#page=20)
