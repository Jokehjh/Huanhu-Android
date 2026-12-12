// src/stores/usePlaybackEntryViewStore.ts
// Which surface a "play this song" action lands on.
//
// Kept out of useAppViewStore on purpose: that store is where the app *is*, this one is a stored
// preference about where playback should take it.
//
// 2026-12-12：启动引导里不再问「资料库用哪种界面」和「点击播放后进入哪个视图」两页。两项都只在
// 设置里改：资料库界面在「设置 → 界面设置 → 资料库界面」，播放落点在「设置 → 播放页 → 播放后进入的视图」。
// 这里只留下偏好本身；桌面版首次启动的「用哪些平台听歌」那一页（sources）仍然保留。

import { create } from 'zustand';
import { getStoredString } from './storagePrimitives';

/**
 * Where pressing play lands. `player` is the visualizer page, `lattice` the queue collage, and
 * `stay` leaves the listener where they pressed it (the library card or wall just shows that the
 * song is playing). `stay` was added later (fb3, 2026-10-07): stored values from before still read
 * back as what they were, and anything unknown falls back to `player`.
 */
export type PlaybackEntryView = 'player' | 'lattice' | 'stay';

export const PLAYBACK_ENTRY_VIEWS: readonly PlaybackEntryView[] = ['player', 'lattice', 'stay'];

export const isPlaybackEntryView = (value: unknown): value is PlaybackEntryView => (
    typeof value === 'string' && (PLAYBACK_ENTRY_VIEWS as readonly string[]).includes(value)
);

/**
 * The surface an explicit "open the playback view" lands on (the player capsule, the startup view,
 * bravais' enter button on the playing card). `stay` has no surface of its own, so it opens the
 * player — the listener asked to go somewhere, and the visualizer is the default somewhere.
 */
export const resolvePlaybackSurface = (view: PlaybackEntryView): 'player' | 'lattice' => (
    view === 'lattice' ? 'lattice' : 'player'
);

const ENTRY_VIEW_KEY = 'playback_entry_view';

/**
 * The pages the startup prompt can still show. `sources` (Folium 2.0 plan §5.3) is asked of a fresh desktop
 * profile once; whether it is owed and its answer live in the main process, not here
 * (components/modal/playback-entry-view/sourcesOnboarding.ts).
 */
export type StartupPromptPage = 'sources';

/** What the assembly layer knows about the pages this store does not keep the answers of. */
export type StartupPromptOptions = { withSources?: boolean };

const readEntryView = (): PlaybackEntryView => {
    const stored = getStoredString(ENTRY_VIEW_KEY, 'player');
    return isPlaybackEntryView(stored) ? stored : 'player';
};

export type PlaybackEntryViewState = {
    playbackEntryView: PlaybackEntryView;
    isPlaybackEntryViewPromptOpen: boolean;
    /** The pages of the prompt that is open (empty while closed); fixed for one opening. */
    promptPages: readonly StartupPromptPage[];

    setPlaybackEntryView: (view: PlaybackEntryView) => void;
    /**
     * Opens the prompt with the pages still owed: only the sources page of a fresh desktop profile is left.
     * Returns whether it opened (nothing left to ask → false).
     */
    requestPlaybackEntryViewPrompt: (options?: StartupPromptOptions) => boolean;
    /** Closes the prompt. */
    closePlaybackEntryViewPrompt: () => void;
};

export const usePlaybackEntryViewStore = create<PlaybackEntryViewState>((set, get) => ({
    playbackEntryView: readEntryView(),
    isPlaybackEntryViewPromptOpen: false,
    promptPages: [],

    setPlaybackEntryView: (view) => {
        if (typeof window !== 'undefined') {
            localStorage.setItem(ENTRY_VIEW_KEY, view);
        }
        set({ playbackEntryView: view });
    },
    requestPlaybackEntryViewPrompt: ({ withSources = false } = {}) => {
        if (get().isPlaybackEntryViewPromptOpen || !withSources) {
            return false;
        }
        set({ isPlaybackEntryViewPromptOpen: true, promptPages: ['sources'] });
        return true;
    },
    closePlaybackEntryViewPrompt: () => {
        set({ isPlaybackEntryViewPromptOpen: false });
    },
}));

/** Module-level handle for the assembly layer; it is an action, so it needs no subscription. */
export const requestPlaybackEntryViewPrompt = (options?: StartupPromptOptions) => (
    usePlaybackEntryViewStore.getState().requestPlaybackEntryViewPrompt(options)
);