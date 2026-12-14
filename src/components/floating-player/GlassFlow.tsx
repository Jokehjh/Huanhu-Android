import React from 'react';

// src/components/floating-player/GlassFlow.tsx
// 玻璃里那层慢慢流的水光。播放卡和播放队列面板共用这一份：同一套贴图、同一档速度，
// 两块玻璃摆在同一个画面里才不会一块像磨砂、一块像白纸。
//
// 两条硬规矩：
// 1) 底料不许带颜色 —— 只用中性白，蓝的、米的一概不要，颜色交给背后透上来的东西。
// 2) 水光不许是「白色颜料」—— 只给一条又窄又淡的高光带（峰值白 0.14~0.17），
//    再用大半径模糊把它揉开，看着像玻璃在反光，而不是上面盖了一层白漆。
//    试过 mix-blend-mode: soft-light，白度压不住，一块面板会重新糊成白纸，别再走那条路。

export const GLASS_FLOW_CSS = `
.hh-glass-flow { position: absolute; inset: -40%; pointer-events: none; overflow: hidden; }
/* 斜着扫过去的一道水光 */
.hh-glass-flow::before { content: ''; position: absolute; inset: 0; }
/* 两团软光点，慢一档，和扫光错开 */
.hh-glass-flow::after { content: ''; position: absolute; inset: 0; }
/* 两道贴着斜线爬的水纹，一前一后错开半个周期，看着像水一直在流 */
.hh-glass-flow__wave { position: absolute; inset: -30% -55%; will-change: transform; }
.hh-glass-flow--light::before { background: linear-gradient(104deg, transparent 45%, rgba(255,255,255,0.05) 48.5%, rgba(255,255,255,0.16) 50%, rgba(255,255,255,0.05) 51.5%, transparent 55%); animation: hh-sheen 7.5s ease-in-out infinite; }
.hh-glass-flow--dark::before { background: linear-gradient(104deg, transparent 44%, rgba(255,255,255,0.10) 50%, transparent 56%); animation: hh-sheen 7.5s ease-in-out infinite; }
.hh-glass-flow--light::after { background: radial-gradient(34% 42% at 30% 26%, rgba(255,255,255,0.10), transparent 72%), radial-gradient(30% 36% at 72% 74%, rgba(255,255,255,0.07), transparent 74%); animation: hh-flow-a 11s ease-in-out infinite alternate; }
.hh-glass-flow--dark::after { background: radial-gradient(34% 42% at 30% 26%, rgba(255,255,255,0.07), transparent 72%), radial-gradient(30% 36% at 72% 74%, rgba(255,255,255,0.05), transparent 74%); animation: hh-flow-a 11s ease-in-out infinite alternate; }
.hh-glass-flow--light .hh-glass-flow__wave { background: linear-gradient(97deg, transparent 41%, rgba(255,255,255,0.06) 46%, rgba(255,255,255,0.34) 49.6%, rgba(255,255,255,0.06) 53%, transparent 59%); filter: blur(12px); animation: hh-wave 11s linear infinite; }
.hh-glass-flow--dark .hh-glass-flow__wave { background: linear-gradient(97deg, transparent 41%, rgba(255,255,255,0.04) 46%, rgba(255,255,255,0.20) 49.6%, rgba(255,255,255,0.04) 53%, transparent 59%); filter: blur(12px); animation: hh-wave 11s linear infinite; }
.hh-glass-flow__wave--b { animation-delay: -5.5s; }
@keyframes hh-sheen { 0% { transform: translate3d(-38%, 0, 0); } 55% { transform: translate3d(6%, 0, 0); } 100% { transform: translate3d(38%, 0, 0); } }
@keyframes hh-flow-a { 0% { transform: translate3d(-6%, -8%, 0) scale(1.1); } 100% { transform: translate3d(8%, 10%, 0) scale(1.26); } }
@keyframes hh-wave { 0% { transform: translate3d(-46%, 6%, 0) rotate(-7deg) scaleY(1); opacity: 0; } 12% { opacity: 1; } 88% { opacity: 1; } 100% { transform: translate3d(46%, -6%, 0) rotate(-7deg) scaleY(1.06); opacity: 0; } }
`;

/**
 * 玻璃底料：播放卡和播放队列面板都从这儿取，别各写一份。
 * 只用中性白、透明度压到很低，模糊半径给大：背后的东西能清清楚楚透上来，
 * 玻璃只负责「糊」和「淡淡提亮」，不负责染色。
 */
export const glassSurface = (isDaylight: boolean): React.CSSProperties => (isDaylight
    ? {
        background: 'linear-gradient(160deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.04) 50%, rgba(255,255,255,0.08) 100%)',
        backdropFilter: 'blur(64px) saturate(110%)',
        WebkitBackdropFilter: 'blur(64px) saturate(110%)',
    }
    : {
        background: 'linear-gradient(160deg, rgba(20,22,28,0.26) 0%, rgba(10,11,16,0.18) 100%)',
        backdropFilter: 'blur(64px) saturate(108%)',
        WebkitBackdropFilter: 'blur(64px) saturate(108%)',
    });

type GlassFlowProps = {
    isDaylight: boolean;
    className?: string;
};

const GlassFlow: React.FC<GlassFlowProps> = ({ isDaylight, className }) => (
    <span
        aria-hidden
        className={`hh-glass-flow ${isDaylight ? 'hh-glass-flow--light' : 'hh-glass-flow--dark'}${className ? ` ${className}` : ''}`}
    >
        <span className="hh-glass-flow__wave" />
        <span className="hh-glass-flow__wave hh-glass-flow__wave--b" />
    </span>
);

export default GlassFlow;
