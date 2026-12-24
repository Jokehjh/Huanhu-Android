import { create } from 'zustand';

// src/stores/useJokePlayerBarStore.ts
// 底部播放条自己的四个数：整体缩放、额外宽度、空闲是否收起、展开是否居中。存在本机，改动立刻生效。

const STORAGE_KEY = 'joke_player_bar_prefs';

export const JOKE_BAR_SCALE_MIN = 0.85;
export const JOKE_BAR_SCALE_MAX = 1.15;
export const JOKE_BAR_WIDTH_MIN = 0;
export const JOKE_BAR_WIDTH_MAX = 96;
/** 自动隐藏延时范围（秒）与默认值。 */
export const AUTO_HIDE_DELAY_MIN = 2;
export const AUTO_HIDE_DELAY_MAX = 10;
const AUTO_HIDE_DELAY_DEFAULT = 4;

type Prefs = { scale: number; widthExtra: number; autoHide: boolean; centerExpanded: boolean; autoHideDelaySec: number };

const DEFAULTS: Prefs = { scale: 1, widthExtra: 0, autoHide: true, centerExpanded: false, autoHideDelaySec: AUTO_HIDE_DELAY_DEFAULT };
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
            autoHideDelaySec: clampNumber(parsed.autoHideDelaySec, AUTO_HIDE_DELAY_MIN, AUTO_HIDE_DELAY_MAX, DEFAULTS.autoHideDelaySec),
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
    setAutoHideDelaySec: (value: number) => void;
    /** 运行态：播放页空闲后整套 chrome（返回钮、圆盘）是否已隐藏；不持久化。 */
    chromeIdleHidden: boolean;
    setChromeIdleHidden: (value: boolean) => void;
};

const snapshot = (state: Prefs): Prefs => ({
    scale: state.scale,
    widthExtra: state.widthExtra,
    autoHide: state.autoHide,
    centerExpanded: state.centerExpanded,
    autoHideDelaySec: state.autoHideDelaySec,
});

const initial = read();

export const useJokePlayerBarStore = create<JokePlayerBarState>((set, get) => ({
    ...initial,
    chromeIdleHidden: false,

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

    setAutoHideDelaySec(value) {
        const autoHideDelaySec = clampNumber(value, AUTO_HIDE_DELAY_MIN, AUTO_HIDE_DELAY_MAX, AUTO_HIDE_DELAY_DEFAULT);
        set({ autoHideDelaySec });
        write({ ...snapshot(get()), autoHideDelaySec });
    },

    setChromeIdleHidden(value) {
        set({ chromeIdleHidden: value });
    },
}));
