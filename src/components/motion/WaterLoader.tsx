import React from 'react';
import drawLoading from './source/water';
import { useMotionCanvas } from './useMotionFrame';

// 水滴注满（第 30 期 · 06）：玻璃球内水位上升、波纹气泡，清爽深色。
// 原版 BPM 128，BAR = 1.875s 一轮。

interface WaterLoaderProps {
    size?: number;
    playing?: boolean;
    className?: string;
}

const PERIOD_MS = 1875;

const WaterLoader: React.FC<WaterLoaderProps> = ({ size = 160, playing = true, className }) => {
    const canvasRef = useMotionCanvas({
        size,
        playing,
        periodMs: PERIOD_MS,
        onFrame: (canvas, position) => drawLoading(canvas, position, { transparent: true, labels: false }),
    });
    return <canvas ref={canvasRef} aria-hidden="true" className={className} />;
};

export default WaterLoader;
