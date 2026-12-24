// src/components/visualizer/hiddenModes.ts
// 从选择器、随机池等用户可选列表里隐藏的内建模式。判定与集合放在 types/visualizerModes.ts，
// 这里只做转发，方便 UI 层按惯例引用。

export {
    HIDDEN_VISUALIZER_MODES,
    HIDDEN_VISUALIZER_BACKGROUND_MODES,
    isHiddenVisualizerMode,
    isHiddenBackgroundMode,
} from '../../types/visualizerModes';

export type { VisualizerMode, VisualizerBackgroundMode } from '../../types';
