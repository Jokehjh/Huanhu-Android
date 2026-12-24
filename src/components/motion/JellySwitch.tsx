import React, { useEffect, useRef } from 'react';
import { createJellyController, renderJelly } from './source/jelly';

// src/components/motion/JellySwitch.tsx
// 果冻弹跳开关（第 26 期 · 02 Squishy Jelly）：Canvas 2D + 欠阻尼弹簧物理。
// 受控组件：checked 变化时拨动弹簧，球体撞墙回弹、挤压抖动、内气泡滞后跟随。
// 剥离了整页背景、标题、颗粒纹理与拟音；可直接放进设置行右侧。

interface JellySwitchProps {
    checked: boolean;
    onChange: () => void;
    /** 画布 CSS 宽度（默认 58）。 */
    width?: number;
    /** 画布 CSS 高度（默认 28，接近原片 564:276 比例）。 */
    height?: number;
    disabled?: boolean;
    ariaLabel?: string;
    className?: string;
}

const JellySwitch: React.FC<JellySwitchProps> = ({
    checked,
    onChange,
    width = 58,
    height = 28,
    disabled,
    ariaLabel,
    className,
}) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const ctlRef = useRef<ReturnType<typeof createJellyController> | null>(null);
    if (!ctlRef.current) ctlRef.current = createJellyController();
    const ctl = ctlRef.current;
    const firstRef = useRef(true);
    const checkedRef = useRef(checked);
    checkedRef.current = checked;

    // 受控值 → 弹簧事件流；首次挂载瞬时就位，不播弹簧。
    useEffect(() => {
        if (firstRef.current) {
            firstRef.current = false;
            ctl.setInstant(checked);
            return;
        }
        ctl.flip(checked);
    }, [checked, ctl]);

    // rAF 时钟：按真实帧间隔推进弹簧并绘制。
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);

        let stopped = false;
        let raf = 0;
        let last = performance.now();
        const draw = (now: number) => {
            if (stopped) return;
            const dt = (now - last) / 1000;
            last = now;
            // 防脱节校准：控制器目标与受控值不一致时直接对齐到受控值。
            const wantOn = checkedRef.current ? 1 : 0;
            if (ctl.curOn !== wantOn) ctl.setInstant(checkedRef.current);
            try {
                ctl.update(dt);
                const state = ctl.buildState();
                renderJelly(canvas, state, { width, height });
            } catch {
                // 画不出来就当没有这层动效，绝不把异常抛进 React。
            }
            raf = requestAnimationFrame(draw);
        };
        raf = requestAnimationFrame(draw);
        return () => {
            stopped = true;
            cancelAnimationFrame(raf);
        };
    }, [ctl, width, height]);

    return (
        <button
            type="button"
            onClick={onChange}
            disabled={disabled}
            data-jelly-switch
            aria-pressed={checked}
            aria-label={ariaLabel}
            className={`shrink-0 disabled:cursor-not-allowed disabled:opacity-40 ${className ?? ''}`}
            style={{
                width,
                height,
                background: 'transparent',
                border: 'none',
                borderRadius: '9999px',
                boxShadow: 'none',
                outline: 'none',
                padding: 0,
                margin: 0,
                appearance: 'none',
                WebkitAppearance: 'none',
                cursor: disabled ? 'not-allowed' : 'pointer',
            }}
        >
            <canvas ref={canvasRef} style={{ width, height, display: 'block' }} aria-hidden="true" />
        </button>
    );
};

export default JellySwitch;
