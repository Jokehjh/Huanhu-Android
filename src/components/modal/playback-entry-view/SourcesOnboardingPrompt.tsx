import React, { useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { SourcesOnboardingOptions } from './SourcesOnboardingOptions';
import { submitSourcesOnboarding } from './sourcesOnboarding';
import { usePlaybackEntryViewStore } from '../../../stores/usePlaybackEntryViewStore';
import { useThemeSettingsStore } from '../../../stores/useThemeSettingsStore';
import { openSettings } from '../../../stores/useSettingsModalStore';
import { settingsAnchorSubview } from '../../../utils/settingsAnchorModel';
import type { Theme } from '../../../types';

// src/components/modal/playback-entry-view/SourcesOnboardingPrompt.tsx
// 首启引导的最后剩下的一页：桌面版新配置「你用哪些平台听歌」（Folium 2.0 方案 §5.3）。
//
// 2026-12-12：原来的「资料库用哪种界面」「点击播放后进入哪个视图」两页从启动流程里删掉了，两项都只在
// 设置里改（界面设置 → 资料库界面；播放页 → 播放后进入的视图）。这个弹窗因此只剩音源这一页，
// 安卓端不会出现（withSources 只有桌面主进程才会给）。

export const SourcesOnboardingPrompt: React.FC<{ theme?: Theme | null }> = ({ theme }) => {
    const { t } = useTranslation();
    const isOpen = usePlaybackEntryViewStore(state => state.isPlaybackEntryViewPromptOpen);
    const closeStoredPrompt = usePlaybackEntryViewStore(state => state.closePlaybackEntryViewPrompt);
    const closePrompt = useCallback(() => {
        // Ticks (or the lack of them) go to the main process in one go when the page closes, however it closes.
        void submitSourcesOnboarding();
        closeStoredPrompt();
    }, [closeStoredPrompt]);

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.3 }}
                    className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 p-4"
                    onClick={closePrompt}
                >
                    <motion.div
                        initial={{ scale: 0.95, opacity: 0, y: 20 }}
                        animate={{ scale: 1, opacity: 1, y: 0 }}
                        exit={{ scale: 0.95, opacity: 0, y: 10 }}
                        transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                        onClick={(event) => event.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="sources-onboarding-prompt-title"
                        data-testid="sources-onboarding-prompt"
                        className={`${panelClass(theme)} jk-layer jk-scroll border rounded-[2rem] max-w-lg w-full max-h-[85vh] p-8 shadow-xl relative overflow-y-auto overflow-x-hidden hide-scrollbar`}
                        style={{ willChange: 'transform, opacity', contain: 'layout paint' }}
                    >
                        <div id="sources-onboarding-prompt-title" className={`text-lg font-semibold ${textPrimary(theme)}`}>
                            {t('sourcesOnboarding.title')}
                        </div>
                        <div className={`mt-2 text-sm leading-relaxed ${textSecondary(theme)}`}>
                            {t('sourcesOnboarding.description')}
                        </div>

                        <div className="mt-5">
                            <SourcesOnboardingOptions
                                isDaylight={isDaylight(theme)}
                                accentColor={accentColor(theme)}
                                // Navidrome (not a source mod): the dialog closes as answered and its connection in Settings opens.
                                onOpenNavidrome={() => {
                                    closePrompt();
                                    openSettings('options', settingsAnchorSubview('navidrome'), null, 'navidrome');
                                }}
                            />
                        </div>

                        <div className={`mt-5 text-[11px] ${textSecondary(theme)}`}>
                            {t('sourcesOnboarding.settingsHint')}
                        </div>

                        <div className="mt-5 flex items-center justify-end">
                            <button
                                type="button"
                                data-testid="sources-onboarding-prompt-confirm"
                                onClick={closePrompt}
                                className={`px-5 py-2.5 rounded-full text-sm font-medium transition-all ${primaryButtonClass(theme)}`}
                            >
                                {t('playbackEntryView.confirm')}
                            </button>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

const isDaylight = (theme?: Theme | null): boolean => useThemeSettingsStore.getState().isDaylight;

// Native skin: one amber hue, no second accent colour anywhere in the UI.
const accentColor = (theme?: Theme | null): string => {
    const daylight = isDaylight(theme);
    const nativeSkin = typeof document !== 'undefined' && document.documentElement.dataset.jkNative === 'true';
    if (nativeSkin) return daylight ? '#B4791F' : '#E9B45C';
    return theme?.accentColor || (daylight ? '#3b82f6' : '#60a5fa');
};

const panelClass = (theme?: Theme | null): string => (isDaylight(theme) ? 'bg-white border-zinc-200' : 'bg-[#18181b] border-zinc-800');
const textPrimary = (theme?: Theme | null): string => (isDaylight(theme) ? 'text-zinc-900' : 'text-zinc-50');
const textSecondary = (theme?: Theme | null): string => (isDaylight(theme) ? 'text-zinc-500' : 'text-zinc-400');
const primaryButtonClass = (theme?: Theme | null): string => (isDaylight(theme)
    ? 'bg-gradient-to-r from-zinc-800 to-zinc-900 hover:from-zinc-700 hover:to-zinc-800 text-white shadow-xl shadow-zinc-900/10'
    : 'bg-gradient-to-r from-zinc-100 to-white hover:from-white hover:to-zinc-100 text-zinc-900 shadow-xl shadow-white/10');