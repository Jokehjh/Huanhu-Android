import { Boxes, Cable, Contrast, Gauge, Info, Keyboard, LayoutGrid, Link2, Monitor, MonitorPlay, PictureInPicture2, PlayCircle, SlidersHorizontal, Terminal, TextAlignStart, type LucideIcon, PanelBottom } from 'lucide-react';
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
    | 'jokeBar'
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
            // 外观、播放条、主页与歌单合成一页：都只是「界面长什么样」（屿灵的排版：左侧少而清楚，右侧一路卡片）。
            { id: 'appearance', icon: Contrast, labelKey: 'options.settingsPageLookAndHome' },
            // 播放页与动画性能合成一页：看播放页的时候才谈得上帧率和动效。
            { id: 'player', icon: MonitorPlay, labelKey: 'options.settingsPagePlayer' },
        ],
    },
    {
        id: 'music',
        labelKey: 'options.settingsGroupMusic',
        sections: [
            // 播放控制与歌词合成一页：声音怎么放、词怎么显示。
            { id: 'playback', icon: PlayCircle, labelKey: 'options.settingsPageSoundAndLyrics' },
            // Folium 2.0 (plan §5.3): every online source's state. The states live in the desktop main process.
            { id: 'sources', icon: Cable, labelKey: 'options.settingsPageSources', electronOnly: true },
        ],
    },
    {
        id: 'app',
        labelKey: 'options.settingsGroupApp',
        sections: [
            { id: 'general', icon: SlidersHorizontal, labelKey: 'options.settingsPageGeneral' },
            // 快捷操作页只剩桌面端的全局快捷键，安卓壳里整页为空，所以这一项不出现。
            { id: 'interaction', icon: Keyboard, labelKey: 'options.settingsPageInteraction', androidHidden: true },
            { id: 'integration', icon: Link2, labelKey: 'options.settingsPageIntegration' },
            // 所有 AI 功能共用的接口与密钥：主题生成以及之后用到 AI 的地方都读这一份。
            // 网页版没有用户侧的密钥（部署自己配），所以只在桌面端出现。
            { id: 'desktop', icon: Monitor, labelKey: 'options.settingsPageDesktop', electronOnly: true },
            // The Remote Control window is a desktop-app window; its settings key opens this page.
            { id: 'remote', icon: PictureInPicture2, labelKey: 'options.settingsPageRemote', electronOnly: true },
        ],
    },
    {
        id: 'advanced',
        labelKey: 'options.settingsGroupAdvanced',
        sections: [
            // The loader only exists in the desktop main process; on web there is nothing to switch on.
            { id: 'mods', icon: Boxes, labelKey: 'options.settingsPageMods', electronOnly: true },
            // 安卓壳里只剩桌面的内存监视一行，所以这一项只在桌面端出现。
            { id: 'developer', icon: Terminal, labelKey: 'options.settingsPageDeveloper', androidHidden: true },
            { id: 'about', icon: Info, labelKey: 'options.settingsPageAbout' },
        ],
    },
];

/** 有些页并进了另一页的侧栏项：旧 id（收藏过的分类、深链、命令）都落到并进去的那一项。 */
export const SETTINGS_SECTION_ALIASES: Partial<Record<string, SettingsSectionId>> = {
    jokeBar: 'appearance',
    home: 'appearance',
    graphics: 'player',
    lyrics: 'playback',
};

/** The side-list item a section belongs to: itself, or the item its page was merged into. */
export const navSectionOf = (section: SettingsSectionId): SettingsSectionId => SETTINGS_SECTION_ALIASES[section] ?? section;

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
