import { create } from 'zustand';
import { getStoredString, setStoredString } from './storagePrimitives';

// src/stores/useGlowSilkPaletteStore.ts
// 唱片背后那圈浮光（GlowHalo / glowSilk）的配色选择。
// 四套配色对应 components/floating-player/glowSilk.ts 的 colorMap：rose 玫瑰 / iris 鸢尾 / ice 冰川 / gold 琥珀。

export type GlowSilkPalette = 'rose' | 'iris' | 'ice' | 'gold';

const PALETTE_KEY = 'glow_silk_palette';

const PALETTE_ORDER: readonly GlowSilkPalette[] = ['rose', 'iris', 'ice', 'gold'];

const readStoredPalette = (): GlowSilkPalette => {
    const saved = getStoredString(PALETTE_KEY, 'gold');
    return PALETTE_ORDER.includes(saved as GlowSilkPalette) ? (saved as GlowSilkPalette) : 'gold';
};

export type GlowSilkPaletteState = {
    /** 当前选择的配色。 */
    palette: GlowSilkPalette;
    setPalette: (palette: GlowSilkPalette) => void;
};

/** 配色选项：展示色与 glowSilk.ts 的 colorMap accent 对齐；labelKey 走 i18n。 */
export const PALETTE_OPTIONS: ReadonlyArray<{ id: GlowSilkPalette; color: string; labelKey: string }> = [
    { id: 'rose', color: '#ff76b9', labelKey: 'options.glowSilkPalette_rose' },
    { id: 'iris', color: '#ae8aff', labelKey: 'options.glowSilkPalette_iris' },
    { id: 'ice', color: '#66ddf5', labelKey: 'options.glowSilkPalette_ice' },
    { id: 'gold', color: '#ffa964', labelKey: 'options.glowSilkPalette_gold' },
];

export const useGlowSilkPaletteStore = create<GlowSilkPaletteState>((set) => ({
    palette: readStoredPalette(),
    setPalette: (palette) => {
        set({ palette });
        setStoredString(PALETTE_KEY, palette);
    },
}));
