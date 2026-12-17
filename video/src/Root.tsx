import { Composition } from "remotion";
import { MyComposition } from "./Composition";
import { Trailer } from "./trailer/Trailer";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <MyComposition />
      <Composition id="EndlessTrailer" component={Trailer} durationInFrames={630} fps={30} width={1920} height={1080} />
    </>
  );
};
