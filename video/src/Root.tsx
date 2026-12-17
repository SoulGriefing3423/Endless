import { Composition } from "remotion";
import { MyComposition } from "./Composition";
import { Trailer } from "./trailer/Trailer";
import { Keynote, KeynoteSubframes, SUBFRAMES } from "./keynote/Keynote";
import { DURATION, FPS, HEIGHT, WIDTH } from "./keynote/core/timeline";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <MyComposition />
      <Composition id="EndlessTrailer" component={Trailer} durationInFrames={630} fps={30} width={1920} height={1080} />
      {/* Trailer "keynote": 1920×1080, 60 fps, 18,4 s (per il 4K: render con --scale=2) */}
      <Composition id="EndlessKeynote" component={Keynote} durationInFrames={DURATION} fps={FPS} width={WIDTH} height={HEIGHT} defaultProps={{ scale: 1 }} />
      {/* Sotto-fotogrammi per il motion blur (li fonde scripts/keynote-render.sh) */}
      <Composition id="EndlessKeynoteSubframes" component={KeynoteSubframes} durationInFrames={SUBFRAMES.length} fps={FPS} width={WIDTH} height={HEIGHT} defaultProps={{ scale: 1 }} />
    </>
  );
};
