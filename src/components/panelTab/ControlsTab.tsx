import React from 'react';
import { Theme, VisualizerMode } from '../../types';
import AppearanceSection from './controls/AppearanceSection';

// src/components/panelTab/ControlsTab.tsx
// 控制标签页只负责装配：外观（歌词样式、背景、播放页透明背景）。
// 音量、场景、主题来源/日夜间/生成 AI 主题等已收进设置窗口，这里不再重复摆放。

interface ControlsTabProps {
    theme: Theme;
    onThemeChange: (theme: Theme) => void;
    isDaylight: boolean;
    visualizerMode: VisualizerMode;
    onVisualizerModeChange: (mode: VisualizerMode) => void;
    useCoverColorBg: boolean;
    onToggleCoverColorBg: (enable: boolean) => void;
    transparentPlayerBackground: boolean;
    onToggleTransparentPlayerBackground: (enable: boolean) => void;
    onGenerateAITheme: () => void;
    isGeneratingTheme: boolean;
    canGenerateAITheme: boolean;
    onClosePanel?: () => void;
}

const ControlsTab: React.FC<ControlsTabProps> = ({
    theme,
    onThemeChange,
    isDaylight,
    visualizerMode,
    onVisualizerModeChange,
    useCoverColorBg,
    onToggleCoverColorBg,
    transparentPlayerBackground,
    onToggleTransparentPlayerBackground,
    onGenerateAITheme,
    isGeneratingTheme,
    canGenerateAITheme,
    onClosePanel,
}) => (
    <div>
        <AppearanceSection
            theme={theme}
            onThemeChange={onThemeChange}
            isDaylight={isDaylight}
            visualizerMode={visualizerMode}
            onVisualizerModeChange={onVisualizerModeChange}
            useCoverColorBg={useCoverColorBg}
            onToggleCoverColorBg={onToggleCoverColorBg}
            transparentPlayerBackground={transparentPlayerBackground}
            onToggleTransparentPlayerBackground={onToggleTransparentPlayerBackground}
            onGenerateAITheme={onGenerateAITheme}
            isGeneratingTheme={isGeneratingTheme}
            canGenerateAITheme={canGenerateAITheme}
            onClosePanel={onClosePanel}
        />
    </div>
);

export default ControlsTab;
