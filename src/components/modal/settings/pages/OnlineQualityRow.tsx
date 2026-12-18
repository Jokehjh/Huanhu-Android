import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { AudioQualityPreference } from '../../../../types/onlineMusic';
import { Reveal } from '../kit/Reveal';

// 在线播放音质：内嵌在设置卡片里的折叠行。
// 收起：标题 + 当前档位 + 下箭头；展开：在本行下方铺开选项，箭头朝上，选中项浅 accent 底 + 勾。
// 偏好写入 useAudioSettingsStore，实际播放时由 omni 按当前音源支持的档位自动降级。

const OPTIONS: ReadonlyArray<{ value: AudioQualityPreference; label: string }> = [
    { value: 'standard', label: '标准' },
    { value: 'high', label: '高品质' },
    { value: 'ultra', label: '超高品质' },
    { value: 'lossless', label: '无损' },
    { value: 'hires', label: 'Hi-Res' },
];

export const onlineQualityLabel = (quality: AudioQualityPreference): string =>
    OPTIONS.find(option => option.value === quality)?.label ?? quality;

type OnlineQualityRowProps = {
    current: AudioQualityPreference;
    onSelect: (quality: AudioQualityPreference) => void;
};

const OnlineQualityRow: React.FC<OnlineQualityRowProps> = ({ current, onSelect }) => {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);

    return (
        <div>
            <button
                type="button"
                onClick={() => setOpen(prev => !prev)}
                aria-expanded={open}
                className="st-t-fast flex min-h-16 w-full items-center justify-between gap-3 rounded-xl py-3 pl-5 pr-4 hover:bg-[var(--st-fill)]"
            >
                <div className="min-w-0">
                    <div className="text-[15px] font-medium leading-6 text-[color:var(--st-t1)]">
                        {t('settings.onlineAudioQuality', { defaultValue: '在线播放音质' })}
                    </div>
                    <div className="mt-0.5 text-[13px] leading-5 text-[color:var(--st-t3)]">
                        {onlineQualityLabel(current)}
                    </div>
                </div>
                {open ? (
                    <ChevronUp size={18} className="shrink-0 text-[color:var(--st-t2)]" />
                ) : (
                    <ChevronDown size={18} className="shrink-0 text-[color:var(--st-t2)]" />
                )}
            </button>

            <Reveal when={open}>
                <div className="flex flex-col gap-1 px-2 pb-2">
                    {OPTIONS.map(option => {
                        const active = option.value === current;
                        return (
                            <button
                                key={option.value}
                                type="button"
                                onClick={() => {
                                    onSelect(option.value);
                                    setOpen(false);
                                }}
                                className={`flex w-full items-center justify-between rounded-xl px-3 py-3 text-left transition-colors ${
                                    active
                                        ? 'bg-[color-mix(in_srgb,var(--st-accent)_13%,transparent)]'
                                        : 'hover:bg-[var(--st-fill)]'
                                }`}
                            >
                                <span
                                    className={
                                        active
                                            ? 'text-[17px] font-semibold leading-6 text-[color-mix(in_srgb,var(--st-accent)_78%,var(--text-primary))]'
                                            : 'text-[17px] leading-6 text-[color:var(--st-t1)]'
                                    }
                                >
                                    {option.label}
                                </span>
                                {active && (
                                    <Check size={20} className="shrink-0 text-[color:var(--st-accent)]" />
                                )}
                            </button>
                        );
                    })}
                </div>
            </Reveal>
        </div>
    );
};

export default OnlineQualityRow;
