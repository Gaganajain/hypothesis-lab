"""Record the public benchmark by operating the actual workbench in Chromium."""

import argparse
import os
from pathlib import Path
import re
import subprocess
import time
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parent
SITE = "https://gaganajain.github.io/hypothesis-lab/"
NOTE = (
    "Effective length 0.50 m. Gravity 9.78 m/s². Which pendulum models predict "
    "every period from 60° to 90° within 2% of the measured value?"
)


def walk(page, recording, started, live_local):
    def at(second):
        if recording:
            time.sleep(max(0, started + second - time.monotonic()))

    def show(locator, block="center"):
        locator.evaluate(
            "(el, pos) => el.scrollIntoView(pos)",
            {"block": block, "behavior": "smooth" if recording else "instant"},
        )

    def action(name):
        return page.locator(f'[data-action="{name}"]')

    table = page.locator("section.wide-card table")
    expect(page.get_by_role("heading", level=1)).to_contain_text("pendulum")
    at(4)
    show(page.locator("#stage"), "start")
    at(6)
    page.get_by_label("Import a text note").set_input_files(
        {"name": "pendulum-lab-note.txt", "mimeType": "text/plain", "buffer": NOTE.encode()}
    )
    expect(page.locator("#note")).to_have_value(NOTE)
    at(8)
    if live_local:
        page.locator("#mode").select_option("ollama")
    at(9)
    page.locator("#nav-evidence").click()
    expect(page.get_by_role("dialog")).to_contain_text("Table 2")
    action("verify-citation").click()
    citation = page.locator("#citation-status")
    expect(citation).to_contain_text(re.compile("Verified live|dated source snapshot"), timeout=11000)
    print("Citation check:", citation.inner_text().encode("ascii", "replace").decode())
    at(13)
    page.locator("#close-dialog").click()
    action("prepare").click()
    expect(action("lock")).to_be_visible(timeout=70000)
    expect(page.locator("input[name=candidate]:checked")).to_have_count(3)
    if live_local:
        expect(page.locator(".step-heading")).to_contain_text("Live local Ollama")
    at(20)
    page.get_by_text("Proposal evidence & tool trace", exact=True).click()
    trace = action("model-record")
    if trace.count():
        trace.click()
        page.get_by_role("dialog").get_by_text("Candidate selection", exact=True).click()
        show(page.get_by_role("dialog").locator(".record-text").last)
        expect(page.get_by_role("dialog")).to_contain_text("modelIds")
    at(25)
    if page.get_by_role("dialog").is_visible():
        page.locator("#close-dialog").click()
    show(page.locator(".step-heading"), "start")
    at(29)
    action("lock").click()
    expect(page.locator(".locked-bar")).to_contain_text("57 predictions locked")
    at(33)
    show(page.locator("#figures"))
    at(37)
    show(page.locator(".locked-bar"))
    at(39)
    action("reveal").click()
    expect(table.locator(".pass")).to_have_count(1)
    expect(table).to_contain_text("2.187%")
    at(41)
    show(page.locator("#figures"), "start")
    at(44)
    page.get_by_role("button", name="Isolate amplitude models").click()
    page.get_by_label("Inspect angle").select_option("90")
    at(49)
    show(table)
    at(54)
    show(page.locator(".results-controls"))
    at(55)
    page.get_by_label("Re-score limit").select_option("1")
    expect(table.locator(".miss")).to_have_count(3)
    expect(table).to_contain_text("1.016%")
    at(58)
    show(table)
    at(61)
    show(page.locator("#point-detail"))
    expect(page.locator("#point-detail")).to_contain_text("1.557")
    at(65)
    show(page.locator(".results-controls"))
    page.get_by_label("Re-score limit").select_option("2")
    at(69)
    action("branch").click()
    expect(table.locator(".pass")).to_have_count(2)
    expect(page.locator(".result-heading")).to_contain_text("0.495 m")
    at(72)
    show(page.locator(".result-heading"), "start")
    at(75)
    show(table)
    at(78)
    page.locator("#nav-history").click()
    expect(page.get_by_role("dialog")).to_contain_text("Original run")
    expect(page.get_by_role("dialog")).to_contain_text("Length sensitivity run")
    at(81)
    page.locator("#close-dialog").click()
    page.get_by_label("Inspect angle").select_option("90")
    show(page.locator(".panel.next"))
    expect(page.locator(".panel.next")).to_contain_text("photogate")
    at(91)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default=SITE)
    parser.add_argument("--channel", default="chrome", help="Installed Chromium channel")
    parser.add_argument("--rehearse", action="store_true", help="Verify the flow without recording or pauses")
    parser.add_argument("--live-local", action="store_true", help="Run the real localhost Ollama discovery and save its take")
    args = parser.parse_args()
    if args.live_local and urlsplit(args.url).hostname not in {"localhost", "127.0.0.1", "::1"}:
        parser.error("--live-local requires the loopback URL of the same build.")
    out = ROOT / "out"
    out.mkdir(exist_ok=True)
    recording = not args.rehearse
    settings = {"viewport": {"width": 1440, "height": 720}, "device_scale_factor": 1}
    if recording:
        settings.update(record_video_dir=out / "takes", record_video_size=settings["viewport"])
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=args.channel)
        context = browser.new_context(**settings)
        created = time.monotonic()
        page = context.new_page()
        page.set_default_timeout(7000)
        errors = []
        model_requests = []
        def remember_model_call(request):
            if request.method == "POST" and request.url.endswith("/api/chat"):
                model_requests.append(request.url)
        page.on("request", remember_model_call)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(args.url, wait_until="domcontentloaded")
        page.locator("#note").wait_for()
        page.evaluate("document.fonts.ready")
        start = time.monotonic()
        video = page.video
        try:
            walk(page, recording, start, args.live_local)
            if args.live_local and len(model_requests) < 2:
                raise RuntimeError("Expected separate live source and hypothesis calls to local Ollama.")
            if errors:
                raise RuntimeError("Workbench error during the walkthrough: " + "; ".join(errors))
        finally:
            context.close()
            captured_path = video.path() if recording else None
            browser.close()
    if recording:
        public = ROOT / "public"
        public.mkdir(exist_ok=True)
        name = "live-model" if args.live_local else "walkthrough"
        draft = out / (name + "-take.mp4")
        subprocess.run([
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-ss", str(start - created),
            "-i", str(captured_path), "-t", "90", "-vf", "fps=24,tpad=stop_mode=clone:stop_duration=2",
            "-an", "-c:v", "libx264",
            "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
            str(draft),
        ], check=True)
        os.replace(draft, public / (name + ".mp4"))
    print("Passed: 2% baseline, 1% rescore, 0.495 m branch, original run and next measurement.")


if __name__ == "__main__":
    main()
