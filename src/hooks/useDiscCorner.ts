import { useCallback, useSyncExternalStore } from 'react';

// src/hooks/useDiscCorner.ts
// 播放卡（圆盘）停在哪个下角。歌词/控制面板与把手永远站在它对面：卡片挪到左边，面板就贴右边。
// 取值与 DiscPlayer 写的本地键 huanhu.discCorner 同源，切边时由 DiscPlayer 派发事件通知本标签。

export type DiscCorner = 'left' | 'right';

const STORAGE_KEY = 'huanhu.discCorner';
const CHANGE_EVENT = 'huanhu:disc-corner';

export function readDiscCorner(): DiscCorner {
    if (typeof window === 'undefined') return 'right';
    try {
        return window.localStorage.getItem(STORAGE_KEY) === 'left' ? 'left' : 'right';
    } catch {
        return 'right';
    }
}

function subscribe(onChange: () => void): () => void {
    if (typeof window === 'undefined') return () => {};
    window.addEventListener('storage', onChange);
    window.addEventListener(CHANGE_EVENT, onChange);
    return () => {
        window.removeEventListener('storage', onChange);
        window.removeEventListener(CHANGE_EVENT, onChange);
    };
}

function getSnapshot(): DiscCorner {
    return readDiscCorner();
}

/** 播放卡当前停在哪个下角；面板/把手据此站到对面。 */
export function useDiscCorner(): DiscCorner {
    return useSyncExternalStore(subscribe, getSnapshot, () => 'right');
}

/** DiscPlayer 切边并写回本地键后调用，让同一标签内订阅方立刻刷新。 */
export function notifyDiscCornerChanged(): void {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new Event(CHANGE_EVENT));
}
