import { create } from 'zustand';
import { getStoredString, setStoredString } from './storagePrimitives';

// src/stores/useGlowSilkShapeStore.ts
// 唱片背后那圈浮光（GlowHalo / glowSilk）的形态选择。
// 四种固定形态对应 glowSilk 的 dispatch：[flower, orbit, water, butterfly]；
// 「随机」沿用旧行为：按每首歌的 key 取 hash，每首歌换一种；「关闭」整圈浮光不绘制。

export type GlowSilkShape = 'random' | 'flower' | 'orbit' | 'water' | 'butterfly' | 'off';

const SHAPE_KEY = 'glow_silk_shape';

const SHAPE_ORDER: readonly GlowSilkShape[] = ['random', 'flower', 'orbit', 'water', 'butterfly', 'off'];

/** 固定形态 → glowSilk shape 编号（0..3）。 */
const SHAPE_INDEX: Record<Exclude<GlowSilkShape, 'random' | 'off'>, number> = {
    flower: 0,
    orbit: 1,
    water: 2,
    butterfly: 3,
};

const readStoredShape = (): GlowSilkShape => {
    const saved = getStoredString(SHAPE_KEY, 'random');
    return SHAPE_ORDER.includes(saved as GlowSilkShape) ? (saved as GlowSilkShape) : 'random';
};

export type GlowSilkShapeState = {
    /** 当前选择：随机或某一种固定形态。 */
    glowSilkShape: GlowSilkShape;
    setGlowSilkShape: (shape: GlowSilkShape) => void;
};

export const useGlowSilkShapeStore = create<GlowSilkShapeState>(set => ({
    glowSilkShape: readStoredShape(),
    setGlowSilkShape: (shape) => {
        set({ glowSilkShape: shape });
        setStoredString(SHAPE_KEY, shape);
    },
}));

/** 歌曲 key 散列：与 DiscPlayer 旧版一致，保证随机结果稳定。 */
const hashSongKey = (key: string): number => {
    let hash = 0;
    for (let i = 0; i < key.length; i += 1) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
    return hash;
};

/**
 * 把设置 + 当前歌曲 key 解析成 glowSilk 的 shape 编号（0..3）。
 * 固定形态直接给对应编号；随机按歌曲 hash，每首歌换一种；关闭态不参与绘制（编号兜底 0）。
 */
export const resolveGlowSilkIndex = (shape: GlowSilkShape, songKey: string): number => {
    if (shape === 'off') return 0;
    if (shape === 'random') return hashSongKey(songKey) % 4;
    return SHAPE_INDEX[shape];
};
