import type React from 'react';

// src/components/floating-player/GlassFlow.tsx
// 只留下「玻璃底料」这一件事。
//
// 以前这里还挂着一层会流动的水光（扫光 + 软光点 + 水纹）。主人看下来两条都不满意：
// 一是它怎么调都会泛白或泛蓝，二是这些动效跑在一块大面积的 backdrop-filter 上面，
// 每帧都要重算背后那层模糊，安卓上看着像在抽搐。所以整层水光已经删干净，
// 现在玻璃只剩：一层很淡的中性白 + 很大的模糊半径 —— 透，糊，不上色。
//
// 播放卡和播放队列面板都从这儿拿底料，写一处两边一起变。

/**
 * 玻璃底料：播放卡和播放队列面板共用。
 * 只用中性白、透明度压到很低、模糊半径给大；背后是什么颜色就透什么颜色。
 */
export const glassSurface = (isDaylight: boolean): React.CSSProperties => (isDaylight
    ? {
        background: 'linear-gradient(160deg, rgba(255,255,255,0.11) 0%, rgba(255,255,255,0.05) 50%, rgba(255,255,255,0.09) 100%)',
        backdropFilter: 'blur(20px) saturate(112%)',
        WebkitBackdropFilter: 'blur(20px) saturate(112%)',
    }
    : {
        background: 'linear-gradient(160deg, rgba(20,22,28,0.28) 0%, rgba(10,11,16,0.20) 100%)',
        backdropFilter: 'blur(20px) saturate(110%)',
        WebkitBackdropFilter: 'blur(20px) saturate(110%)',
    });

export default glassSurface;
