import { useCallback, useEffect, useState } from 'react';
import { USER_GUIDE_AUTO_OPEN_VERSION } from '../components/modal/userGuideContent';
import { skipsStartupExperience } from '../dev/devLaunchFlags';
import { requestPlaybackEntryViewPrompt, usePlaybackEntryViewStore } from '../stores/usePlaybackEntryViewStore';
import { loadSourcesOnboarding, useSourcesOnboardingStore } from '../components/modal/playback-entry-view/sourcesOnboarding';
import { useSettingsModalStore } from '../stores/useSettingsModalStore';
import { loadLocalFolderAccessCheck, openLocalFolderAccessPrompt, useLocalFolderAccessStore } from '../components/local-folder-access/localFolderAccessCheck';

// src/hooks/useStartupExperienceGate.ts
//
// 启动只保留三件事：本版更新说明、桌面版新配置的「用哪些平台听歌」、以及失效文件夹的重新选择。
// 2026-12-12：启动时不再问「资料库用哪种界面」「点击播放后进入哪个视图」。这两项只放在设置里改
// （界面设置 → 资料库界面；播放页 → 播放后进入的视图），所以启动序列里不再有它们的位置。

const LAST_SEEN_RELEASE_NOTES_VERSION_STORAGE_KEY = 'folia_last_seen_guide_version';

export type StartupExperienceStep = 'release-notes' | 'sources' | 'local-folder-access' | null;

type StartupExperienceState = {
    isCurrentRelease: boolean;
    /** The startup sequence already ran for this release (the last step's mark is this version's). */
    hasFinishedThisRelease: boolean;
    hasSeenReleaseNotes: boolean;
    isReleaseNotesOpen: boolean;
    /**
     * The sources page is still owed (Folium 2.0 plan §5.3): the main process gave this fresh profile 'pending' and
     * it has not been answered. Not gated by the release.
     */
    needsSourcesPrompt: boolean;
    isPlaybackEntryViewPromptOpen: boolean;
    /**
     * Imported folders can no longer be reached and the one-time page asking for them again is still owed
     * (localFolderAccessCheck.ts). Not gated by the release: it is the last step whenever it is owed.
     */
    needsLocalFolderAccessPrompt: boolean;
    isLocalFolderAccessPromptOpen: boolean;
};

/** Chooses the next blocking surface while ensuring that two startup dialogs never overlap. */
export const resolveStartupExperienceStep = ({
    isCurrentRelease,
    hasFinishedThisRelease,
    hasSeenReleaseNotes,
    isReleaseNotesOpen,
    needsSourcesPrompt,
    isPlaybackEntryViewPromptOpen,
    needsLocalFolderAccessPrompt,
    isLocalFolderAccessPromptOpen,
}: StartupExperienceState): StartupExperienceStep => {
    if (isReleaseNotesOpen || isPlaybackEntryViewPromptOpen || isLocalFolderAccessPromptOpen) {
        return null;
    }
    // The release sequence (notes) only runs on the release that auto-opens it, and not again once finished.
    const releaseDue = isCurrentRelease && !hasFinishedThisRelease;
    if (releaseDue && !hasSeenReleaseNotes) {
        return 'release-notes';
    }
    // The sources page is owed once to a fresh desktop profile, outside the release gate.
    if (needsSourcesPrompt) {
        return 'sources';
    }
    return needsLocalFolderAccessPrompt ? 'local-folder-access' : null;
};

const readLastSeenReleaseNotesVersion = (): string | null => (
    typeof window === 'undefined'
        ? null
        : localStorage.getItem(LAST_SEEN_RELEASE_NOTES_VERSION_STORAGE_KEY)
);

/**
 * Runs the first-launch sequence: release notes, the sources page of a fresh profile, and last the one-time page
 * asking again for imported folders that can no longer be reached.
 */
export const useStartupExperienceGate = () => {
    const lastSeenGuideVersion = useSettingsModalStore(state => state.lastSeenGuideVersion);
    const isPlaybackEntryViewPromptOpen = usePlaybackEntryViewStore(state => state.isPlaybackEntryViewPromptOpen);
    const sourcesOnboardingStatus = useSourcesOnboardingStore(state => state.status);
    const needsSourcesPrompt = sourcesOnboardingStatus === 'owed';
    const needsLocalFolderAccessPrompt = useLocalFolderAccessStore(state => state.status === 'owed');
    const isLocalFolderAccessPromptOpen = useLocalFolderAccessStore(state => state.isOpen);
    const [lastSeenReleaseNotesVersion, setLastSeenReleaseNotesVersion] = useState(readLastSeenReleaseNotesVersion);
    const [isReleaseNotesOpen, setIsReleaseNotesOpen] = useState(false);
    const appVersion = typeof __APP_VERSION__ === 'undefined' ? null : __APP_VERSION__;

    // Dev shortcut (devLaunchFlags.ts): nothing opens and nothing is marked seen, so turning it off brings the sequence back.
    const nextStep = skipsStartupExperience ? null : resolveStartupExperienceStep({
        isCurrentRelease: Boolean(appVersion && USER_GUIDE_AUTO_OPEN_VERSION === appVersion),
        hasFinishedThisRelease: Boolean(appVersion && lastSeenGuideVersion === appVersion),
        hasSeenReleaseNotes: Boolean(appVersion && lastSeenReleaseNotesVersion === appVersion),
        isReleaseNotesOpen,
        needsSourcesPrompt,
        isPlaybackEntryViewPromptOpen,
        needsLocalFolderAccessPrompt,
        isLocalFolderAccessPromptOpen,
    });

    // Whether a fresh profile owes the sources page, asked of the main process once (the web build: never). Not
    // asked under the dev shortcut: nothing opens and nothing is recorded, so a fresh profile runs no source until
    // one is switched in "Settings → Sources" (which counts as the answer).
    useEffect(() => {
        if (!skipsStartupExperience) {
            void loadSourcesOnboarding();
            void loadLocalFolderAccessCheck();
        }
    }, []);

    useEffect(() => {
        if (nextStep === 'release-notes') {
            setIsReleaseNotesOpen(true);
        } else if (nextStep === 'sources') {
            // Waits for the main process's word on the sources page before opening.
            if (sourcesOnboardingStatus === 'unknown') return;
            requestPlaybackEntryViewPrompt({ withSources: sourcesOnboardingStatus === 'owed' });
        } else if (nextStep === 'local-folder-access') {
            openLocalFolderAccessPrompt();
        }
    }, [nextStep, sourcesOnboardingStatus]);

    const closeReleaseNotes = useCallback(() => {
        if (appVersion) {
            localStorage.setItem(LAST_SEEN_RELEASE_NOTES_VERSION_STORAGE_KEY, appVersion);
            setLastSeenReleaseNotesVersion(appVersion);
        }
        setIsReleaseNotesOpen(false);
    }, [appVersion]);

    return { isReleaseNotesOpen, closeReleaseNotes };
};