import React, { useEffect, useRef } from 'react';
import lottie from 'lottie-web';

interface LottiePlayerProps {
  animationData: any;
  loop?: boolean;
  autoplay?: boolean;
  width?: number;
  height?: number;
}

const LottiePlayer = ({ animationData, loop = true, autoplay = true, width = 200, height = 120 }: LottiePlayerProps) => {
  const containerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const anim = lottie.loadAnimation({
      container: containerRef.current, // 容器
      renderer: 'svg', // 或 "canvas"
      loop,
      autoplay,
      animationData, // JSON 动画数据
    });

    return () => anim.destroy();
  }, [animationData, loop, autoplay]);

  return (
    <>
      <div
        ref={containerRef}
        style={{
          width: width,
          height: height,
          backgroundColor: 'transparent',
          overflow: 'hidden',
        }}
      />
    </>
  );
};

export default LottiePlayer;
