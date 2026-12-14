import React from 'react';

// src/components/floating-player/GlassFlow.tsx
// 玻璃里那层慢慢流的水光。播放卡和播放队列面板共用这一份：同一套贴图、同一档速度，
// 两块玻璃摆在同一个画面里才不会一块像磨砂、一块像白纸。
// 只动 transform（合成层里跑），没有 filter，底下的模糊和取词都不受影响。

export const GLASS_FLOW_CSS = `
.hh-glass-flow { position: absolute; inset: -40%; pointer-events: none; overflow: hidden; }
/* 斜着扫过去的一道水光 */
.hh-glass-flow::before { content: ''; position: absolute; inset: 0; }
/* 两团软光点，慢一档，和扫光错开 */
.hh-glass-flow::after { content: ''; position: absolute; inset: 0; }
.hh-glass-flow--light::before { background: linear-gradient(104deg, transparent 34%, rgba(255,255,255,0.34) 46%, rgba(255,255,255,0.12) 53%, transparent 64%); animation: hh-sheen 7.5s ease-in-out infinite; }
.hh-glass-flow--dark::before { background: linear-gradient(104deg, transparent 34%, rgba(255,255,255,0.13) 46%, rgba(255,255,255,0.05) 53%, transparent 64%); animation: hh-sheen 7.5s ease-in-out infinite; }
.hh-glass-flow--light::after { background: radial-gradient(36% 44% at 30% 26%, rgba(255,255,255,0.42), transparent 70%), radial-gradient(32% 38% at 72% 74%, rgba(255,255,255,0.28), transparent 72%); animation: hh-flow-a 11s ease-in-out infinite alternate; }
.hh-glass-flow--dark::after { background: radial-gradient(36% 44% at 30% 26%, rgba(255,255,255,0.14), transparent 70%), radial-gradient(32% 38% at 72% 74%, rgba(255,255,255,0.09), transparent 72%); animation: hh-flow-a 11s ease-in-out infinite alternate; }
@keyframes hh-sheen { 0% { transform: translate3d(-38%, 0, 0); } 55% { transform: translate3d(6%, 0, 0); } 100% { transform: translate3d(38%, 0, 0); } }
@keyframes hh-flow-a { 0% { transform: translate3d(-6%, -8%, 0) scale(1.1); } 100% { transform: translate3d(8%, 10%, 0) scale(1.26); } }
`;

type GlassFlowProps = {
    isDaylight: boolean;
    className?: string;
};

const GlassFlow: React.FC<GlassFlowProps> = ({ isDaylight, className }) => (
    <span
        aria-hidden
        className={`hh-glass-flow ${isDaylight ? 'hh-glass-flow--light' : 'hh-glass-flow--dark'}${className ? ` ${className}` : ''}`}
    />
);

export default GlassFlow;