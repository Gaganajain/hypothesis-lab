import React from "react";
import {
  AbsoluteFill,
  Audio,
  Composition,
  OffthreadVideo,
  Sequence,
  registerRoot,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import cues from "./story.json";

const fps = 24;
const durationSeconds = 90;

function Screen({file, trimBefore = 0}) {
  return <OffthreadVideo src={staticFile(file)} muted trimBefore={trimBefore}
    style={{width: "100%", height: 720, objectFit: "contain", background: "#f7f8f5"}} />;
}

function PendulumStudy({voiceover, recording, liveModel}) {
  const frame = useCurrentFrame();
  const {fps: frameRate} = useVideoConfig();
  const seconds = frame / frameRate;
  const cue = cues.findLast((item) => item.at <= seconds);
  const publicStarts = 39 * frameRate;
  const caption = !liveModel && cue.at === 10 ? "Inspect the recorded model calls and the two sources behind them." : cue.caption;

  return (
    <AbsoluteFill style={{background: "#f7f8f5", color: "white", fontFamily: "Inter, Arial, sans-serif"}}>
      {liveModel ? (
        <>
          <Sequence durationInFrames={publicStarts} layout="none"><Screen file="live-model.mp4" /></Sequence>
          <Sequence from={publicStarts} layout="none"><Screen file={recording} trimBefore={publicStarts} /></Sequence>
        </>
      ) : <Screen file={recording} />}
      {voiceover && liveModel ? <Audio src={staticFile("narration.wav")} /> : null}
      <div style={{
        position: "absolute", inset: "720px 0 0", background: "#122b30",
        display: "flex", alignItems: "center", gap: 28, padding: "0 42px",
      }}>
        <div style={{
          color: "#abdbd3", fontFamily: "Consolas, monospace", fontSize: 19,
          minWidth: 175, letterSpacing: 1, textTransform: "uppercase",
        }}>{cue.label}</div>
        <div style={{fontSize: 29, lineHeight: 1.2, fontWeight: 600}}>{caption}</div>
      </div>
    </AbsoluteFill>
  );
}

function DemoRoot() {
  return <Composition id="PendulumStudy" component={PendulumStudy} width={1440} height={810}
    fps={fps} durationInFrames={durationSeconds * fps}
    defaultProps={{voiceover: true, recording: "walkthrough.mp4", liveModel: true}} />;
}

registerRoot(DemoRoot);
