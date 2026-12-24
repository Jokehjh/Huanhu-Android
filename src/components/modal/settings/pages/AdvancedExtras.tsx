import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAndroidLayoutSettingsStore } from '../../../../stores/useAndroidLayoutSettingsStore';
import { usePlayerChromeSettingsStore } from '../../../../stores/usePlayerChromeSettingsStore';
import { IS_ANDROID_WEBVIEW } from '../../../../utils/platform';
import {
    readNativeAdaptiveLayout,
    readStoredAdaptiveLayout,
    writeStoredAdaptiveLayout,
    applyNativeAdaptiveLayout,
} from '../../../../services/adaptiveLayout';
import { Group, Row, Toggle, option, type SettingsGroupDef, type SettingsOptionDef } from '../kit';
import { WebStageRows } from './integration/StageModeRows';
import ListenStatsGroup from './ListenStatsGroup';
import LogReportGroup from './LogReportGroup';
import { useSettingsPage } from './settingsPageContext';

// src/components/modal/settings/pages/AdvancedExtras.tsx
// 高级分类里的附加开关：安卓外壳（自适应分辨率、屏幕常亮）与舞台 / 透明背景。
// 这些原本散在通用页、连接与集成页，按产品要求归到「高级」。

const ANDROID_SHELL: SettingsGroupDef = { id: 'androidShell', titleKey: 'options.settingsHeadingAndroid' };
const STREAMING: SettingsGroupDef = { id: 'streaming', titleKey: 'options.settingsHeadingStreaming' };

const O = {
    adaptiveDisplay: option(ANDROID_SHELL, 'adaptiveDisplay', 'options.adaptiveDisplay'),
    keepScreenOn: option(ANDROID_SHELL, 'keepScreenOn', 'options.keepScreenOn'),
    transparentBackground: option(STREAMING, 'transparentPlayerBackground', 'options.transparentPlayerBackground'),
    stage: option(STREAMING, 'stageMode', 'options.stageMode'),
    stageSource: option(STREAMING, 'stageSource', 'options.stageSource'),
};

export const ADVANCED_EXTRAS_OPTIONS: SettingsOptionDef[] = Object.values(O);

const AdvancedExtras: React.FC = () => {
    const { t } = useTranslation();
    const { isElectron, onToggleTransparentPlayerBackground } = useSettingsPage();

    // 安卓外壳：只有原生壳里这些开关才有意义，桌面上整组不渲染。
    const keepScreenOnEnabled = useAndroidLayoutSettingsStore(state => state.keepScreenOnEnabled);
    const setKeepScreenOnEnabled = useAndroidLayoutSettingsStore(state => state.setKeepScreenOnEnabled);
    // 初值用本地兜底缓存（同步可读），首帧就把开关挂上，不空占位；原生读到真实值后校正覆盖。
    const [adaptiveDisplayEnabled, setAdaptiveDisplayEnabled] = useState(() => readStoredAdaptiveLayout());
    useEffect(() => {
        if (!IS_ANDROID_WEBVIEW) return undefined;
        let mounted = true;

        // 服务层内部已有超时兜底；桥缺失 / 方法缺失 / 回包拒绝都回退到本地缓存值，
        // 不会让开关停在空白占位上。
        void readNativeAdaptiveLayout(readStoredAdaptiveLayout()).then(value => {
            if (!mounted) return;
            setAdaptiveDisplayEnabled(value);
        });

        return () => {
            mounted = false;
        };
    }, []);
    const toggleAdaptiveDisplay = async (next: boolean) => {
        setAdaptiveDisplayEnabled(next);
        writeStoredAdaptiveLayout(next);
        const ok = await applyNativeAdaptiveLayout(next);
        if (!ok) {
            // 原生没套上：回滚界面与缓存，避免 UI 与原生状态长期不符。
            setAdaptiveDisplayEnabled(!next);
            writeStoredAdaptiveLayout(!next);
        }
    };

    const transparentPlayerBackground = usePlayerChromeSettingsStore(state => state.transparentPlayerBackground);

    return (
        <>
            {IS_ANDROID_WEBVIEW && (
                <Group def={ANDROID_SHELL}>
                    <Row option={O.adaptiveDisplay} hint={t('options.adaptiveDisplayDesc')}>
                        <Toggle checked={adaptiveDisplayEnabled} onChange={next => void toggleAdaptiveDisplay(next)} />
                    </Row>
                    <Row option={O.keepScreenOn} hint={t('options.keepScreenOnDesc')}>
                        <Toggle checked={keepScreenOnEnabled} onChange={setKeepScreenOnEnabled} />
                    </Row>
                </Group>
            )}

            <Group def={STREAMING}>
                <Row option={O.transparentBackground} hint={t('options.transparentPlayerBackgroundDesc')}>
                    <Toggle checked={transparentPlayerBackground} onChange={onToggleTransparentPlayerBackground} />
                </Row>
                {!isElectron && <WebStageRows />}
            </Group>

            <ListenStatsGroup />
            <LogReportGroup />
        </>
    );
};

export default AdvancedExtras;
