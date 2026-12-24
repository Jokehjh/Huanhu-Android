import React, { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { ChevronLeft } from 'lucide-react';
import { useAppViewStore } from '../../stores/useAppViewStore';
import { useAppChromeStore } from '../../stores/useAppChromeStore';
import { usePlayerOverlayReservation } from '../../hooks/usePlayerOverlayLayout';
import { useWindowButtonsAtTopLeft } from '../../hooks/useWindowButtonsAtTopLeft';
import type { FoliumLayoutRect } from '../../mods/folium/contract';
import { isMainAppSurface } from '../../utils/appSurface';
import { useIsPlayerBottomBarHost } from '../floating-player/PlayerBottomBarLayoutContext';
import type { VisualizerSharedProps } from './definition';

// src/components/visualizer/usePlayerChrome.tsx
// The player page's own chrome over the lyrics: the persistent top-left back button, and the
// slide-to-palette guide on the panel button in its bottom-right one. What covers the whole page
// draws it: a lyric style's shell (VisualizerShell), or, while a scene shows, the scene's host
// (SceneHost).

export type PlayerChromeProps = Pick<
    VisualizerSharedProps,
    'onBack' | 'isPanelOpen' | 'alwaysShowBackButton' | 'onPlayerPanelGuideHotspotChange' | 'isPreviewMode' | 'isDaylight'
>;

/** The props a style drawn on a scene's surface goes without: the scene's host draws the chrome. */
export const withoutPlayerChrome = <T extends PlayerChromeProps>(props: T): T => ({
    ...props,
    onBack: undefined,
    alwaysShowBackButton: undefined,
    onPlayerPanelGuideHotspotChange: undefined,
});

const PLAYER_CHROME_HOTSPOT_SIZE = 120;
const PLAYER_PANEL_HOTSPOT_WIDTH = 240;
const PLAYER_PANEL_HOTSPOT_HEIGHT = 200;
const TOUCH_GUIDE_DISPLAY_MS = 1400;
const backRevealArea = (bounds: FoliumLayoutRect): FoliumLayoutRect => ({
    left: bounds.left, top: bounds.top,
    width: PLAYER_CHROME_HOTSPOT_SIZE, height: PLAYER_CHROME_HOTSPOT_SIZE,
});
const panelRevealArea = (bounds: FoliumLayoutRect): FoliumLayoutRect => ({
    left: bounds.left + bounds.width - PLAYER_PANEL_HOTSPOT_WIDTH,
    top: bounds.top + bounds.height - PLAYER_PANEL_HOTSPOT_HEIGHT,
    width: PLAYER_PANEL_HOTSPOT_WIDTH, height: PLAYER_PANEL_HOTSPOT_HEIGHT,
});

const isNearPlayerPanelHotspot = (clientX: number, clientY: number) => (
    typeof window !== 'undefined'
    && clientX >= window.innerWidth - PLAYER_PANEL_HOTSPOT_WIDTH
    && clientY >= window.innerHeight - PLAYER_PANEL_HOTSPOT_HEIGHT
);

export interface PlayerChromePointer {
    move: (event: { clientX: number; clientY: number }) => void;
    leave: () => void;
    down: (event: { pointerType: string; clientX: number; clientY: number }) => void;
    cancel: () => void;
}

/**
 * The chrome for a box that covers the player page: the handlers its box's pointer goes to, and the
 * back button to put in it (null without a back action). `enabled` false draws and reserves nothing.
 */
export const usePlayerChrome = (props: PlayerChromeProps | undefined, enabled = true) => {
    const { t } = useTranslation();
    const lowerBackButton = useWindowButtonsAtTopLeft();
    const isPlayerPage = useIsPlayerBottomBarHost();
    const playerPanelGuideHotspotRef = useRef(false);
    const touchGuideHideTimeoutRef = useRef<number | null>(null);
    const onBack = enabled ? props?.onBack : undefined;
    const isPanelOpen = props?.isPanelOpen ?? false;
    // 深色背景下返回钮图标用浅色，避免深灰箭头压在近黑底上看不清；浅色主题保留深灰。
    const isDaylight = props?.isDaylight ?? true;
    // 播放队列面板展开时会盖住左上角，返回钮一并藏起来（队列层自己有关闭钮和返回阶梯）。
    const isPlayerQueueOpen = useAppViewStore(state => state.isPlayerQueueOpen);
    const currentView = useAppViewStore(state => state.view);
    // 系统级播放页控件自动隐藏时，返回钮跟着淡出。
    const isPlayerChromeHidden = useAppChromeStore(state => state.isPlayerChromeHidden);
    const onPlayerPanelGuideHotspotChange = enabled ? props?.onPlayerPanelGuideHotspotChange : undefined;
    // Static visuals still have live native controls and an app.overlay layer.
    const publishLayout = enabled && isPlayerPage && !props?.isPreviewMode && isMainAppSurface;
    // Overlay content is outside this box; reserve the complete native reveal hot area.
    usePlayerOverlayReservation('back-reveal', 'navigation', backRevealArea, publishLayout && Boolean(onBack) && !isPlayerQueueOpen);
    usePlayerOverlayReservation('panel-reveal', 'panel', panelRevealArea, publishLayout && !isPanelOpen);

    const updatePlayerPanelGuideHotspot = (isActive: boolean) => {
        if (playerPanelGuideHotspotRef.current === isActive) {
            return;
        }

        playerPanelGuideHotspotRef.current = isActive;
        onPlayerPanelGuideHotspotChange?.(isActive);
    };

    const clearTouchGuideHideTimeout = () => {
        if (touchGuideHideTimeoutRef.current === null) {
            return;
        }

        window.clearTimeout(touchGuideHideTimeoutRef.current);
        touchGuideHideTimeoutRef.current = null;
    };

    const showTouchPanelGuide = () => {
        clearTouchGuideHideTimeout();
        updatePlayerPanelGuideHotspot(true);
        touchGuideHideTimeoutRef.current = window.setTimeout(() => {
            touchGuideHideTimeoutRef.current = null;
            updatePlayerPanelGuideHotspot(false);
        }, TOUCH_GUIDE_DISPLAY_MS);
    };

    useEffect(() => () => {
        clearTouchGuideHideTimeout();
        if (playerPanelGuideHotspotRef.current) {
            playerPanelGuideHotspotRef.current = false;
            onPlayerPanelGuideHotspotChange?.(false);
        }
    }, [onPlayerPanelGuideHotspotChange]);

    const pointer: PlayerChromePointer = {
        move: (event) => {
            updatePlayerPanelGuideHotspot(!isPanelOpen && isNearPlayerPanelHotspot(event.clientX, event.clientY));
        },
        leave: () => {
            updatePlayerPanelGuideHotspot(false);
        },
        down: (event) => {
            if (isPanelOpen || event.pointerType !== 'touch' || !isNearPlayerPanelHotspot(event.clientX, event.clientY)) {
                return;
            }

            showTouchPanelGuide();
        },
        cancel: () => {
            clearTouchGuideHideTimeout();
            updatePlayerPanelGuideHotspot(false);
        },
    };

    // 点击返回：先把当前展开的面板 / 队列 / 宽卡一层一层收掉（走和系统返回键同一条
    // Escape 阶梯）；这一下没有任何层消费时，再回首页。
    const handleBackPress = () => {
        if (!onBack) return;
        const event = new KeyboardEvent('keydown', {
            key: 'Escape',
            code: 'Escape',
            bubbles: true,
            cancelable: true,
        });
        const handled = !window.dispatchEvent(event) || event.defaultPrevented;
        if (!handled) onBack();
    };

    // 返回钮常驻播放页；仅在队列盖住、系统控件隐藏、或不在播放页时淡出。
    const showBack = Boolean(onBack)
        && currentView === 'player'
        && !isPlayerQueueOpen
        && !isPlayerChromeHidden;

    const backButton = onBack ? (
        <motion.button
            type="button"
            data-folia-back-button="true"
            aria-label={t('ui.backToHome')}
            onClick={(event) => {
                event.stopPropagation();
                handleBackPress();
            }}
            initial={false}
            animate={showBack
                ? { opacity: 1, x: 0, scale: 1 }
                : { opacity: 0, x: -10, scale: 0.9 }}
            transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
            className={`absolute ${lowerBackButton ? 'top-12' : 'top-6'} left-6 z-30 h-10 w-10 rounded-full flex items-center justify-center backdrop-blur-xl border shadow-sm ${isDaylight ? 'bg-white/20 border-white/25 text-neutral-700/75 hover:bg-white/30' : 'bg-white/15 border-white/20 text-white/85 hover:bg-white/25'} ${showBack ? 'pointer-events-auto' : 'pointer-events-none'}`}
            style={{ visibility: showBack ? 'visible' : 'hidden' }}
        >
            <ChevronLeft size={22} />
        </motion.button>
    ) : null;

    return { pointer, backButton };
};
