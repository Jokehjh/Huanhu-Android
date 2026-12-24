import React, { useEffect, useRef } from 'react';
import { colorMap, silk, type SilkPalette } from './glowSilk';

// src/components/floating-player/GlowHalo.tsx
// 第 32 期「光丝播放器」的花/环/轨道/水波/蝶翼，原版 silk() 直接画在唱片背后当浮光。
// 只在唱片外侧露出来的那一圈发光，所以画布比唱片大；不播放时停在最后一帧，不吃 CPU。

type GlowHaloProps = {
    /** 唱片的实际直径（px）。 */
    size: number;
    /** 浮光整体直径相对唱片的倍数，1.9 时外圈露出的光大约和唱片一样高。 */
    spread?: number;
    palette?: keyof typeof colorMap;
    playing?: boolean;
    /** 换歌时换形态：花 → 轨道 → 水波 → 蝶翼（原版 silk 的四种）。 */
    shapeIndex?: number;
    opacity?: number;
    /** 动画/拖拽过渡期间暂停重绘：把主线程让给滑动动画，保留上一帧，避免抢帧卡顿。 */
    suspended?: boolean;
};

const GlowHalo: React.FC<GlowHaloProps> = ({
    size,
    spread = 2.35,
    palette = 'gold',
    playing = true,
    shapeIndex = 0,
    opacity = 1,
    suspended = false,
}) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const frameRef = useRef(0);
    const rafRef = useRef(0);
    const lastRef = useRef(0);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        // 小画布 DPR 限 1.5：圆盘/封面直径不到 60px，1.5 与 2.0 肉眼无差，像素减约四成。
        const dpr = Math.min(1.5, window.devicePixelRatio || 1);
        const box = Math.round(size * spread);
        canvas.width = Math.round(box * dpr);
        canvas.height = Math.round(box * dpr);
        canvas.style.width = `${box}px`;
        canvas.style.height = `${box}px`;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const theme = colorMap[palette] ?? colorMap.gold;
        const colors = theme.colors as SilkPalette;
        // 原版 dispatch：[flower, orbit, water, butterfly][shape]，shape 必须是 0..3
        const shape = Math.abs(Math.round(shapeIndex)) % 4;

        let failed = false;
        const draw = () => {
            if (failed) return;
            try {
                ctx.setTransform(1, 0, 0, 1, 0, 0);
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                // silk 自己按 canvas.width/height（设备像素）居中，所以这里不能先 scale(dpr)，
                // 尺寸也按设备像素给：原版 artFrame 的 min(w/2.52, h/2.06)。
                const s = Math.min(canvas.width / 2.52, canvas.height / 2.06) * 0.85;
                // detail 0.65：trace 路径量减约三成；装饰浮光细节够用，主线程压力大减。
                silk(ctx, s, colors, shape, frameRef.current, 0.65);
            } catch {
                // 画不出来就当没有这层光，绝不把异常抛进 React
                failed = true;
            }
        };

        draw();
        if (!playing) {
            // 停在一帧：花瓣仍然亮着，但不刷新
            return () => {
                ctx.setTransform(1, 0, 0, 1, 0, 0);
                ctx.clearRect(0, 0, canvas.width, canvas.height);
            };
        }
        if (suspended) {
            // 动画/拖拽过渡中：保留当前帧，不排 rAF，把主线程让给滑动动画
            return () => { };
        }

        let stopped = false;
        const tick = (now: number) => {
            if (stopped) return;
            // 24fps 重绘：浮光背景不需要高帧，把主线程让给滑动动画和进度条。
            if (now - lastRef.current > 42) {
                lastRef.current = now;
                frameRef.current += 1 / 24;
                draw();
            }
            rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
        return () => {
            stopped = true;
            cancelAnimationFrame(rafRef.current);
        };
    }, [size, spread, palette, playing, shapeIndex, opacity, suspended]);

    return (
        <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
            style={{ opacity }}
        />
    );
};

export default GlowHalo;
