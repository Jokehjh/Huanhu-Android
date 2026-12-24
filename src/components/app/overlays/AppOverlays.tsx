import React, { useMemo } from 'react';
import FloatingPlayerControls from '../../FloatingPlayerControls';
import DiscPlayer from '../../floating-player/DiscPlayer';
import SearchWorkspace from '../search/SearchWorkspace';
import DevDebugOverlay from '../../DevDebugOverlay';
import MemoryMonitorWindow from '../../debug/MemoryMonitorWindow';
import HifiSignalPathPanel from '../../hifi/HifiSignalPathPanel';
import PerfCheckOverlay from '../../perfCheck/PerfCheckOverlay';
import type { AppOverlaysModel } from './buildAppOverlaysModel';
import { countRender } from '../../../dev/renderCount';
import { useBottomDockStore } from '../../../stores/useBottomDockStore';
import { useBottomLayoutTracking } from '../../../hooks/useBottomLayoutTracking';
import { useTrackEndCountdownStore, withTrackEndCountdown } from './now-playing-toast/trackEndCountdownStore';

// Centralized app-level overlay renderer so App.tsx does not mount leaf overlays directly.
type AppOverlaysProps = {
    model: AppOverlaysModel;
};

const AppOverlays: React.FC<AppOverlaysProps> = ({ model }) => {
    countRender('AppOverlays');
    // 主窗口按宽度在紧凑档和桌面档之间切换（progress-bar v3）。
    useBottomLayoutTracking();
    const isCompact = useBottomDockStore(state => state.layout === 'compact');
    const { searchOverlay, debugOverlay, memoryMonitor } = model;
    // 模型里的 isNextUp 只算混音。普通曲末的倒计时每首歌翻两次，放在 App 里每翻一次整棵重渲染一遍，
    // 所以在这里读，合进胶囊拿到的 props；没在倒计时就原样传下去。
    const isTrackEndCountdownActive = useTrackEndCountdownStore(state => state.active);
    const floatingControls = useMemo(() => {
        const controls = model.floatingControls;
        const card = withTrackEndCountdown(controls?.card, isTrackEndCountdownActive);
        return controls && card !== controls.card ? { ...controls, card } : controls;
    }, [model.floatingControls, isTrackEndCountdownActive]);

    // 底部圆封面在各视图（含电台墙）常驻：不再因墙上大卡展开而让位隐藏。
    const showsCapsule = Boolean(floatingControls);
    // 手机档不再画那条长胶囊：右下角只留一颗圆封面，点开才是一张播放卡（DiscPlayer）。
    const usesDiscPlayer = isCompact && showsCapsule;

    return (
        <>
            {searchOverlay && <SearchWorkspace {...searchOverlay} />}

            {debugOverlay && <DevDebugOverlay {...debugOverlay} />}

            {memoryMonitor && <MemoryMonitorWindow {...memoryMonitor} />}

            {floatingControls && showsCapsule && (usesDiscPlayer
                ? <DiscPlayer {...floatingControls} />
                : <FloatingPlayerControls {...floatingControls} />)}

            {/* The one HiFi signal-path sheet: the badge, the controls tab tile and the palette command open it through hifiPanelStore. */}
            <HifiSignalPathPanel />

            {/* GitHub Release 更新弹窗：发现新版本且开启提示时出现。 */}

            {/* 性能检测在安卓上的全屏浮层：桌面上走独立窗口，这里什么都不画。 */}
            <PerfCheckOverlay />
        </>
    );
};

export default React.memo(AppOverlays);
