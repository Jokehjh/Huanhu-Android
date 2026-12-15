import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Hash, ListMusic, ListPlus, SlidersHorizontal } from 'lucide-react';
import DesktopGrid3DSurface, { type DesktopGrid3DAction } from './DesktopGrid3DSurface';
import type { LocalSong, Theme } from '../../../../types';
import type { FoliaPlaylistSummary } from '../../../../types/foliaPlaylist';
import type { GridViewCollectionDescriptor } from '../../../../components/app/home/gridViewCollectionAdapters';
import { openFoliaPlaylistDialog } from '../../../../components/folia-playlists/foliaPlaylistDialogStore';
import { useDebouncedFocusSync } from '../../../../hooks/useDebouncedFocusSync';
import type { LibraryHomeActionsController, LibraryHomeListState } from '../../../core/home/homeModel.contract';
import type { LibraryDeclaredActions } from '../../../core/suite/suite.contract';
import { resolveFoliaHomeActions, type FoliaHomeActionId } from '../../../core/home/foliaHomeModel';
import { useLibraryHomeFolia } from '../../../core/home/useLibraryHomeFolia';
import { useLibraryHomeActions } from '../../../core/home/useLibraryHomeActions';
import { useLibraryHomeListRegistration } from '../../../core/home/useLibraryHomeSurfaceRegistration';
import { FOLIA_HOME_SECTIONS, isFoliaHomeSection, useFoliaHomeSectionStore, type FoliaHomeSection } from '../../../core/home/foliaHomeSection';
import { useFoliaPlaylistsStore } from '../../../../stores/useFoliaPlaylistsStore';
import { openSongNoteTag } from '../../../../components/song-notes/songNoteNavigation';
import { songNoteTagOfCard, useSongNoteTagCards } from '../../../../components/song-notes/useSongNoteTagCards';

// src/library/suites/grid/home/FoliaGrid3DView.tsx
// 网格首页的 Folia 页，两个二级页签（core/home/foliaHomeSection，与 Bravais 共用一个选择）：
// - 歌单：聚合歌单的卡片（「我喜欢的音乐」在最前），点开进集合页（和以前的本地歌单同一条路）。右上角的动作：新建歌单、
//   调整歌单顺序、导入 M3U、打开速记簿；对话框由 FoliaPlaylistDialogsHost 画。
// - 标签：速记簿「时刻」里打的标签，一个标签一张卡，点开去「时刻」展开整页的那一组；卡与卡之间的空隙更宽（用户定，和歌单区分开）。
// 分组、卡片、动作都来自 core/home 的 Folia 模型与 song-notes 的标签卡，这里只剩图标、焦点记忆、文件选择框。

const SECTION_ICONS: Record<FoliaHomeSection, React.ReactNode> = {
    playlists: <ListMusic size={13} />,
    tags: <Hash size={13} />,
};

/** 标签页签卡与卡之间的空隙（px）：歌单的两倍。 */
const TAG_CARD_GAP = 96;

const ACTION_ICONS: Record<FoliaHomeActionId, React.ReactNode> = {
    'folia-new-playlist': <ListPlus size={13} />,
    // 原来的「导入歌单」那一格换成了管理歌单（改名 / 删除自己建的那几张）。
    'folia-manage-playlists': <SlidersHorizontal size={13} />,
};

interface FoliaGrid3DViewProps {
    playlists: FoliaPlaylistSummary[];
    localSongs: LocalSong[];
    focusedIndex: number;
    setFocusedIndex: (index: number) => void;
    homeActions: LibraryHomeActionsController;
    directoryKey: string;
    declaredHomeActions?: LibraryDeclaredActions;
    onOpenGridView?: (collection: GridViewCollectionDescriptor) => void;
    theme: Theme;
    isDaylight: boolean;
    hasFloatingPlayer?: boolean;
    isInteractive?: boolean;
    /** 紧凑档（手机）那一行画什么：首页在线那几页（歌单 / 推荐 / 专辑 / 幻湖）。不传就画本页自己的段（歌单）。 */
    rowTabs?: DesktopGrid3DAction[];
}

