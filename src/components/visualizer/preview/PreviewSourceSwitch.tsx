import React from 'react';
import { useTranslation } from 'react-i18next';
import { Tooltip } from '../../modal/settings/kit';

// src/components/visualizer/preview/PreviewSourceSwitch.tsx
// The choice laid over a lyric preview's top right, left of its pause button: whether the window
// draws what the player is showing now. One switch, so it is one pill that turns the live picture
// on and off, the size of the pause button beside it.

export type PreviewSource = 'builtin' | 'live';

type PreviewSourceSwitchProps = {
    value: PreviewSource;
    onChange: (value: PreviewSource) => void;
    /** Live is chosen, but the player has no lyrics to show: the sample is drawn in its place. */
    liveEmpty: boolean;
    /** Where it sits; the default is the lyric style window's, beside its pause button. */
    className?: string;
};

const PreviewSourceSwitch: React.FC<PreviewSourceSwitchProps> = ({
    value,
    onChange,
    liveEmpty,
    className = 'absolute right-[52px] top-3 z-40 inline-flex',
}) => {
    const { t } = useTranslation();
    const live = value === 'live';

    return (
        <Tooltip text={live && liveEmpty ? t('options.previewSourceLiveEmpty') : t('options.previewSourceLive')} className={className}>
            <button
                type="button"
                aria-pressed={live}
                onClick={() => onChange(live ? 'builtin' : 'live')}
                className={`st-t-fast inline-flex h-8 shrink-0 items-center rounded-full px-3 text-xs font-medium transition-colors ${
                    live ? 'bg-white/90 text-black hover:bg-white' : 'bg-black/45 text-white hover:bg-black/65'
                }`}
            >
                {t('options.previewSourceLive')}
            </button>
        </Tooltip>
    );
};

export default PreviewSourceSwitch;
