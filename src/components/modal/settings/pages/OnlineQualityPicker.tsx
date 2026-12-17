import React from 'react';
import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { AudioQualityPreference } from '../../../../types/onlineMusic';

// 在线播放音质选择：图三样式的居中大列表（标题 + 当前档位副标题 + 纵向选项 + 选中勾）。
// 偏好仍写入 useAudioSettingsStore，实际播放时由 omni 按当前音源支持的档位自动降级。

const OPTIONS: ReadonlyArray<{ value: AudioQualityPreference; label: string }> = [
    { value: 'standard', label: '标准' },
    { value: 'high', label: '高品质' },
    { value: 'ultra', label: '超高品质' },
    { value: 'lossless', label: '无损' },
    { value: 'hires', label: 'Hi-Res' },
];

export const onlineQualityLabel = (quality: AudioQualityPreference): string =>
    OPTIONS.find(option => option.value === quality)?.label ?? quality;

type OnlineQualityPickerProps = {
    open: boolean;
    current: AudioQualityPreference;
    onSelect: (quality: AudioQualityPreference) => void;
    onClose: () => void;
};

const OnlineQualityPicker: React.FC<OnlineQualityPickerProps> = ({ open, current, onSelect, onClose }) => {
    const { t } = useTranslation();
    if (!open) return null;

    return (
        <div
            className="fixed inset-0 z-[200] flex items-center justify-center bg-black/40 p-6"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label={t('settings.onlineAudioQuality', { defaultValue: '在线播放音质' })}
        >
            <div
                className="w-full max-w-[340px] rounded-[24px] bg-[var(--st-card)] p-5 shadow-2xl"
                onClick={event => event.stopPropagation()}
            >
                <div className="text-[22px] font-bold leading-7 text-[color:var(--st-t1)]">
                    {t('settings.onlineAudioQuality', { defaultValue: '在线播放音质' })}
                </div>
                <div className="mt-1 text-[15px] leading-5 text-[color:var(--st-t3)]">
                    {onlineQualityLabel(current)}
                </div>

                <div className="mt-3">
                    {OPTIONS.map(option => {
                        const active = option.value === current;
                        return (
                            <button
                                key={option.value}
                                type="button"
                                onClick={() => {
                                    onSelect(option.value);
                                    onClose();
                                }}
                                className="flex w-full items-center justify-between rounded-xl px-2 py-3 text-left transition-colors hover:bg-[var(--st-fill)]"
                            >
                                <span
                                    className={
                                        active
                                            ? 'text-[18px] font-semibold leading-6 text-[color:var(--st-accent,#2f7cf6)]'
                                            : 'text-[18px] leading-6 text-[color:var(--st-t1)]'
                                    }
                                >
                                    {option.label}
                                </span>
                                {active && (
                                    <Check size={22} className="shrink-0 text-[color:var(--st-accent,#2f7cf6)]" />
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};

export default OnlineQualityPicker;
