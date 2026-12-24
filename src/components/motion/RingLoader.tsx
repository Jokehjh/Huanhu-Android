import React from 'react';
import drawLoading from './source/ring';
import { useMotionCanvas } from './useMotionFrame';

// 流光圆环（第 30 期 · 02）：深色圆环 + 橙金光点沿圈跑，中心百分比。
// 原版 BPM 128，BAR = 60/128 × 4 = 1.875s 一轮。

interface RingLoaderProps {
    size?: number;
    playing?: boolean;
    className?: string;
}

const PERIOD_MS = 1875;

const RingLoader: React.FC<RingLoaderProps> = ({ size = 160, playing = true, className }) => {
    const canvasRef = useMotionCanvas({
        size,
        playing,
        periodMs: PERIOD_MS,
        onFrame: (canvas, position) => drawLoading(canvas, position, { transparent: true, labels: false }),
    });
    return <canvas ref={canvasRef} aria-hidden="true" className={className} />;
};

export default RingLoader;
