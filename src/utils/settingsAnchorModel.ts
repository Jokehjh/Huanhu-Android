import type { SettingsSubviewId } from '../stores/useSettingsModalStore';

// src/utils/settingsAnchorModel.ts
// The places inside the settings that other code names: commands, Ponder scenes and links open the
// dialog on one of these. Each entry says which category's page the place is on, which a caller has
// to know before that page exists. The id itself is carried by a group or a row of the page:
// settingsAnchorCoverage.test.ts holds this table against the options the pages declare. The
// settings search finds a place by that group or row, under the page's name for it, and leaves it
// out where the page does not draw it (kit/options.ts); the table says nothing about either.

export const SETTINGS_ANCHOR_DEFINITIONS = {
    // pages/AppearancePage
    lyricsRenderer: { section: 'appearance' },
    themePresets: { section: 'appearance' },

    // pages/PlayerPage
    playbackEntryView: { section: 'player' },
    latticeSettings: { section: 'player' },
    bottomUiSettings: { section: 'player' },
    stageTrackPill: { section: 'player' },
    videoLayerSettings: { section: 'player' },
    labPlayerUi: { section: 'player' },

    // pages/HomePage, on the same screen as pages/AppearancePage now; the library UI is drawn only
    // where there is more than one to choose from, and the Bravais group only while bravais is the one in effect.
    librarySuite: { section: 'appearance' },
    bravaisSettings: { section: 'appearance' },
    homeTabsVisibility: { section: 'appearance' },
    grid3dCardStyle: { section: 'appearance' },
    rememberHomeCardPosition: { section: 'appearance' },
    gridViewCardSettings: { section: 'appearance' },

    // pages/LyricsPage, on the same screen as pages/PlaybackPage now
    localLyricFormatOrder: { section: 'playback' },

    // pages/PlaybackPage, pages/LyricsPage, and the listening report on pages/IntegrationPage
    queueSettings: { section: 'playback' },
    transitionSettings: { section: 'playback' },
    replayGainSettings: { section: 'playback' },
    audioOutputSettings: { section: 'playback' },
    lyrics: { section: 'playback' },
    scrobbleSettings: { section: 'integration' },

    // pages/hifi/ on pages/PlaybackPage (desktop app only); the mpv output group only while mpv is the engine.
    hifiEngine: { section: 'playback' },
    hifiOutput: { section: 'playback' },

    // pages/GeneralPage, and the pinned commands on pages/InteractionPage
    languageSettings: { section: 'general' },
    pinnedCommands: { section: 'interaction' },

    // pages/GeneralPage (start-up and window)
    labWindowAndTools: { section: 'general' },

    // pages/InteractionPage
    gridActionButton: { section: 'interaction' },
    gridPaletteHotkey: { section: 'interaction' },
    customShortcut: { section: 'interaction' },
    globalShortcuts: { section: 'interaction' },

    // pages/IntegrationPage — the desktop app and the web build draw stage mode with different
    // rows; it is one destination.
    discordRichPresence: { section: 'integration' },
    obsBrowserSource: { section: 'integration' },
    lyricApi: { section: 'integration' },
    stageMode: { section: 'integration' },

    // pages/GeneralPage (the watch on the imported folders), and the sync server on pages/IntegrationPage
    localLibraryWatch: { section: 'general' },
    r2Sync: { section: 'integration' },

    // pages/DesktopPage, and the update check on pages/GeneralPage
    desktopTrayBehavior: { section: 'desktop' },
    uiZoom: { section: 'desktop' },
    wallpaperMode: { section: 'desktop' },
    updateCheck: { section: 'general' },

    // pages/RemotePage (desktop app only)
    remoteControl: { section: 'remote' },
    remoteLyrics: { section: 'remote' },
    alphaVideoExport: { section: 'remote' },

    // pages/GraphicsPage, on the same screen as pages/PlayerPage now; the render GPU row only in the
    // Windows desktop app.
    graphicsPerformance: { section: 'player' },
    graphicsMotion: { section: 'player' },
    gpuPreference: { section: 'player' },
    lyricRenderScale: { section: 'player' },

    // pages/SourcesPage (desktop app only)
    sourceList: { section: 'sources' },
    sourceInstall: { section: 'sources' },
    sourceOther: { section: 'sources' },

    // pages/ModsPage
    modSystem: { section: 'mods' },
    modList: { section: 'mods' },
} as const satisfies Record<string, { section: SettingsSubviewId }>;

export type SettingsAnchorId = keyof typeof SETTINGS_ANCHOR_DEFINITIONS;

export const SETTINGS_ANCHOR_SECTION = Object.fromEntries(
    Object.entries(SETTINGS_ANCHOR_DEFINITIONS).map(([id, definition]) => [id, definition.section]),
) as Record<SettingsAnchorId, SettingsSubviewId>;

export const settingsAnchorSubview = (anchorId: SettingsAnchorId): SettingsSubviewId => (
    SETTINGS_ANCHOR_SECTION[anchorId]
);
