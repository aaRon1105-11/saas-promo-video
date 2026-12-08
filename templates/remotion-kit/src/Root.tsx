import React from "react";
import { Composition } from "remotion";
import { Demo } from "./Demo";
import { FPS } from "./kit";

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="Demo"
      component={Demo}
      durationInFrames={600}
      fps={FPS}
      width={1920}
      height={1080}
    />
  );
};
