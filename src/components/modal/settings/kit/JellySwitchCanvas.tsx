import React, { useEffect, useRef } from 'react';
import { useRowAria } from './Row';
import { createJellyController, renderJelly } from '../../../motion/source/jelly';

// src/components/modal/settings/kit/JellySwitchCanvas.tsx
// 第 26 期《一颗开关的 10 种性格》· 02 果冻弹跳开关的设置行专用壳。
// 复用 motion/source/jelly.js 的弹簧事件流与 Canvas 绘制，外壳契约与 GlassSwitchCanvas 一致：
// checked / onChange / disabled / labelledBy，role="switch"，供单点 Toggle 切换。
// 帧循环与 motion 层 JellySwitch 一致：挂载即常驻 rAF，卸载才停止，不依赖临时帧窗口，
// 避免部分 WebView 里 rAF 被节流后开关停在首帧关态。

// 行内尺寸：宽 44，高按原片 564:276 等比（≈21.5）。
const TRACK_W = 44;
const TRACK_H = Math.round((TRACK_W * 276) / 564);

type JellySwitchCanvasProps = {
    checked: boolean;
    onChange: (checked: boolean) => void;
    disabled?: boolean;
    labelledBy?: string;
};

export const JellySwitchCanvas: React.FC<JellySwitchCanvasProps> = ({
    checked,
    onChange,
    disabled,
    labelledBy,
}) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const ctlRef = useRef<ReturnType<typeof createJellyController> | null>(null);
    if (!ctlRef.current) ctlRef.current = createJellyController();
    const ctl = ctlRef.current;
    const lastCheckedRef = useRef(checked);
    // 用 ref 跟随最新受控值，供常驻帧循环做防脱节校准（避免重启帧循环）。
    const checkedRef = useRef(checked);
    checkedRef.current = checked;

    // 首次挂载：按当前状态直接落位，不弹一次。
    useEffect(() => {
        ctl.setInstant(checked);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // 状态变了：入队一次拨动事件；常驻帧循环负责把弹簧推进到稳定位置。
    useEffect(() => {
        if (lastCheckedRef.current === checked) return;
        lastCheckedRef.current = checked;
        ctl.flip(checked);
    }, [checked, ctl]);

    // 常驻 rAF：每帧推进弹簧并绘制。
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
        canvas.width = Math.round(TRACK_W * dpr);
        canvas.height = Math.round(TRACK_H * dpr);

        let stopped = false;
        let raf = 0;
        let last = performance.now();
        const draw = () => {
            // 防脱节校准：控制器目标与受控值不一致时，直接对齐到受控值。
            const wantOn = checkedRef.current ? 1 : 0;
            if (ctl.curOn !== wantOn) ctl.setInstant(checkedRef.current);
            renderJelly(canvas, ctl.buildState(), { width: TRACK_W, height: TRACK_H });
        };
        const tick = (now: number) => {
            if (stopped) return;
            const dt = (now - last) / 1000;
            last = now;
            ctl.update(dt);
            draw();
            raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => {
            stopped = true;
            cancelAnimationFrame(raf);
        };
    }, [ctl]);

    return (
        <button
            type="button"
            role="switch"
            data-jelly-switch
            aria-checked={checked}
            {...useRowAria()}
            {...(labelledBy ? { 'aria-labelledby': labelledBy } : {})}
            disabled={disabled}
            onClick={() => onChange(!checked)}
            className="relative shrink-0 disabled:cursor-not-allowed disabled:opacity-40"
            style={{
                width: TRACK_W,
                height: TRACK_H,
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
            <canvas
                ref={canvasRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{ width: TRACK_W, height: TRACK_H }}
            />
        </button>
    );
};

export default JellySwitchCanvas;
