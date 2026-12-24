import React from 'react';
import type { SettingsOptionDef } from '../kit';
import type { SettingsSectionId } from '../navigation/settingsNavModel';
import * as about from './AboutPage';
import * as appearance from './AppearancePage';
import * as desktop from './DesktopPage';
import * as developer from './DeveloperPage';
import * as general from './GeneralPage';
import * as graphics from './GraphicsPage';
import * as home from './HomePage';
import * as integration from './IntegrationPage';
import * as interaction from './InteractionPage';
import * as lyrics from './LyricsPage';
import * as mods from './ModsPage';
import * as playback from './PlaybackPage';
import * as player from './PlayerPage';
import * as remote from './RemotePage';
import * as sources from './SourcesPage';

// src/components/modal/settings/pages/index.ts
// The pages of the settings categories. A category in settingsNavModel without an entry here does
// not compile. Several pages are merged into one side-list item, and drawn one under another on one
// screen, the way 屿灵's settings does it: a few short items on the left, cards down the right.

type PageModule = { default: React.FC; OPTIONS: readonly SettingsOptionDef[] };

/** Each page file. Its component and its options are read from the one file, so the two cannot be paired wrongly. */
const PAGE_MODULES: Record<SettingsSectionId, PageModule> = {
    appearance,
    player,
    home,
    playback,
    lyrics,
    sources,
    general,
    interaction,
    integration,
    desktop,
    remote,
    graphics,
    mods,
    developer,
    about,
};

/** The pages one side-list item shows, in order. An item not named here is its own page. */
const MERGED_PAGES: Partial<Record<SettingsSectionId, SettingsSectionId[]>> = {
    appearance: ['appearance', 'home', 'player'],
    playback: ['playback', 'general', 'integration'],
    sources: ['sources', 'desktop', 'remote', 'interaction', 'developer', 'graphics'],
};

const pagesOf = (section: SettingsSectionId): SettingsSectionId[] => MERGED_PAGES[section] ?? [section];

/** The one component a category draws: its pages, one under another. */
const composePage = (sections: SettingsSectionId[]): React.FC => {
    const Page: React.FC = () => (
        <>
            {sections.map((section) => {
                const PagePart = PAGE_MODULES[section].default;
                return <PagePart key={section} />;
            })}
        </>
    );
    return Page;
};

/** What the dialog draws for a category. */
export const SETTINGS_PAGES: Record<SettingsSectionId, React.FC> = Object.fromEntries(
    Object.keys(PAGE_MODULES).map(section => [section, composePage(pagesOf(section as SettingsSectionId))]),
) as Record<SettingsSectionId, React.FC>;

/** The options each category declares, which is what the settings search can find on it. */
export const SETTINGS_PAGE_OPTIONS: Record<SettingsSectionId, readonly SettingsOptionDef[]> = Object.fromEntries(
    Object.keys(PAGE_MODULES).map(section => [
        section,
        pagesOf(section as SettingsSectionId).flatMap(id => PAGE_MODULES[id].OPTIONS),
    ]),
) as Record<SettingsSectionId, readonly SettingsOptionDef[]>;