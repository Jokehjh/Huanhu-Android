import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import ConfirmDialog from '../../../shared/ConfirmDialog';
import { useDesktopSettingsStore } from '../../../../stores/useDesktopSettingsStore';
import { usePlayerChromeSettingsStore } from '../../../../stores/usePlayerChromeSettingsStore';
import { useVisualizerSettingsStore } from '../../../../stores/useVisualizerSettingsStore';
import type { LyricAntialias } from '../../../../types';
import { LYRIC_RENDER_SCALES } from '../../../../utils/lyricRenderQuality';
import { lyricAntialiasChoices, lyricRenderScaleChoices } from '../../../visualizer/renderQuality/LyricRenderQualityRows';
import { NATIVE_BLUR_SUPPORTED } from '../../../../utils/nativeBlurSupport';
import { Group, Link, Row, Segmented, Toggle, option, useSettingsKitTheme, type SettingsGroupDef, type SettingsOptionDef } from '../kit';
import { GpuPreferenceRow } from './graphics/GpuPreferenceRow';
import { useSettingsPage } from './settingsPageContext';

// src/components/modal/settings/pages/GraphicsPage.tsx
// The 动画与性能 page: what trades picture for smoothness or works around a renderer problem
// (native blur, the lyric canvas resolution and anti-aliasing, background throttling, the
// Linux glow fix, the Windows render GPU).

/** Docs page behind the "Fix lyric animation freeze on Linux" switch. */
const CHROMIUM_FD_EXHAUSTION_DOCS_URL = 'https://folia-site.cielaniska.top/guide/chromium-fd-exhaustion';

/** Native blur is not offered on Linux. */
const IS_LINUX = typeof navigator !== 'undefined' && navigator.userAgent.toLowerCase().includes('linux');

/** The render GPU choice only does something in the Windows desktop app (electron/gpuPreference.cjs). */
const IS_WINDOWS_DESKTOP = typeof window !== 'undefined' && window.electron?.platform === 'win32';

const PERFORMANCE: SettingsGroupDef = { id: 'graphicsPerformance', titleKey: 'options.labPerformanceSection' };

const O = {
    nativeBlur: option(PERFORMANCE, 'enablePlayerPageNativeBlur', 'options.enablePlayerPageNativeBlur'),
    lyricRenderScale: option(PERFORMANCE, 'lyricRenderScale', 'options.lyricRenderScale'),
    lyricAntialias: option(PERFORMANCE, 'lyricAntialias', 'options.lyricAntialias'),
    backgroundThrottling: option(PERFORMANCE, 'backgroundThrottling', 'options.backgroundThrottling', { electronOnly: true }),
    glowFix: option(PERFORMANCE, 'glowBlurQuantize', 'options.glowBlurQuantize'),
    gpuPreference: option(PERFORMANCE, 'gpuPreference', 'options.gpuPreference', { electronOnly: true, available: () => IS_WINDOWS_DESKTOP }),
};

export const OPTIONS: SettingsOptionDef[] = [
    ...Object.values(O).filter(row => row !== O.nativeBlur || !IS_LINUX),
];

const GraphicsPage: React.FC = () => {
    const { t } = useTranslation();
    const { isDaylight } = useSettingsKitTheme();
    const { isElectron } = useSettingsPage();
    const nativeBlur = usePlayerChromeSettingsStore(state => state.enablePlayerPageNativeBlur);
    const setNativeBlur = usePlayerChromeSettingsStore(state => state.handleTogglePlayerPageNativeBlur);
    const backgroundThrottling = useDesktopSettingsStore(state => state.backgroundThrottling);
    const setBackgroundThrottling = useDesktopSettingsStore(state => state.handleToggleBackgroundThrottling);
    const visualizer = useVisualizerSettingsStore(useShallow(state => ({
        glowFix: state.glowBlurQuantize,
        setGlowFix: state.handleToggleGlowBlurQuantize,
        renderQuality: state.lyricRenderQuality,
        setRenderQuality: state.handleSetLyricRenderQuality,
    })));
    // Native blur can drop frames on some GPUs, so switching it on asks first.
    const [nativeBlurAsking, setNativeBlurAsking] = useState(false);

    return (
        <>
            <Group def={PERFORMANCE}>
                {!IS_LINUX && (
                    <Row
                        option={O.nativeBlur}
                        hint={t(NATIVE_BLUR_SUPPORTED ? 'options.enablePlayerPageNativeBlurHint' : 'options.enablePlayerPageNativeBlurUnsupported')}
                        note={t('options.enablePlayerPageNativeBlurDesc')}
                        disabled={!NATIVE_BLUR_SUPPORTED}
                    >
                        <Toggle checked={nativeBlur} disabled={!NATIVE_BLUR_SUPPORTED} onChange={enabled => (enabled ? setNativeBlurAsking(true) : setNativeBlur(false))} />
                    </Row>
                )}
                <Row option={O.lyricRenderScale} note={t('options.lyricRenderScaleDesc')}>
                    <Segmented
                        value={String(visualizer.renderQuality.scale)}
                        options={lyricRenderScaleChoices()}
                        onChange={(value) => {
                            const scale = LYRIC_RENDER_SCALES.find(candidate => String(candidate) === value);
                            if (scale) visualizer.setRenderQuality({ scale });
                        }}
                    />
                </Row>
                <Row option={O.lyricAntialias} note={t('options.lyricAntialiasDesc')}>
                    <Segmented<LyricAntialias>
                        value={visualizer.renderQuality.antialias}
                        options={lyricAntialiasChoices(t)}
                        onChange={antialias => visualizer.setRenderQuality({ antialias })}
                    />
                </Row>
                {isElectron && (
                    <Row option={O.backgroundThrottling} hint={t('options.backgroundThrottlingHint')} note={t('options.backgroundThrottlingDesc')}>
                        <Toggle checked={backgroundThrottling} onChange={setBackgroundThrottling} />
                    </Row>
                )}
                <Row
                    option={O.glowFix}
                    hint={(
                        <>
                            {t('options.glowBlurQuantizeDesc')}{' '}
                            <Link href={CHROMIUM_FD_EXHAUSTION_DOCS_URL}>{t('options.glowBlurQuantizeDocs')}</Link>
                        </>
                    )}
                >
                    <Toggle checked={visualizer.glowFix} onChange={visualizer.setGlowFix} />
                </Row>
                {IS_WINDOWS_DESKTOP && <GpuPreferenceRow option={O.gpuPreference} />}
            </Group>

            <ConfirmDialog
                isOpen={nativeBlurAsking}
                isDaylight={isDaylight}
                title={t('options.nativeBlurConfirmTitle')}
                description={t('options.nativeBlurConfirmDesc')}
                confirmText={t('options.nativeBlurConfirmAction')}
                onConfirm={() => {
                    setNativeBlur(true);
                    setNativeBlurAsking(false);
                }}
                onClose={() => setNativeBlurAsking(false)}
            />
        </>
    );
};

export default GraphicsPage;
