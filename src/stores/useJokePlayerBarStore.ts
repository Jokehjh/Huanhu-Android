import { create } from 'zustand';

// src/stores/useJokePlayerBarStore.ts
// 底部播放条自己的四个数：整体缩放、额外宽度、空闲是否收起、展开是否居中。存在本机，改动立刻生效。

const STORAGE_KEY = 'joke_player_bar_prefs';

export const JOKE_BAR_SCALE_MIN = 0.85;
export const JOKE_BAR_SCALE_MAX = 1.15;
export const JOKE_BAR_WIDTH_MIN = 0;
export const JOKE_BAR_WIDTH_MAX = 96;

type Prefs = { scale: number; widthExtra: number; autoHide: boolean; centerExpanded: boolean };

const DEFAULTS: Prefs = { scale: 1, widthExtra: 0, autoHide: true, centerExpanded: false };

const clampNumber = (value: unknown, min: number, max: number, fallback: number): number => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(max, Math.max(min, parsed));
};

const read = (): Prefs => {
    if (typeof window === 'undefined') return DEFAULTS;
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return DEFAULTS;
        const parsed = JSON.parse(raw) as Partial<Prefs>;
        return {
            scale: clampNumber(parsed.scale, JOKE_BAR_SCALE_MIN, JOKE_BAR_SCALE_MAX, DEFAULTS.scale),
            widthExtra: clampNumber(parsed.widthExtra, JOKE_BAR_WIDTH_MIN, JOKE_BAR_WIDTH_MAX, DEFAULTS.widthExtra),
            autoHide: typeof parsed.autoHide === 'boolean' ? parsed.autoHide : DEFAULTS.autoHide,
            centerExpanded: typeof parsed.centerExpanded === 'boolean' ? parsed.centerExpanded : DEFAULTS.centerExpanded,
        };
    } catch {
        return DEFAULTS;
    }
};

const write = (prefs: Prefs): void => {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
        // 存不下只丢偏好，不影响这次调节。
    }
};

type JokePlayerBarState = Prefs & {
    setScale: (value: number) => void;
    setWidthExtra: (value: number) => void;
    setAutoHide: (value: boolean) => void;
    setCenterExpanded: (value: boolean) => void;
};

const snapshot = (state: Prefs): Prefs => ({
    scale: state.scale,
    widthExtra: state.widthExtra,
    autoHide: state.autoHide,
    centerExpanded: state.centerExpanded,
});

const initial = read();

export const useJokePlayerBarStore = create<JokePlayerBarState>((set, get) => ({
    ...initial,

    setScale(value) {
        const scale = clampNumber(value, JOKE_BAR_SCALE_MIN, JOKE_BAR_SCALE_MAX, 1);
        set({ scale });
        write({ ...snapshot(get()), scale });
    },

    setWidthExtra(value) {
        const widthExtra = clampNumber(value, JOKE_BAR_WIDTH_MIN, JOKE_BAR_WIDTH_MAX, 0);
        set({ widthExtra });
        write({ ...snapshot(get()), widthExtra });
    },

    setAutoHide(value) {
        set({ autoHide: value });
        write({ ...snapshot(get()), autoHide: value });
    },

    setCenterExpanded(value) {
        set({ centerExpanded: value });
        write({ ...snapshot(get()), centerExpanded: value });
    },
}));
