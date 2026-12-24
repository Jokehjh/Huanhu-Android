import { Boxes, Cable, Contrast, Gauge, Info, Keyboard, LayoutGrid, Link2, Monitor, MonitorPlay, PictureInPicture2, PlayCircle, SlidersHorizontal, Terminal, TextAlignStart, type LucideIcon } from 'lucide-react';
// src/components/modal/settings/navigation/settingsNavModel.ts
// Single source of truth for the settings categories: their order in the side list, their grouping,
// icons and names. A category is cut by what the listener is looking at or doing, so each page holds
// one subject; which page an option is on is settingsAnchorModel's and the page files' to say.

export type SettingsSectionId =
    | 'appearance'
    | 'player'
    | 'home'
    | 'graphics'
    | 'playback'
    | 'lyrics'
    | 'sources'
    | 'general'
    | 'interaction'
    | 'integration'
    | 'desktop'
    | 'remote'
    | 'mods'
    | 'developer'
    | 'about';

export interface SettingsNavItem {
    id: SettingsSectionId;
    icon: LucideIcon;
    label: string;
}

export interface SettingsNavGroup {
    id: string;
    label: string;
    items: SettingsNavItem[];
}

type Translate = (key: string) => string;

interface SectionSpec {
    id: SettingsSectionId;
    icon: LucideIcon;
    labelKey: string;
    /** Sections that only exist on the desktop build. */
    electronOnly?: boolean;
    /** Sections left out of the Android shell's settings. */
    androidHidden?: boolean;
}

interface GroupSpec {
    id: string;
    labelKey: string;
    sections: SectionSpec[];
}

export const SETTINGS_NAV_GROUP_SPECS: GroupSpec[] = [
    {
        id: 'interface',
        labelKey: 'options.settingsGroupInterface',
        sections: [
            // 界面：外观主题、主页卡片、播放条与光丝，都只是「界面长什么样、怎么摆」。
            { id: 'appearance', icon: Contrast, labelKey: 'options.settingsGroupInterface' },
            { id: 'home', icon: LayoutGrid, labelKey: 'options.settingsPageHome' },
            { id: 'player', icon: MonitorPlay, labelKey: 'options.settingsPagePlayer' },
        ],
    },
    {
        id: 'playback',
        labelKey: 'options.settingsGroupPlayback',
        sections: [
            // 播放：声音怎么放、通用偏好、外部连接。
            { id: 'playback', icon: PlayCircle, labelKey: 'options.settingsGroupPlayback' },
            { id: 'general', icon: Gauge, labelKey: 'options.settingsPageGeneral' },
            { id: 'integration', icon: Link2, labelKey: 'options.settingsPageIntegration' },
        ],
    },
    {
        id: 'lyrics',
        labelKey: 'options.settingsPageLyrics',
        sections: [
            { id: 'lyrics', icon: TextAlignStart, labelKey: 'options.settingsPageLyrics' },
        ],
    },
    {
        id: 'advanced',
        labelKey: 'options.settingsGroupAdvanced',
        sections: [
            // 音源、桌面外壳、妙控窗、快捷操作：桌面端专属；开发者调试项安卓也放开入口。
            { id: 'sources', icon: Cable, labelKey: 'options.settingsPageSources', electronOnly: true },
            { id: 'desktop', icon: Monitor, labelKey: 'options.settingsPageDesktop', electronOnly: true },
            { id: 'remote', icon: PictureInPicture2, labelKey: 'options.settingsPageRemote', electronOnly: true },
            { id: 'interaction', icon: Keyboard, labelKey: 'options.settingsPageInteraction', androidHidden: true },
            { id: 'developer', icon: Terminal, labelKey: 'options.settingsPageDeveloper' },
            { id: 'graphics', icon: SlidersHorizontal, labelKey: 'options.settingsPageGraphics' },
        ],
    },
    {
        id: 'mods',
        labelKey: 'options.settingsPageMods',
        sections: [
            { id: 'mods', icon: Boxes, labelKey: 'options.settingsPageMods' },
        ],
    },
    {
        id: 'about',
        labelKey: 'options.settingsPageAbout',
        sections: [
            { id: 'about', icon: Info, labelKey: 'options.settingsPageAbout' },
        ],
    },
];

/** 有些页并进了另一页的侧栏项：旧 id（收藏过的分类、深链、命令）都落到并进去的那一项。 */
export const SETTINGS_SECTION_ALIASES: Partial<Record<string, SettingsSectionId>> = {
    jokeBar: 'appearance',
    home: 'appearance',
    player: 'appearance',
    graphics: 'sources',
    general: 'playback',
    integration: 'playback',
    lyrics: 'lyrics',
    desktop: 'sources',
    remote: 'sources',
    interaction: 'sources',
    developer: 'sources',
};

/** The side-list item a section belongs to: itself, or the item its page was merged into. */
export const navSectionOf = (section: SettingsSectionId): SettingsSectionId => SETTINGS_SECTION_ALIASES[section] ?? section;

/** section -> 所属分组 id（含被合并进代表页的成员）。归一代表（如 sources）与组内成员同组。 */
const SECTION_GROUP_MAP: Partial<Record<SettingsSectionId, string>> = {};
for (const group of SETTINGS_NAV_GROUP_SPECS) {
    for (const section of group.sections) {
        SECTION_GROUP_MAP[section.id] = group.id;
    }
}

/** 该 section 落在哪一个分组；用于顶部标签 / 侧栏的选中态，不依赖组内可见成员的 id 是否被本构建列出。 */
export const navGroupOf = (section: SettingsSectionId | null): string | null => {
    if (section === null) return null;
    const normalized = navSectionOf(section);
    return SECTION_GROUP_MAP[normalized] ?? SECTION_GROUP_MAP[section] ?? null;
};

import { IS_ANDROID_WEBVIEW } from '../../../../utils/platform';

/** Resolves the grouping into translated nav items, dropping desktop-only sections (and groups left empty) on web. */
export const buildSettingsNavGroups = (t: Translate, options: { isElectron: boolean }): SettingsNavGroup[] => (
    SETTINGS_NAV_GROUP_SPECS
        .map(group => ({
            id: group.id,
            label: t(group.labelKey),
            items: group.sections
                // mods 在安卓壳里也有（同一个 bundle，能力探测决定），所以只在网页版靠 electronOnly 藏起来。
                .filter(section => (!section.androidHidden || !IS_ANDROID_WEBVIEW)
                    && (!section.electronOnly || options.isElectron || (section.id === 'mods' && IS_ANDROID_WEBVIEW)))
                .map(section => ({
                    id: section.id,
                    icon: section.icon,
                    label: t(section.labelKey),
                })),
        }))
        .filter(group => group.items.length > 0)
);

export const flattenSettingsNavItems = (groups: SettingsNavGroup[]): SettingsNavItem[] => (
    groups.flatMap(group => group.items)
);

export const findSettingsNavItem = (groups: SettingsNavGroup[], id: SettingsSectionId): SettingsNavItem | undefined => (
    flattenSettingsNavItems(groups).find(item => item.id === id)
);
