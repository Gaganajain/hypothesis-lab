# Recording the experiment

The 90-second demo uses Playwright to operate Hypothesis Lab and Remotion to combine two screen recordings with captions and narration. The first 39 seconds show the live local Llama model choosing evidence and hypotheses. At the measurement reveal, the video switches to the public workbench running the same case. The browser calculates both tolerance verdicts and the changed-length result during the recording.

Both recordings use the same [application revision](https://github.com/Gaganajain/hypothesis-lab/commit/0769b6d05d3d875714791d57770fc8a1efd6a650).

From this directory, install the Node dependencies. The capture also uses Python, Playwright, an installed Chrome browser, FFmpeg and ffprobe.

```sh
npm ci
python -m pip install playwright
python -m playwright install ffmpeg
python record_workflow.py --rehearse
python record_workflow.py
```

The default target is the public workbench. The recorder asserts the three scientific outcomes and saves the source footage as `public/walkthrough.mp4`. For the live-model take, serve this same checkout locally and start Ollama with `llama3.2:1b` installed. Run the following to generate `public/live-model.mp4`.

```sh
python record_workflow.py --url http://127.0.0.1:8000/ --live-local
```

On Windows, generate the timed English narration with the installed speech synthesizer, then render the composition.

```powershell
./make-narration.ps1
npm run render
```

The final MP4 is written to `out/hypothesis-lab.mp4`. On another platform, supply a 90-second narration file at `public/narration.wav` or set the composition's `voiceover` input to `false`. Set `liveModel` to `false` for a captioned, silent cut of the public recording alone. Windows on ARM can use x64 Node for the renderer and an installed Chrome executable passed with `--browser-executable`.
