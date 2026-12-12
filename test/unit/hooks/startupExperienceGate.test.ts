import { describe, expect, it } from 'vitest';
import { resolveStartupExperienceStep } from '../../../src/hooks/useStartupExperienceGate';

// test/unit/hooks/startupExperienceGate.test.ts
// 2026-12-12：启动序列只剩三件事——本版更新说明、桌面版新配置的音源页、失效文件夹重选。
// 「资料库界面」「播放后进入的视图」两页已从开屏流程删掉，只在设置里改，所以这里不再有它们的位置。

const readyState = {
    isCurrentRelease: true,
    hasFinishedThisRelease: false,
    hasSeenReleaseNotes: false,
    isReleaseNotesOpen: false,
    needsSourcesPrompt: false,
    isPlaybackEntryViewPromptOpen: false,
    needsLocalFolderAccessPrompt: false,
    isLocalFolderAccessPromptOpen: false,
};

describe('startup experience gate', () => {
    it('starts with the release notes of the current release', () => {
        expect(resolveStartupExperienceStep(readyState)).toBe('release-notes');
    });

    it('goes on to the sources page after the notes', () => {
        expect(resolveStartupExperienceStep({
            ...readyState,
            hasSeenReleaseNotes: true,
            needsSourcesPrompt: true,
        })).toBe('sources');
    });

    it('opens the sources page outside the release gate too', () => {
        expect(resolveStartupExperienceStep({ ...readyState, isCurrentRelease: false, needsSourcesPrompt: true })).toBe('sources');
        expect(resolveStartupExperienceStep({
            ...readyState,
            isCurrentRelease: false,
            hasFinishedThisRelease: true,
            needsSourcesPrompt: true,
        })).toBe('sources');
    });

    it('waits for each blocking surface to close before advancing', () => {
        expect(resolveStartupExperienceStep({ ...readyState, isReleaseNotesOpen: true })).toBeNull();
        expect(resolveStartupExperienceStep({
            ...readyState,
            hasSeenReleaseNotes: true,
            needsSourcesPrompt: true,
            isPlaybackEntryViewPromptOpen: true,
        })).toBeNull();
        expect(resolveStartupExperienceStep({
            ...readyState,
            isCurrentRelease: false,
            needsLocalFolderAccessPrompt: true,
            isLocalFolderAccessPromptOpen: true,
        })).toBeNull();
    });

    it('does nothing once the sequence has finished for this release', () => {
        expect(resolveStartupExperienceStep({
            ...readyState,
            hasFinishedThisRelease: true,
        })).toBeNull();
        expect(resolveStartupExperienceStep({
            ...readyState,
            hasSeenReleaseNotes: true,
        })).toBeNull();
    });

    it('stays quiet on builds without release notes', () => {
        expect(resolveStartupExperienceStep({ ...readyState, isCurrentRelease: false })).toBeNull();
    });

    it('ends with the local folder access page, after everything else', () => {
        const owed = { ...readyState, needsLocalFolderAccessPrompt: true };
        expect(resolveStartupExperienceStep(owed)).toBe('release-notes');
        expect(resolveStartupExperienceStep({ ...owed, hasSeenReleaseNotes: true, needsSourcesPrompt: true })).toBe('sources');
        expect(resolveStartupExperienceStep({ ...owed, hasSeenReleaseNotes: true })).toBe('local-folder-access');
        expect(resolveStartupExperienceStep({ ...owed, isCurrentRelease: false })).toBe('local-folder-access');
    });
});