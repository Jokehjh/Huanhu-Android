import React, { useCallback, useEffect, useRef } from 'react';
import { useRowAria } from './Row';

// src/components/modal/settings/kit/GlassSwitchCanvas.tsx
// 第 26 期《一颗开关的 10 种性格》· 04 液态玻璃开关，逐像素折射那一支的完整移植。
// 底下这块 580×264 的玻璃球/轨道、菲涅尔、顶部高光、底部回弹、红青色散，全部是原版
// drawSw_glass 里的同一套算法与同一批常数，只是把衬底的深蓝背景一起搬了过来（原片就是这么衬的），
// 并按行内尺寸等比缩小。原版源码 MIT，来自 xiaxia-motion/xiaxia-motion-library。

// ---------- 原版的数学 ----------
const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (a: number, b: number, x: number) => {
    const u = clamp((x - a) / Math.max(1e-9, b - a), 0, 1);
    return u * u * (3 - 2 * u);
};
const easeOutCubic = (x: number) => 1 - (1 - clamp(x)) ** 3;
const easeOutQuart = (x: number) => 1 - (1 - clamp(x)) ** 4;

const springEval = (dt: number, stiffness = 280, damping = 22, mass = 1) => {
    if (dt <= 0) return 0;
    const w0 = Math.sqrt(stiffness / mass);
    const zeta = damping / (2 * Math.sqrt(stiffness * mass));
    if (zeta < 1) {
        const wd = w0 * Math.sqrt(1 - zeta * zeta);
        const env = Math.exp(-zeta * w0 * dt);
        return 1 - env * (Math.cos(wd * dt) + ((zeta * w0) / wd) * Math.sin(wd * dt));
    }
    const env = Math.exp(-w0 * dt);
    return 1 - env * (1 + w0 * dt);
};

type SpringEvent = { snap: number; to: 0 | 1 };

const evalSpringPos = (events: SpringEvent[], t: number, stiffness = 320, damping = 22) => {
    let pos = 0;
    for (const ev of events) {
        if (t >= ev.snap) pos += (ev.to === 1 ? 1 : -1) * springEval(t - ev.snap, stiffness, damping);
    }
    return pos;
};

const sdRoundedBox = (px: number, py: number, bx: number, by: number, r: number) => {
    const qx = Math.abs(px) - bx + r;
    const qy = Math.abs(py) - by + r;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};

const sampleBilinear = (data: Uint8ClampedArray, w: number, h: number, fx: number, fy: number, ch: number) => {
    const x0 = clamp(Math.floor(fx), 0, w - 2);
    const y0 = clamp(Math.floor(fy), 0, h - 2);
    const tx = clamp(fx - x0, 0, 1);
    const ty = clamp(fy - y0, 0, 1);
    const i00 = (y0 * w + x0) * 4 + ch;
    const top = data[i00] + (data[i00 + 4] - data[i00]) * tx;
    const bot = data[i00 + w * 4] + (data[i00 + w * 4 + 4] - data[i00 + w * 4]) * tx;
    return top + (bot - top) * ty;
};

const roundRect = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
};

// ---------- 尺寸 ----------
const TRACK_W = 40;
const TRACK_H = (TRACK_W * 264) / 580; // 18.2，保持原版 580:264
const DPR = 2;
const S = (TRACK_W * DPR) / 580; // 原版坐标 → 设备像素
const PAD = 26 * S; // 折射要多采样一圈
const CANVAS_W = Math.round(TRACK_W * DPR + PAD * 2);
const CANVAS_H = Math.round(TRACK_H * DPR + PAD * 2);

type GlassSwitchCanvasProps = {
    checked: boolean;
    onChange: (checked: boolean) => void;
    disabled?: boolean;
    labelledBy?: string;
};

