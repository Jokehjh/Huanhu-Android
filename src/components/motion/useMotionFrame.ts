import { useEffect, useRef } from 'react';

// src/components/motion/useMotionFrame.ts
// 把夏夏动效库里「绘制函数 + 位置驱动」的纯 Canvas 2D 动效包成 React 组件：
// 负责画布 DPR、尺寸、30fps rAF 时钟与异常兜底；具体画什么由 onFrame 回调决定。

export type MotionFrame = (canvas: HTMLCanvasElement, position: number) => void;

interface UseMotionCanvasOptions {
    /** 正方形边长（CSS px）。 */
    size: number;
    /** false 时只画一帧、不刷新（不占主线程）。 */
    playing?: boolean;
    /** 一轮动画时长（毫秒）。position 在 [0,1) 之间循环。 */
    periodMs: number;
    /** 每帧调用：canvas 为画布元素，position 为当前动画位置 0..1。 */
    onFrame: MotionFrame;
}

export function useMotionCanvas({ size, playing = true, periodMs, onFrame }: UseMotionCanvasOptions) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const rafRef = useRef(0);
    const lastRef = useRef(0);
    const clockRef = useRef(0);
    // 回调存 ref，避免组件每次渲染都重置 rAF 循环。
    const frameRef = useRef(onFrame);
    frameRef.current = onFrame;

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.round(size * dpr);
        canvas.height = Math.round(size * dpr);
        canvas.style.width = `${size}px`;
        canvas.style.height = `${size}px`;

        let failed = false;
        const draw = () => {
            if (failed) return;
            try {
                const position = (clockRef.current % periodMs) / periodMs;
                frameRef.current(canvas, position);
            } catch {
                // 画不出来就当没有这层动效，绝不把异常抛进 React。
                failed = true;
            }
        };

        draw();
        if (!playing) return () => undefined;

        let stopped = false;
        const tick = (now: number) => {
            if (stopped) return;
            if (now - lastRef.current > 32) {
                lastRef.current = now;
                clockRef.current += 32;
                draw();
            }
            rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
        return () => {
            stopped = true;
            cancelAnimationFrame(rafRef.current);
        };
    }, [size, playing, periodMs]);

    return canvasRef;
}
