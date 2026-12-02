# Recording the experiment

The 90-second demo uses Playwright to operate Hypothesis Lab and Remotion to combine the screen recording, captions and narration. The public benchmark replays the locally recorded language-model proposal. The interface calculates the locked predictions, both tolerance verdicts and the changed-length result during the recording.

From this directory, install the Node dependencies. The capture also uses Python, Playwright, an installed Chrome browser, FFmpeg and ffprobe.

```sh
npm ci
python -m pip install playwright
python -m playwright install ffmpeg
python record_workflow.py --rehearse
python record_workflow.py
```

Pass `--url http://127.0.0.1:8000/` to capture a local build. The default target is the public workbench. The recorder asserts the three scientific outcomes and saves the source footage as `public/walkthrough.mp4`.

On Windows, generate the timed English narration with the installed speech synthesizer, then render the composition.

```powershell
./make-narration.ps1
npm run render
```

The final MP4 is written to `out/hypothesis-lab.mp4`. On another platform, supply a 90-second narration file at `public/narration.wav` or set the composition's `voiceover` input to `false` for a captioned silent render. Windows on ARM can use x64 Node for the renderer and an installed Chrome executable passed with `--browser-executable`.
