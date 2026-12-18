import { useEffect, useState } from 'react';

// src/hooks/usePlayerCardReservedPx.ts
// 横屏并排时，面板要给播放卡留出的宽度：卡宽 + 一条小缝（与播放队列面板同一口径）。
// 公式复刻 floating-player/DiscPlayer.tsx 的 cardWidth，避免两处各自漂移。

const CARD_MAX_WIDTH = 386;
const SHORT_CARD_WIDTH = 322;
/** 面板与播放卡之间的横向小缝，对齐队列面板的 cardWidth + 32。 */
const CARD_GAP_PX = 32;

function measure(): { w: number; h: number } {
    if (typeof window === 'undefined') return { w: 0, h: 0 };
    return { w: window.innerWidth, h: window.innerHeight };
}

/** 横屏面板定位时需要在对应一侧预留的宽度（卡宽 + 缝）。 */
export function usePlayerCardReservedPx(): number {
    const [vp, setVp] = useState(measure);

    useEffect(() => {
        const sync = () => setVp(measure());
        window.addEventListener('resize', sync);
        window.addEventListener('orientationchange', sync);
        return () => {
            window.removeEventListener('resize', sync);
            window.removeEventListener('orientationchange', sync);
        };
    }, []);

    const short = vp.h <= 560 && vp.w > vp.h;
    const cardWidth = Math.min(short ? SHORT_CARD_WIDTH : CARD_MAX_WIDTH, Math.max(vp.w - 24, 180));
    return cardWidth + CARD_GAP_PX;
}
