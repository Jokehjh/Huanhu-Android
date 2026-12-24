import React from 'react';
import drawLoading from './source/petals';
import { useMotionCanvas } from './useMotionFrame';

// 花瓣绽放（第 30 期 · 09）：半透明花瓣依次绽开，中心百分比，柔和浅色调。
// 原版 BPM 128，BAR = 1.875s 一轮。

interface PetalsLoaderProps {
    size?: number;
    playing?: boolean;
    className?: string;
}

const PERIOD_MS = 1875;

const PetalsLoader: React.FC<PetalsLoaderProps> = ({ size = 160, playing = true, className }) => {
    const canvasRef = useMotionCanvas({
        size,
        playing,
        periodMs: PERIOD_MS,
        onFrame: (canvas, position) => drawLoading(canvas, position, { transparent: true, labels: false }),
    });
    return <canvas ref={canvasRef} aria-hidden="true" className={className} />;
};

export default PetalsLoader;
