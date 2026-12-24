import { useEffect } from 'react';
import { useAppViewStore } from '../stores/useAppViewStore';
import { useJokePlayerBarStore, AUTO_HIDE_DELAY_MIN, AUTO_HIDE_DELAY_MAX } from '../stores/useJokePlayerBarStore';

// src/hooks/useJokeChromeIdleHide.ts
// 「播放条自动隐藏」在播放页的空闲隐藏：空闲满延时后，左上角返回钮淡出（chromeIdleHidden 运行态）。
// 卡片展开、控制面板或队列打开、离开播放页时不隐藏；隐藏后点空白/按键/滚轮都不重新唤回，
// 只有重新展开卡片（或打开面板）才会让返回钮回来。与系统的 autoHidePlayerChrome 互不干扰。

export const useJokeChromeIdleHide = () => {
    const autoHide = useJokePlayerBarStore(state => state.autoHide);
    const delaySec = useJokePlayerBarStore(state => state.autoHideDelaySec);
    const setChromeIdleHidden = useJokePlayerBarStore(state => state.setChromeIdleHidden);
    const view = useAppViewStore(state => state.view);
    const isPanelOpen = useAppViewStore(state => state.isPanelOpen);
    const isPlayerQueueOpen = useAppViewStore(state => state.isPlayerQueueOpen);
    const discCardOpen = useAppViewStore(state => state.discCardOpen);

    const active = view === 'player' && !isPanelOpen && !isPlayerQueueOpen && !discCardOpen && autoHide;

    useEffect(() => {
        if (!active) {
            setChromeIdleHidden(false);
            return undefined;
        }
        const delayMs = Math.max(AUTO_HIDE_DELAY_MIN, Math.min(AUTO_HIDE_DELAY_MAX, delaySec)) * 1000;
        let timer: number | undefined = window.setTimeout(() => setChromeIdleHidden(true), delayMs);
        return () => {
            window.clearTimeout(timer);
        };
    }, [active, delaySec, setChromeIdleHidden]);
};