export const GlassSwitchCanvas: React.FC<GlassSwitchCanvasProps> = ({ checked, onChange, disabled, labelledBy }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const buttonRef = useRef<HTMLButtonElement | null>(null);
    const eventsRef = useRef<SpringEvent[]>([]);
    const pressRef = useRef(0);
    const rafRef = useRef(0);
    const startedRef = useRef(false);
    // 玻璃后面那一层的颜色：往上找第一个不透明白底，找不到就用暖白（幻湖浅色面板）
    const surfaceRef = useRef('#fbf9f5');
    const sampleSurface = useCallback((node: HTMLElement | null) => {
        let el: HTMLElement | null = node;
        while (el) {
            const bg = window.getComputedStyle(el).backgroundColor;
            if (bg && bg !== 'transparent' && !bg.endsWith(', 0)') && bg !== 'rgba(0, 0, 0, 0)') {
                surfaceRef.current = bg;
                return;
            }
            el = el.parentElement;
        }
        surfaceRef.current = '#fbf9f5';
    }, []);

    const draw = useCallback((t: number) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const rawOn = evalSpringPos(eventsRef.current, t);
        const onAmt = clamp(rawOn);
        const rawOnNext = evalSpringPos(eventsRef.current, t + 0.016);
        const vel = Math.abs(rawOnNext - rawOn) * 32;
        const pressStretch = pressRef.current > 0 ? easeOutCubic(pressRef.current) * 32 : 0;

        // 原版坐标（580×264），再整体缩到画布
        const tw = 580;
        const th = 264;
        const tr = 132;
        const dropW = 248 + Math.min(68, vel * 95) + pressStretch;
        const dropH = 216 - Math.min(26, vel * 32) - pressStretch * 0.22;
        const dropCx = lerp(-tw / 2 + 24 + dropW / 2, tw / 2 - 24 - dropW / 2, rawOn);
        const dbx = dropW / 2;
        const dby = dropH / 2;
        const dr = dropH / 2;
        const tbx = tw / 2;
        const tby = th / 2;

        const gw = CANVAS_W;
        const gh = CANVAS_H;
        const halfW = gw / 2;
        const halfH = gh / 2;

        // ---- 衬底：开关背后那一层（设置卡片的底色）。原片的深蓝是它自己的页面，不是开关本身；
        // 搬过来的是算法，衬底要取当前所在的面板色，这样玻璃才是透的。 ----
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = surfaceRef.current;
        ctx.fillRect(0, 0, gw, gh);

        // ---- 逐像素折射（原版同一套公式，按 S 缩放）----
        const srcData = ctx.getImageData(0, 0, gw, gh).data;
        const out = ctx.createImageData(gw, gh);
        const dst = out.data;
        const eps = 1.5 * S * 4;

        for (let y = 0; y < gh; y++) {
            const ly = (y - halfH) / S; // 回到原版坐标
            for (let x = 0; x < gw; x++) {
                const lx = (x - halfW) / S;
                const dtTrack = sdRoundedBox(lx, ly, tbx, tby, tr);
                if (dtTrack > 3) continue;
                const dlx = lx - dropCx;
                const dtDrop = sdRoundedBox(dlx, ly, dbx, dby, dr);
                const idx = (y * gw + x) * 4;

                if (dtDrop < 1.5) {
                    const aa = clamp((1.5 - dtDrop) / 2.2, 0, 1);
                    const edge = clamp(1 + dtDrop / 52, 0, 1);
                    const e2 = edge * edge;
                    const gx = sdRoundedBox(dlx + eps, ly, dbx, dby, dr) - sdRoundedBox(dlx - eps, ly, dbx, dby, dr);
                    const gy = sdRoundedBox(dlx, ly + eps, dbx, dby, dr) - sdRoundedBox(dlx, ly - eps, dbx, dby, dr);
                    const glen = Math.hypot(gx, gy) + 1e-6;
                    const nx = gx / glen;
                    const ny = gy / glen;
                    const bend = (10 + 48 * e2 * edge) * S;
                    const magX = -dlx * 0.16 * (1 - e2) * S;
                    const magY = -ly * 0.16 * (1 - e2) * S;

                    const r = sampleBilinear(srcData, gw, gh, x - nx * bend * 1.38 + magX, y - ny * bend * 1.38 + magY, 0);
                    const g = sampleBilinear(srcData, gw, gh, x - nx * bend * 1.0 + magX, y - ny * bend * 1.0 + magY, 1);
                    const b = sampleBilinear(srcData, gw, gh, x - nx * bend * 0.62 + magX, y - ny * bend * 0.62 + magY, 2);

                    const fresnel = Math.pow(edge, 2.8);
                    const topLight = Math.max(0, -nx * 0.45 - ny * 0.89);
                    const botBounce = Math.max(0, nx * 0.35 + ny * 0.92);
                    const spec = Math.pow(topLight, 3.2) * fresnel * 210 + Math.pow(botBounce, 2.6) * fresnel * 105;
                    const tint = 4 + 28 * fresnel;

                    dst[idx] = clamp(r * 1.04 + tint + spec + onAmt * 6, 0, 255);
                    dst[idx + 1] = clamp(g * 1.06 + tint + spec + onAmt * 12, 0, 255);
                    dst[idx + 2] = clamp(b * 1.1 + tint + spec + onAmt * 18, 0, 255);
                    dst[idx + 3] = Math.round(aa * 255);
                } else {
                    const aa = clamp((1.5 - dtTrack) / 2.2, 0, 1);
                    const edge = clamp(1 + dtTrack / 34, 0, 1);
                    const gx = sdRoundedBox(lx + eps, ly, tbx, tby, tr) - sdRoundedBox(lx - eps, ly, tbx, tby, tr);
                    const gy = sdRoundedBox(lx, ly + eps, tbx, tby, tr) - sdRoundedBox(lx, ly - eps, tbx, tby, tr);
                    const glen = Math.hypot(gx, gy) + 1e-6;
                    const nx = gx / glen;
                    const ny = gy / glen;
                    const bend = 16 * edge * edge * S;

                    const r = sampleBilinear(srcData, gw, gh, x - nx * bend * 1.12, y - ny * bend * 1.12, 0);
                    const g = sampleBilinear(srcData, gw, gh, x - nx * bend, y - ny * bend, 1);
                    const b = sampleBilinear(srcData, gw, gh, x - nx * bend * 0.88, y - ny * bend * 0.88, 2);

                    const rim = Math.pow(edge, 3.2) * (Math.max(0, -ny * 0.8 - nx * 0.3) * 140 + 45);
                    const glowOn = onAmt * 32;
                    dst[idx] = clamp(r * 0.78 + 14 + rim + glowOn * 0.4, 0, 255);
                    dst[idx + 1] = clamp(g * 0.82 + 18 + rim + glowOn * 1.1, 0, 255);
                    dst[idx + 2] = clamp(b * 0.88 + 26 + rim + glowOn * 1.3, 0, 255);
                    dst[idx + 3] = Math.round(aa * 255);
                }
            }
        }
        // 折射结果盖回画布（衬底只留在玻璃范围里，外面要透出页面）
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, gw, gh);
        ctx.putImageData(out, 0, 0);

        ctx.setTransform(S, 0, 0, S, halfW, halfH);

        // 轨道下方的青色焦散（原版是整片刷，这里裁进轨道，不让它糊到面板上）
        ctx.save();
        roundRect(ctx, -tbx, -tby, tw, th, tr);
        ctx.clip();
        const caus = ctx.createRadialGradient(dropCx, th * 0.52, 8, dropCx, th * 0.56, 170);
        caus.addColorStop(0, `rgba(${Math.round(lerp(130, 100, onAmt))}, 240, 255, ${0.42 + 0.22 * onAmt})`);
        caus.addColorStop(0.5, 'rgba(180, 130, 255, 0.14)');
        caus.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = caus;
        ctx.fillRect(-tbx, -tby, tw, th);
        ctx.restore();

        // 轨道描边：白 → 青 → 品红 → 白
        roundRect(ctx, -tbx, -tby, tw, th, tr);
        const rimGrad = ctx.createLinearGradient(-tbx, -tby, tbx, tby);
        rimGrad.addColorStop(0, 'rgba(255,255,255,0.88)');
        rimGrad.addColorStop(0.28, 'rgba(140,240,255,0.38)');
        rimGrad.addColorStop(0.65, 'rgba(255,140,225,0.28)');
        rimGrad.addColorStop(1, 'rgba(255,255,255,0.72)');
        ctx.strokeStyle = rimGrad;
        ctx.lineWidth = 2.6;
        ctx.stroke();

        // 球顶那道窄高光
        ctx.save();
        roundRect(ctx, dropCx - dbx + 14, -dby + 12, dropW - 28, dropH * 0.42, (dropH * 0.42) / 2);
        const topGlint = ctx.createLinearGradient(0, -dby + 12, 0, -dby + dropH * 0.54);
        topGlint.addColorStop(0, 'rgba(255,255,255,0.52)');
        topGlint.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = topGlint;
        ctx.fill();
        ctx.restore();

        // 球的玻璃壁
        roundRect(ctx, dropCx - dbx, -dby, dropW, dropH, dr);
        ctx.strokeStyle = 'rgba(255,255,255,0.82)';
        ctx.lineWidth = 2.2;
        ctx.stroke();
    }, []);

    // 第一次挂载按当前状态直接画到位（不弹一次）
    useEffect(() => {
        if (startedRef.current) return;
        startedRef.current = true;
        sampleSurface(buttonRef.current);
        eventsRef.current = checked ? [{ snap: -1, to: 1 }] : [];
        draw(0);
    }, [checked, draw, sampleSurface]);

    // 状态变了：加一条弹簧事件，跑到稳定为止
    const lastCheckedRef = useRef(checked);
    useEffect(() => {
        if (lastCheckedRef.current === checked) return;
        lastCheckedRef.current = checked;
        const now = performance.now() / 1000;
        eventsRef.current.push({ snap: now, to: checked ? 1 : 0 });
        let stopped = false;
        const tick = () => {
            if (stopped) return;
            const t = performance.now() / 1000;
            draw(t);
            if (t - now < 0.8) rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
        return () => {
            stopped = true;
            cancelAnimationFrame(rafRef.current);
        };
    }, [checked, draw]);

    return (
        <button
            ref={buttonRef}
            type="button"
            role="switch"
            aria-checked={checked}
            {...useRowAria()}
            {...(labelledBy ? { 'aria-labelledby': labelledBy } : {})}
            disabled={disabled}
            onClick={() => onChange(!checked)}
            onPointerDown={() => { pressRef.current = 1; }}
            onPointerUp={() => { pressRef.current = 0; }}
            onPointerCancel={() => { pressRef.current = 0; }}
            className="relative shrink-0 rounded-full disabled:cursor-not-allowed disabled:opacity-40"
            style={{ width: TRACK_W, height: TRACK_H }}
        >
            <canvas
                ref={canvasRef}
                aria-hidden="true"
                width={CANVAS_W}
                height={CANVAS_H}
                className="pointer-events-none absolute"
                style={{
                    // 画布按 DPR 放大存像素，显示时必须缩回 CSS 尺寸，否则会画成两倍宽、溢出这一行
                    width: CANVAS_W / DPR,
                    height: CANVAS_H / DPR,
                    left: (TRACK_W - CANVAS_W / DPR) / 2,
                    top: (TRACK_H - CANVAS_H / DPR) / 2,
                }}
            />
        </button>
    );
};

export default GlassSwitchCanvas;
