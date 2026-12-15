import React from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import {
    HEX_CARD_MIN_OPACITY_BOUNDS,
    HEX_CARD_MIN_SCALE_BOUNDS,
} from '../../../../utils/hexCardFalloff';
import { isGridLibraryActive, useIsGridLibraryActive } from '../../../../library/app/gridLibraryActive';
import { useGridViewSettingsStore } from '../../../../stores/useGridViewSettingsStore';
import { useHomeLayoutSettingsStore } from '../../../../stores/useHomeLayoutSettingsStore';
import { Chips, Group, PictureChoice, Row, Slider, Toggle, option, type SettingsGroupDef, type SettingsOptionDef } from '../kit';
import { GridCardsPreview, HomeCardStylePicture } from './pictures';

// src/components/modal/settings/pages/HomePage.tsx
// The 主页与歌单 page: which entries the home screen shows, and, while the grid is the one in effect,
// how its home cards are drawn and the look of the card grid a playlist or album opens into.

const HOME: SettingsGroupDef = { id: 'homeScreen', titleKey: 'options.settingsHeadingHome' };
const GRID: SettingsGroupDef = { id: 'gridViewCardSettings', titleKey: 'options.gridViewCardSettings', available: isGridLibraryActive };
const GRID_ONLY = { available: isGridLibraryActive };

const O = {
    onlineTabs: option(HOME, 'homeOnlineTabsVisibility', 'options.homeOnlineTabsVisibility'),
    tabPlaylist: option(HOME, 'showHomeTabPlaylist', 'options.showHomeTabPlaylist'),
    tabRadio: option(HOME, 'showHomeTabRadio', 'options.showHomeTabRadio'),
    tabAlbums: option(HOME, 'showHomeTabAlbums', 'options.showHomeTabAlbums'),
    // 幻湖（Folia 聚合歌单）那只页签：和上面三只排在同一行里，开关也放在一起。
    tabJoke: option(HOME, 'showHomeTabJoke', 'options.showHomeTabJoke'),
    cardStyle: option(HOME, 'grid3dCardStyle', 'options.grid3dCardStyle', GRID_ONLY),
    fullBleedCover: option(GRID, 'gridViewFullBleedCover', 'options.gridViewFullBleedCover'),
    minCardScale: option(GRID, 'gridViewMinCardScale', 'options.gridViewMinCardScale'),
    minCardOpacity: option(GRID, 'gridViewMinCardOpacity', 'options.gridViewMinCardOpacity'),
};

export const OPTIONS: SettingsOptionDef[] = Object.values(O);

const percent = (value: number) => `${Math.round(value * 100)}%`;

const HomePage: React.FC = () => {
    const { t } = useTranslation();
    const isGridActive = useIsGridLibraryActive();
    const home = useHomeLayoutSettingsStore(useShallow(state => ({
        tabPlaylist: state.showHomeTabPlaylist,
        tabRadio: state.showHomeTabRadio,
        tabAlbums: state.showHomeTabAlbums,
        tabJoke: state.showHomeTabFolia,
        cardStyle: state.grid3dCardStyle,
        setTabPlaylist: state.handleToggleHomeTabPlaylist,
        setTabRadio: state.handleToggleHomeTabRadio,
        setTabAlbums: state.handleToggleHomeTabAlbums,
        setTabJoke: state.handleToggleHomeTabFolia,
        setCardStyle: state.handleSetGrid3dCardStyle,
    })));
    const grid = useGridViewSettingsStore(useShallow(state => ({
        fullBleedCover: state.gridViewFullBleedCover,
        squareCards: state.gridViewSquareCards,
        minCardScale: state.gridViewMinCardScale,
        minCardOpacity: state.gridViewMinCardOpacity,
        setFullBleedCover: state.handleToggleGridViewFullBleedCover,
        setMinCardScale: state.handleSetGridViewMinCardScale,
        setMinCardOpacity: state.handleSetGridViewMinCardOpacity,
    })));

    return (
        <>
            <Group def={HOME}>
                {/* The pages of the online group, each a chip named and ordered as the home screen has them. */}
                <Row option={O.onlineTabs}>
                    <Chips
                        items={[
                            { id: O.tabPlaylist.id, label: t('home.playlists'), checked: home.tabPlaylist, onChange: home.setTabPlaylist },
                            { id: O.tabRadio.id, label: t('home.radioTab'), checked: home.tabRadio, onChange: home.setTabRadio },
                            { id: O.tabAlbums.id, label: t('home.albums'), checked: home.tabAlbums, onChange: home.setTabAlbums },
                            { id: O.tabJoke.id, label: t('home.foliaTab'), checked: home.tabJoke, onChange: home.setTabJoke },
                        ]}
                    />
                </Row>
                {/* Only the grid draws the home screen as cards. */}
                {isGridActive && (
                    <Row option={O.cardStyle}>
                        <PictureChoice
                            value={home.cardStyle}
                            options={[
                                { value: 'image', label: t('options.grid3dCardStyleImage'), picture: <HomeCardStylePicture style="image" /> },
                                { value: 'card', label: t('options.grid3dCardStyleCard'), picture: <HomeCardStylePicture style="card" /> },
                            ]}
                            onChange={home.setCardStyle}
                        />
                    </Row>
                )}
            </Group>

            {isGridActive && (
                <Group
                    def={GRID}
                    preview={(
                        <GridCardsPreview
                            minScale={grid.minCardScale}
                            minOpacity={grid.minCardOpacity}
                            fullBleedCover={grid.fullBleedCover}
                            squareCards={grid.squareCards}
                        />
                    )}
                >
                    <Row option={O.fullBleedCover} hint={t('options.gridViewFullBleedCoverHint')} note={t('options.gridViewFullBleedCoverDesc')}>
                        <Toggle checked={grid.fullBleedCover} onChange={grid.setFullBleedCover} />
                    </Row>
                    <Row option={O.minCardScale} hint={t('options.gridViewMinCardScaleHint')} note={t('options.gridViewMinCardScaleDesc')}>
                        <Slider
                            value={grid.minCardScale}
                            min={HEX_CARD_MIN_SCALE_BOUNDS.min}
                            max={HEX_CARD_MIN_SCALE_BOUNDS.max}
                            step={0.01}
                            onChange={grid.setMinCardScale}
                            format={percent}
                        />
                    </Row>
                    <Row option={O.minCardOpacity} hint={t('options.gridViewMinCardOpacityHint')} note={t('options.gridViewMinCardOpacityDesc')}>
                        <Slider
                            value={grid.minCardOpacity}
                            min={HEX_CARD_MIN_OPACITY_BOUNDS.min}
                            max={HEX_CARD_MIN_OPACITY_BOUNDS.max}
                            step={0.01}
                            onChange={grid.setMinCardOpacity}
                            format={percent}
                        />
                    </Row>
                </Group>
            )}

        </>
    );
};

export default HomePage;