import React from 'react';
import VolumeEffect from './source/spectrum';
import { useMotionCanvas } from './useMotionFrame';

// 频谱声柱墙（第 28 期 · 03）：录音室 10×12 声柱墙 + 推子。
// 原版 renderDemo 按 BPM 128 的 BAR（1.875s）演示一轮；后续接真实音量可换 renderLive。

interface SpectrumWallProps {
    size?: number;
    playing?: boolean;
    className?: string;
}

const PERIOD_MS = 1875;

const ART_W = 1440;
const ART_H = 1080;

const SpectrumWall: React.FC<SpectrumWallProps> = ({ size = 160, playing = true, className }) => {
    const canvasRef = useMotionCanvas({
        size,
        playing,
        periodMs: PERIOD_MS,
        onFrame: (canvas, position) => {
            const ctx = canvas.getContext('2d');
            if (!ctx) return;
            // 原版 renderDemo 假设画布就是 1440×1080，这里复刻 drawLoading 的 DPR 居中裁剪，
            // 把 1440×1080 坐标系等比缩到小画布中心，否则面板会落在视口外只剩黑底。
            const dpr = Math.min(canvas.width / ART_W, canvas.height / ART_H);
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.setTransform(dpr, 0, 0, dpr, (canvas.width - ART_W * dpr) / 2, (canvas.height - ART_H * dpr) / 2);
            VolumeEffect.renderDemo(ctx, position);
        },
    });
    return <canvas ref={canvasRef} aria-hidden="true" className={className} />;
};

export default SpectrumWall;
