import React from "react";
import {
  AbsoluteFill,
  Audio,
  Composition,
  OffthreadVideo,
  registerRoot,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import cues from "./story.json";

const fps = 24;
const durationSeconds = 90;

function PendulumStudy({voiceover, recording}) {
  const frame = useCurrentFrame();
  const {fps: frameRate} = useVideoConfig();
  const seconds = frame / frameRate;
  const cue = cues.findLast((item) => item.at <= seconds);

  return (
    <AbsoluteFill style={{background: "#f7f8f5", color: "white", fontFamily: "Inter, Arial, sans-serif"}}>
      <OffthreadVideo
        src={staticFile(recording)}
        muted
        style={{width: "100%", height: 720, objectFit: "contain", background: "#f7f8f5"}}
      />
      {voiceover ? <Audio src={staticFile("narration.wav")} /> : null}
      <div style={{
        position: "absolute", inset: "720px 0 0", background: "#122b30",
        display: "flex", alignItems: "center", gap: 28, padding: "0 42px",
      }}>
        <div style={{
          color: "#abdbd3", fontFamily: "Consolas, monospace", fontSize: 19,
          minWidth: 175, letterSpacing: 1, textTransform: "uppercase",
        }}>{cue.label}</div>
        <div style={{fontSize: 29, lineHeight: 1.2, fontWeight: 600}}>{cue.caption}</div>
      </div>
    </AbsoluteFill>
  );
}

function DemoRoot() {
  return <Composition id="PendulumStudy" component={PendulumStudy} width={1440} height={810}
    fps={fps} durationInFrames={durationSeconds * fps}
    defaultProps={{voiceover: true, recording: "walkthrough.mp4"}} />;
}

registerRoot(DemoRoot);
