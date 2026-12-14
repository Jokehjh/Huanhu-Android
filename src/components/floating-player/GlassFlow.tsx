import React from 'react';

// src/components/floating-player/GlassFlow.tsx
// 玻璃里那层慢慢流的水光。播放卡和播放队列面板共用这一份：同一套贴图、同一档速度，
// 两块玻璃摆在同一个画面里才不会一块像磨砂、一块像白纸。
// 动效只改 transform 与 opacity，跑在合成层；水纹那层有一道静态的 blur，用来把硬边揉软。

export const GLASS_FLOW_CSS = `
.hh-glass-flow { position: absolute; inset: -40%; pointer-events: none; overflow: hidden; }
/* 斜着扫过去的一道水光 */
.hh-glass-flow::before { content: ''; position: absolute; inset: 0; }
/* 两团软光点，慢一档，和扫光错开 */
.hh-glass-flow::after { content: ''; position: absolute; inset: 0; }
/* 两道贴着斜线爬的水纹，一前一后错开半个周期，看着像水一直在流 */
.hh-glass-flow__wave { position: absolute; inset: -30% -55%; opacity: 0; will-change: transform; }
.hh-glass-flow--light::before { background: linear-gradient(104deg, transparent 34%, rgba(255,255,255,0.26) 46%, rgba(255,255,255,0.08) 53%, transparent 64%); animation: hh-sheen 7.5s ease-in-out infinite; }
.hh-glass-flow--dark::before { background: linear-gradient(104deg, transparent 34%, rgba(255,255,255,0.10) 46%, rgba(255,255,255,0.04) 53%, transparent 64%); animation: hh-sheen 7.5s ease-in-out infinite; }
.hh-glass-flow--light::after { background: radial-gradient(36% 44% at 30% 26%, rgba(255,255,255,0.30), transparent 70%), radial-gradient(32% 38% at 72% 74%, rgba(255,255,255,0.20), transparent 72%); animation: hh-flow-a 11s ease-in-out infinite alternate; }
.hh-glass-flow--dark::after { background: radial-gradient(36% 44% at 30% 26%, rgba(255,255,255,0.12), transparent 70%), radial-gradient(32% 38% at 72% 74%, rgba(255,255,255,0.08), transparent 72%); animation: hh-flow-a 11s ease-in-out infinite alternate; }
.hh-glass-flow--light .hh-glass-flow__wave { background: linear-gradient(97deg, transparent 26%, rgba(255,255,255,0.22) 42%, rgba(203,226,255,0.30) 50%, rgba(255,255,255,0.16) 58%, transparent 74%); filter: blur(14px); animation: hh-wave 11s linear infinite; }
.hh-glass-flow--light .hh-glass-flow__wave--b { animation-delay: -5.5s; }
.hh-glass-flow--dark .hh-glass-flow__wave { background: linear-gradient(97deg, transparent 26%, rgba(255,255,255,0.09) 42%, rgba(150,178,220,0.16) 50%, rgba(255,255,255,0.06) 58%, transparent 74%); filter: blur(14px); animation: hh-wave 11s linear infinite; }
.hh-glass-flow--dark .hh-glass-flow__wave--b { animation-delay: -5.5s; }
@keyframes hh-sheen { 0% { transform: translate3d(-38%, 0, 0); } 55% { transform: translate3d(6%, 0, 0); } 100% { transform: translate3d(38%, 0, 0); } }
@keyframes hh-flow-a { 0% { transform: translate3d(-6%, -8%, 0) scale(1.1); } 100% { transform: translate3d(8%, 10%, 0) scale(1.26); } }
@keyframes hh-wave { 0% { transform: translate3d(-46%, 6%, 0) rotate(-7deg) scaleY(1); opacity: 0; } 12% { opacity: 1; } 88% { opacity: 1; } 100% { transform: translate3d(46%, -6%, 0) rotate(-7deg) scaleY(1.06); opacity: 0; } }
`;

/**
 * 玻璃底料：播放卡和播放队列面板都从这儿取，别各写一份。
 * 底色走一点点冷调（不是纯白），靠近底边那半张播放条的样子；
 * 底下再亮的地方也不会被糊成一整块白纸。
 */
export const glassSurface = (isDaylight: boolean): React.CSSProperties => (isDaylight
    ? {
        // 只给很薄的一层冷调，剩下的交给 backdrop-blur 去糊背后的东西：
        // 玻璃要能透出来，不能糊成一块白纸。
        background: 'linear-gradient(160deg, rgba(255,255,255,0.26) 0%, rgba(226,236,252,0.16) 46%, rgba(203,219,246,0.22) 100%)',
        backdropFilter: 'blur(44px) saturate(175%)',
        WebkitBackdropFilter: 'blur(44px) saturate(175%)',
    }
    : {
        background: 'linear-gradient(160deg, rgba(30,34,44,0.34) 0%, rgba(16,18,25,0.26) 100%)',
        backdropFilter: 'blur(46px) saturate(160%)',
        WebkitBackdropFilter: 'blur(46px) saturate(160%)',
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