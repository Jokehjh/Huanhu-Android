import React from 'react';
import { Shuffle } from 'lucide-react';
import type { VisualizerMode } from '../../../types';
import type { PictureState } from '../../modal/settings/kit';
import { useVisualizerSettingsStore } from '../../../stores/useVisualizerSettingsStore';
import LyricStylePicture from '../preview/LyricStylePicture';
import { getLyricStyleCover } from '../preview/lyricStyleCovers';
import { VisualizerModeGlyph } from '../modeGlyphs';

// Random is a picker choice, never a renderer id or a separate set of style parameters.
export const RANDOM_VISUALIZER_CHOICE = '__random__';

export const drawLyricStyleChoice = (mode: VisualizerMode, state: PictureState) => {
    if (mode === RANDOM_VISUALIZER_CHOICE) {
        return <span className="grid h-full w-full place-items-center text-[color:var(--st-accent)]"><Shuffle size={28} /></span>;
    }
    const cover = getLyricStyleCover(mode);
    // Built-in styles show a still cover matched to their name; anything else falls back to a live frame.
    return cover
        ? <img src={cover} alt="" draggable={false} className="h-full w-full object-cover" />
        : <LyricStylePicture mode={mode} {...state} />;
};

export const drawLyricStyleChoiceGlyph = (mode: VisualizerMode) => (
    mode === RANDOM_VISUALIZER_CHOICE ? <Shuffle size={18} /> : <VisualizerModeGlyph mode={mode} size={18} />
);

/** A style in the random pool's pickers: its glyph, not a live picture, so opening one draws nothing heavy. */
export const drawRandomPoolChoice = (mode: VisualizerMode) => (
    <span className="grid h-full w-full place-items-center text-[color:var(--st-t2)]">
        <VisualizerModeGlyph mode={mode} size={22} />
    </span>
);

export const selectLyricStyleChoice = (mode: VisualizerMode, select: (mode: VisualizerMode) => void, notify = true) => {
    if (mode === RANDOM_VISUALIZER_CHOICE) {
        useVisualizerSettingsStore.getState().handleToggleRandomVisualizerModePerSong(true, { notify });
    } else {
        select(mode);
    }
};
