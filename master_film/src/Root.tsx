import React from 'react';
import { Composition } from 'remotion';
import { Video } from './Video';
import tl from './timeline.json';

export const Root: React.FC = () => (
  <Composition
    id="MasterCrime"
    component={Video}
    durationInFrames={tl.total_frames}
    fps={tl.fps}
    width={tl.width}
    height={tl.height}
  />
);
