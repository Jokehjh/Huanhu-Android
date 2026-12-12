import { create } from 'zustand';

// src/library/core/home/foliaHomeSection.ts
// 首页 Folia 组的二级页签：只有歌单（聚合歌单）了——「标签」页签指向的速记簿「时刻」已按主人要求删除。
// 网格与 Bravais 共用这一个选择（换样式不丢）；只在这次运行里记着，重开回到歌单。

export type FoliaHomeSection = 'playlists' | 'tags';

export const FOLIA_HOME_SECTIONS: readonly { key: FoliaHomeSection; labelKey: string }[] = [
    { key: 'playlists', labelKey: 'home.foliaSectionPlaylists' },
];

export const isFoliaHomeSection = (value: string): value is FoliaHomeSection => value === 'playlists';

type FoliaHomeSectionState = {
    section: FoliaHomeSection;
    setSection: (section: FoliaHomeSection) => void;
};

export const useFoliaHomeSectionStore = create<FoliaHomeSectionState>(set => ({
    section: 'playlists',
    setSection: section => set({ section }),
}));
