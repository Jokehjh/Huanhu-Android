import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { usePlaybackStore } from '../../../stores/usePlaybackStore';
import { usePlayingSongLocatorStore } from '../../../stores/usePlayingSongLocatorStore';
import { getPlaybackSongKey } from '../../../utils/appPlaybackGuards';
import { useRegisterWallLocate } from '../playing-song-locator/useRegisterWallLocate';
import type { LatticeTile } from './latticeModel';
import { locatePlayingSongOnWall, useWallPageKey } from './wallLocate';

// src/components/app/lattice/LatticeFocusButton.tsx
// 电台墙的定位应答登记：把「回到正在播放那张」登记给底部播放卡/胶囊的定位钮。
// 原右下角那颗独立悬浮的墙工具钮已并入播放面板（海报叠色、灯光开关进滑杆面板，主题生成、队列走播放面板/队列 tab），
// 这里不再渲染按钮，只保留定位登记，供卡片上的准星定位钮使用。

export default function LatticeFocusButton({ tiles, isRadio = true }: {
    tiles: LatticeTile[];
    isRadio?: boolean;
}) {
    const { t } = useTranslation();
    // The song the locator asks about; a collection's page reads the same, and this wall's question.
    const playingSongKey = usePlaybackStore(state => (state.currentSong ? getPlaybackSongKey(state.currentSong) : null));
    const pageKey = useWallPageKey();
    const isLocateAsked = usePlayingSongLocatorStore(state => state.request?.collectionKey === pageKey);
    const isPlayingSongHere = useMemo(() => (
        playingSongKey !== null && tiles.some(tile => tile.id === playingSongKey)
    ), [playingSongKey, tiles]);

    // 墙仍登记定位应答（底部播放卡/命令面板调用）；上方独立准星钮早已移除。
    const locates = playingSongKey !== null;
    const locateTitle = t(isRadio ? 'home.latticeRadioBackToNow' : 'playlist.locatePlaying');
    useRegisterWallLocate('lattice', locates ? {
        run: locatePlayingSongOnWall,
        isHere: isPlayingSongHere,
        isSeeking: isLocateAsked,
        title: locateTitle,
    } : null, true);

    return null;
}