export const FoliaGrid3DView: React.FC<FoliaGrid3DViewProps> = ({
    playlists,
    localSongs,
    focusedIndex,
    setFocusedIndex,
    homeActions,
    directoryKey,
    declaredHomeActions,
    onOpenGridView,
    theme,
    isDaylight,
    hasFloatingPlayer = false,
    isInteractive = true,
    rowTabs,
}) => {
    const { t } = useTranslation();
    const folia = useLibraryHomeFolia({ playlists, localSongs });
    // 歌单是异步读出来的：刚点进幻湖那一下 playlists 还是空的。以前这里直接把「还没有歌单」画出来，
    // 半秒后卡片一到又换掉，看着就是「先卡一下空态再出歌单」。读完之前交给骨架，不提前说空话。
    const playlistsLoaded = useFoliaPlaylistsStore(state => state.isLoaded);
    const section = useFoliaHomeSectionStore(state => state.section);
    const setSection = useFoliaHomeSectionStore(state => state.setSection);
    const onTags = section === 'tags';
    const waitingPlaylists = !onTags && !playlistsLoaded;
    const tagCards = useSongNoteTagCards(onTags);
    // 标签页签自己的焦点位置（不和歌单的混在一起）。
    const [tagIndex, setTagIndex] = useState(0);
    useLibraryHomeActions(homeActions);
    const [localIndex, setLocalIndex] = useDebouncedFocusSync(focusedIndex, setFocusedIndex);

    const runAction = (id: string) => {
        if (id === 'folia-new-playlist') openFoliaPlaylistDialog('create');
        else if (id === 'folia-manage-playlists') openFoliaPlaylistDialog('manage');
    };
    // 标签页签没有自己的动作（新建歌单是歌单那一页的事）。
    const foliaActions = resolveFoliaHomeActions().filter(() => !onTags);
    const sectionTabs: DesktopGrid3DAction[] = FOLIA_HOME_SECTIONS.map(entry => ({
        id: entry.key,
        label: t(entry.labelKey),
        icon: SECTION_ICONS[entry.key],
        active: entry.key === section,
        onClick: () => setSection(entry.key),
    }));
    const tabs = rowTabs ?? sectionTabs;
    const items = onTags ? tagCards : folia.cards;
    const actions: DesktopGrid3DAction[] = foliaActions.map(action => ({
        id: action.id,
        label: t(action.labelKey),
        icon: ACTION_ICONS[action.id],
        disabled: action.disabled,
        onClick: () => runAction(action.id),
        title: t(action.titleKey ?? action.labelKey),
    }));

    useLibraryHomeListRegistration({
        enabled: true,
        getState: (): LibraryHomeListState => ({
            tab: 'folia',
            directoryKey: onTags ? `${directoryKey}:tags` : directoryKey,
            hiddenScope: 'local',
            sections: FOLIA_HOME_SECTIONS.map(entry => ({ id: entry.key, label: t(entry.labelKey), active: entry.key === section })),
            items,
            isLoading: waitingPlaylists,
            actions: foliaActions.map(action => ({ id: action.id, label: t(action.labelKey), disabled: action.disabled })),
            batchSelectionType: null,
        }),
        setSection: id => {
            if (!isFoliaHomeSection(id)) return false;
            setSection(id);
            return true;
        },
        runAction: id => {
            const action = foliaActions.find(candidate => candidate.id === id);
            if (!action || action.disabled) return false;
            runAction(id);
            return true;
        },
    });

    return (
        <DesktopGrid3DSurface
                focusMemoryScope={JSON.stringify(onTags ? ['folia', 'tags'] : ['folia'])}
                title={t(onTags ? 'home.foliaSectionTags' : 'home.foliaTitle')}
                mapButtonLabel={t('home.allAlbums')}
                items={items}
                focusedIndex={onTags ? tagIndex : localIndex}
                onFocusedIndexChange={onTags ? setTagIndex : setLocalIndex}
                onSelect={(_, index) => {
                    const tagKey = onTags ? songNoteTagOfCard(tagCards[index] ?? {}) : null;
                    if (tagKey) {
                        openSongNoteTag(tagKey);
                        return;
                    }
                    const group = folia.groups.at(index);
                    if (group) homeActions.openLocalGroup(group, collection => onOpenGridView?.(collection));
                }}
                tabs={tabs}
                // 左上角那个「全部」（全部歌单的地图）主人不要了：这一页只留页签。
                hideMapEntry
                tabsLabel={t('home.foliaTab')}
                actions={actions}
                cardGap={onTags ? TAG_CARD_GAP : undefined}
                isLoading={waitingPlaylists}
                emptyMessage={waitingPlaylists ? undefined : t(onTags ? 'home.foliaTagsEmpty' : 'home.foliaEmpty')}
                theme={theme}
                isDaylight={isDaylight}
                isInteractive={isInteractive}
                hasFloatingPlayer={hasFloatingPlayer}
                playlistVisibilityScope="local"
                directoryKey={onTags ? `${directoryKey}:tags` : directoryKey}
                declaredHomeActions={declaredHomeActions}
        />
    );
};

export default FoliaGrid3DView;
