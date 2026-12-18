import React from 'react';
import { PANEL_SLIDE_CLAMP_PX, PANEL_SLIDE_TRACK_BASE_PX, PANEL_SLIDE_TRACK_FULL_PX, PANEL_SLIDE_TRIGGER_PX } from '../../../utils/panelSlideGesture';
import { motion, AnimatePresence } from 'framer-motion';
import { Settings2, X, Command } from 'lucide-react';
import type { Theme } from '../../../types';
import { usePlayerBottomBarBottomPx } from '../../../hooks/usePlayerBottomBarBottomPx';
import { useAndroidLayoutSettingsStore } from '../../../stores/useAndroidLayoutSettingsStore';
import { usePlayerOverlayObstacle } from '../../../hooks/usePlayerOverlayLayout';
import { holdCompanionHover, releaseCompanionHover, useBottomDockStore } from '../../../stores/useBottomDockStore';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { useDiscCorner } from '../../../hooks/useDiscCorner';

// src/components/panelTab/shell/PanelHandle.tsx
// The round button at the bottom right of the playing page that opens the panel and, white, closes
// it. Slid to the left while the panel is closed, it opens the command palette instead: the track
// it slides on, the feedback while it is dragged, and the guide that shows the track on hover or
// after a touch beside it.

const TOUCH_GUIDE_DISPLAY_MS = 1400;

type PanelHandleProps = {
    isOpen: boolean;
    onToggle: () => void;
    theme: Theme;
    isDaylight: boolean;
    showOpenPanelCloseButton: boolean;
    isPanelGuideHotspotActive: boolean;
    hideToggleButton: boolean;
    onOpenCommandPalette?: () => void;
    isCommandPaletteOpen: boolean;
};

const PanelHandle: React.FC<PanelHandleProps> = ({
    isOpen,
    onToggle,
    theme,
    isDaylight,
    showOpenPanelCloseButton,
    isPanelGuideHotspotActive,
    hideToggleButton,
    onOpenCommandPalette,
    isCommandPaletteOpen,
}) => {
    const [showGuideLine, setShowGuideLine] = React.useState(false);
    const [isDragging, setIsDragging] = React.useState(false);
    const guideHideTimeoutRef = React.useRef<number | null>(null);
    const bottomBarBottomPx = usePlayerBottomBarBottomPx();
    // The button is in the way of a mod's player layout, as the open panel above it is.
    const { ref: layoutRef, invalidate: invalidateLayout } = usePlayerOverlayObstacle('panel-toggle', 'panel');
    // 手机适配竖屏：右下角齿轮和左下角命令面板按钮同高（120px），而不是跟着播放条基线走。
    const phoneFitEnabled = useAndroidLayoutSettingsStore(state => state.phoneFitEnabled);
    const phoneFitOrientation = useAndroidLayoutSettingsStore(state => state.phoneFitOrientation);
    const phoneFitFixedBottom = phoneFitEnabled && phoneFitOrientation === 'portrait';
    // 横屏（宽 > 高）跟随面板站到播放卡对面；竖屏保持右侧。
    const isLandscape = useMediaQuery('(orientation: landscape)');
    // 播放卡停在哪个下角：卡在左则把手贴右，卡在右则把手贴左。
    const cardSide = useDiscCorner();
    // 横屏把手贴在哪一侧：true 贴右，false 贴左。
    const onRight = cardSide === 'left';
    const supportsHover = typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const commandSlideRef = React.useRef<{ startX: number; startY: number; triggered: boolean; } | null>(null);
    const suppressToggleClickRef = React.useRef(false);
    const toggleButtonRef = React.useRef<HTMLButtonElement | null>(null);
    const trackEndIconRef = React.useRef<HTMLDivElement | null>(null);
    const trackFillRef = React.useRef<HTMLDivElement | null>(null);
    // 这颗按钮自己的展开 / 收起：收起来时滑到屏幕最右边，展开时弹回来。
    // 和中间那颗歌名胶囊无关，胶囊怎么变都不带动它。
    const canSlideOpenCommandPalette = !isOpen && Boolean(onOpenCommandPalette);
    // 按钮这一刻画不画（下面 AnimatePresence 的条件）。它被拿掉时浏览器不会补发 pointerleave：
    // 不在这里清掉，胶囊会一直当作还在悬停、一直展开着。
    const isButtonShown = !hideToggleButton && (!isOpen || showOpenPanelCloseButton) && !isCommandPaletteOpen;
    React.useEffect(() => {
        if (!isButtonShown) releaseCompanionHover(true);
    }, [isButtonShown]);
    const isGuideLineVisible = canSlideOpenCommandPalette && (showGuideLine || isPanelGuideHotspotActive);
    React.useEffect(() => {
        if (hideToggleButton) return undefined;
        const store = useBottomDockStore.getState();
        store.setCompanion('panel-toggle', true);
        return () => {
            useBottomDockStore.getState().setCompanion('panel-toggle', false);
            releaseCompanionHover(true);
        };
    }, [hideToggleButton]);
    // 以前收着的时候整颗按钮往右平移半颗、露出屏幕外，横屏贴边看着就像被裁掉了。改成原地缩小、压暗，
    // 位置永远留在安全区里，只让存在感变淡。
    const toggleButtonMotionClass = (isOpen || isGuideLineVisible || isDragging)
        ? 'translate-x-0 opacity-100'
        : supportsHover
            ? 'translate-x-0 opacity-70 group-hover:opacity-100 md:opacity-100 md:hover:scale-105'
            : 'translate-x-0 opacity-70';
    const setCommandDestinationFeedback = (progress: number) => {
        const iconContainer = trackEndIconRef.current;
        if (!iconContainer) {
            return;
        }

        iconContainer.style.opacity = String(0.35 + progress * 0.65);
        iconContainer.style.transform = `scale(${1.0 + progress * 0.15}) rotate(${progress * 45}deg)`;

        if (progress >= 1) {
            iconContainer.style.color = theme.accentColor;
        } else {
            iconContainer.style.color = '';
        }
    };
    const resetCommandDestinationFeedback = () => {
        const iconContainer = trackEndIconRef.current;
        if (!iconContainer) {
            return;
        }

        iconContainer.style.transition = 'opacity 150ms ease-out, transform 150ms ease-out, color 150ms ease-out';
        iconContainer.style.opacity = '0.35';
        iconContainer.style.transform = 'scale(1) rotate(0deg)';
        iconContainer.style.color = '';
    };
    const setToggleButtonDragFeedback = (deltaX: number) => {
        const button = toggleButtonRef.current;
        if (!button) {
            return;
        }

        const dragX = Math.max(-PANEL_SLIDE_CLAMP_PX, Math.min(0, deltaX));
        const progress = Math.min(1, Math.abs(dragX) / PANEL_SLIDE_TRIGGER_PX);
        button.style.transition = 'none';
        button.style.transform = `translateX(${dragX}px)`;
        button.style.filter = `brightness(${1 + progress * 0.18})`;

        const icon = button.querySelector('svg');
        if (icon) {
            icon.style.transform = `rotate(${progress * -180}deg)`;
            icon.style.scale = String(1 - progress * 0.1);
        }

        if (progress >= 1) {
            button.style.backgroundColor = theme.accentColor;
            button.style.color = '#ffffff';
            button.style.boxShadow = `0 0 16px ${theme.accentColor}66, 0 18px 42px rgba(0, 0, 0, ${0.24 + progress * 0.16})`;
        } else {
            button.style.backgroundColor = '';
            button.style.color = '';
            button.style.boxShadow = `0 18px 42px rgba(0, 0, 0, ${0.24 + progress * 0.16})`;
        }

        // update osu! Slider Track Fill
        const trackFill = trackFillRef.current;
        if (trackFill) {
            trackFill.style.transition = 'none';
            trackFill.style.width = `${PANEL_SLIDE_TRACK_BASE_PX + Math.abs(dragX)}px`;
            if (progress >= 1) {
                trackFill.style.backgroundColor = theme.accentColor;
                trackFill.style.opacity = '0.35';
            } else {
                trackFill.style.backgroundColor = '';
                trackFill.style.opacity = '';
            }
        }

        const iconContainer = trackEndIconRef.current;
        if (iconContainer) {
            iconContainer.style.transition = 'none';
        }

        setCommandDestinationFeedback(progress);
    };
    const resetToggleButtonDragFeedback = (mode: 'release' | 'trigger' = 'release', deltaX = 0) => {
        setIsDragging(false);
        const button = toggleButtonRef.current;
        if (!button) {
            resetCommandDestinationFeedback();
            return;
        }

        const dragX = Math.max(-PANEL_SLIDE_CLAMP_PX, Math.min(0, deltaX));

        if (mode === 'trigger') {
            button.animate(
                [
                    { transform: `translateX(${dragX}px) scale(1)`, opacity: '1', filter: 'brightness(1.18)' },
                    { transform: 'translateX(-80px) scale(0.8)', opacity: '0' },
                ],
                { duration: 250, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
            );

            const iconContainer = trackEndIconRef.current;
            if (iconContainer) {
                iconContainer.animate(
                    [
                        { transform: 'scale(1.15) rotate(45deg)', opacity: '1' },
                        { transform: 'translateX(-40px) scale(0.9) rotate(45deg)', opacity: '0' },
                    ],
                    { duration: 250, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
                );
            }

            const trackFill = trackFillRef.current;
            if (trackFill) {
                trackFill.animate(
                    [
                        { width: `${PANEL_SLIDE_TRACK_BASE_PX + Math.abs(dragX)}px`, opacity: '0.35' },
                        { width: `${PANEL_SLIDE_TRACK_FULL_PX}px`, opacity: '0' },
                    ],
                    { duration: 250, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
                );
            }

            resetCommandDestinationFeedback();

            button.style.transition = '';
            button.style.transform = '';
            button.style.filter = '';
            button.style.boxShadow = '';
            button.style.backgroundColor = '';
            button.style.color = '';
            const icon = button.querySelector('svg');
            if (icon) {
                icon.style.transition = '';
                icon.style.transform = '';
                icon.style.scale = '';
            }

            if (trackFill) {
                trackFill.style.transition = '';
                trackFill.style.width = `${PANEL_SLIDE_TRACK_BASE_PX}px`;
                trackFill.style.backgroundColor = '';
                trackFill.style.opacity = '';
            }

            if (iconContainer) {
                iconContainer.style.transition = '';
                iconContainer.style.opacity = '0.35';
                iconContainer.style.transform = '';
                iconContainer.style.color = '';
            }
            return;
        }

        resetCommandDestinationFeedback();
        button.style.transition = 'transform 160ms ease-out, filter 160ms ease-out, box-shadow 160ms ease-out, background-color 160ms ease-out, color 160ms ease-out';
        button.style.transform = '';
        button.style.filter = '';
        button.style.boxShadow = '';
        button.style.backgroundColor = '';
        button.style.color = '';

        const icon = button.querySelector('svg');
        if (icon) {
            icon.style.transition = 'transform 160ms ease-out, scale 160ms ease-out';
            icon.style.transform = '';
            icon.style.scale = '';
        }

        const trackFill = trackFillRef.current;
        if (trackFill) {
            trackFill.style.transition = 'width 160ms ease-out, background-color 160ms ease-out, opacity 160ms ease-out';
            trackFill.style.width = `${PANEL_SLIDE_TRACK_BASE_PX}px`;
            trackFill.style.backgroundColor = '';
            trackFill.style.opacity = '';
        }
    };
    const handleToggleButtonPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
        if (!canSlideOpenCommandPalette) {
            return;
        }

        commandSlideRef.current = {
            startX: event.clientX,
            startY: event.clientY,
            triggered: false,
        };
        suppressToggleClickRef.current = false;
        setShowGuideLine(false);
        setIsDragging(true);

        setToggleButtonDragFeedback(0);
        event.currentTarget.setPointerCapture?.(event.pointerId);
    };
    const handleToggleButtonPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
        const gesture = commandSlideRef.current;
        if (!canSlideOpenCommandPalette || !gesture || gesture.triggered) {
            return;
        }

        const deltaX = event.clientX - gesture.startX;
        const deltaY = event.clientY - gesture.startY;
        setToggleButtonDragFeedback(deltaX);
        if (deltaX <= -PANEL_SLIDE_TRIGGER_PX && Math.abs(deltaX) > Math.abs(deltaY) * 1.2) {
            gesture.triggered = true;
            suppressToggleClickRef.current = true;
            event.preventDefault();
            resetToggleButtonDragFeedback('trigger', deltaX);
            onOpenCommandPalette?.();
        }
    };
    const handleToggleButtonMouseEnter = () => {
        if (supportsHover && canSlideOpenCommandPalette) {
            setShowGuideLine(true);
        }
    };
    const handleToggleButtonMouseLeave = () => {
        if (supportsHover) {
            setShowGuideLine(false);
        }
    };
    // 挂在胶囊上时，鼠标停在按钮上胶囊也算在悬停，不会从展开缩回去。只认鼠标和笔：
    // 手指点完浏览器会补发 mouseenter，又没有对应的离开，胶囊就会一直展开着。
    const handleCompanionPointerEnter = (event: React.PointerEvent<HTMLDivElement>) => {
        if (event.pointerType !== 'touch') {
            holdCompanionHover();
        }
    };
    const handleCompanionPointerLeave = (event: React.PointerEvent<HTMLDivElement>) => {
        if (event.pointerType !== 'touch') {
            releaseCompanionHover();
        }
    };
    const handleToggleHotspotPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
        if (event.pointerType !== 'touch' || !canSlideOpenCommandPalette) {
            return;
        }

        if (event.target instanceof Node && toggleButtonRef.current?.contains(event.target)) {
            return;
        }

        if (guideHideTimeoutRef.current !== null) {
            window.clearTimeout(guideHideTimeoutRef.current);
        }

        setShowGuideLine(true);
        guideHideTimeoutRef.current = window.setTimeout(() => {
            guideHideTimeoutRef.current = null;
            setShowGuideLine(false);
        }, TOUCH_GUIDE_DISPLAY_MS);
    };
    const clearToggleButtonGesture = () => {
        commandSlideRef.current = null;
        resetToggleButtonDragFeedback();
    };
    const handleToggleButtonClick = (event: React.MouseEvent<HTMLButtonElement>) => {
        if (suppressToggleClickRef.current) {
            suppressToggleClickRef.current = false;
            event.preventDefault();
            event.stopPropagation();
            return;
        }

        onToggle();
    };

    React.useEffect(() => () => {
        if (guideHideTimeoutRef.current !== null) {
            window.clearTimeout(guideHideTimeoutRef.current);
        }
    }, []);

    return (
        <>
        <AnimatePresence>
            {isButtonShown && (
                <motion.div
                    initial={{ opacity: 0, x: isLandscape ? (onRight ? 20 : -20) : 20, y: 12, scale: 0.92 }}
                    animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                    exit={isCommandPaletteOpen
                        ? { opacity: 0, x: 0, y: 0, scale: 1 }
                        : { opacity: 0, x: isLandscape ? (onRight ? 20 : -20) : 20, y: 12, scale: 0.92 }
                    }
                    transition={{ x: { type: 'spring', stiffness: 430, damping: 27, mass: 0.7 }, opacity: { duration: 0.24 }, y: { duration: 0.24 }, scale: { duration: 0.24 } }}
                    data-testid="panel-toggle"
                    ref={layoutRef}
                    onUpdate={invalidateLayout}
                    // 挂上、取下只动 CSS 的 translate / scale，尺寸观察和 framer 的 onUpdate 都不会响：
                    // 平移走完再请模组的 player.layout 量一次，不然它拿到的是半路的位置。
                    onTransitionEnd={invalidateLayout}
                    style={{
                        bottom: bottomBarBottomPx,
                        // 横屏挖孔/圆角机型的安全区要算进来，不然按钮会压到屏幕弧边上；换边后改算对应侧。
                        ...(isLandscape
                            ? onRight
                                ? { paddingRight: 'max(16px, calc(env(safe-area-inset-right) + 12px))' }
                                : { paddingLeft: 'max(16px, calc(env(safe-area-inset-left) + 12px))' }
                            : { paddingRight: 'max(16px, calc(env(safe-area-inset-right) + 12px))' }),
                    }}
                    className={`dock-companion dock-companion--panel pointer-events-auto fixed z-[60] group w-20 flex ${isLandscape ? (onRight ? 'right-0 justify-end' : 'left-0 justify-start') : 'right-0 justify-end'}`}
                    onMouseEnter={handleToggleButtonMouseEnter}
                    onMouseLeave={handleToggleButtonMouseLeave}
                    onPointerEnter={handleCompanionPointerEnter}
                    onPointerLeave={handleCompanionPointerLeave}
                    onPointerDown={handleToggleHotspotPointerDown}
                >
                    {/* Wrapper for both track and button to guarantee perfect alignment across browsers */}
                    <div className={`relative w-12 h-12 transition-all duration-300 transform ${toggleButtonMotionClass}`}>
                        {/* osu! Slider Track */}
                        <div
                            style={{
                                width: '96px',
                                transition: 'opacity 200ms ease-out',
                            }}
                            className={`absolute top-0 h-12 rounded-full border pointer-events-none z-0 ${isLandscape ? (onRight ? 'right-0' : 'left-0') : 'right-0'} ${
                                isGuideLineVisible || isDragging
                                    ? 'opacity-100'
                                    : 'opacity-0'
                            } ${
                                isDaylight
                                    ? 'border-black/10 bg-black/5'
                                    : 'border-white/10 bg-white/5'
                            }`}
                        >
                            {/* Semi-transparent command icon at the left end of the track */}
                            <motion.div 
                                className="absolute left-3.5 top-[17px] w-3.5 h-3.5 pointer-events-none flex items-center justify-center"
                                animate={isGuideLineVisible ? {
                                    x: [0, -4, 0],
                                    opacity: [0.45, 0.85, 0.45],
                                } : {
                                    x: 0,
                                    opacity: 0.45,
                                }}
                                transition={isGuideLineVisible ? {
                                    duration: 1.5,
                                    repeat: Infinity,
                                    ease: "easeInOut",
                                } : undefined}
                            >
                                <div
                                    ref={trackEndIconRef}
                                    style={{ 
                                        color: isDaylight ? '#000000' : '#ffffff',
                                    }}
                                    className="w-full h-full flex items-center justify-center"
                                >
                                    <Command size={14} />
                                </div>
                            </motion.div>

                            {/* Track Fill */}
                            <div
                                ref={trackFillRef}
                                style={{
                                    width: '48px',
                                }}
                                className={`absolute top-0 bottom-0 rounded-full pointer-events-none ${isLandscape ? (onRight ? 'right-0' : 'left-0') : 'right-0'} ${
                                    isDaylight ? 'bg-black/10' : 'bg-white/10'
                                }`}
                            />
                        </div>

                        <button
                            ref={toggleButtonRef}
                            type="button"
                            onPointerDown={handleToggleButtonPointerDown}
                            onPointerMove={handleToggleButtonPointerMove}
                            onPointerUp={clearToggleButtonGesture}
                            onPointerCancel={clearToggleButtonGesture}
                            onClick={handleToggleButtonClick}
                            style={{ touchAction: canSlideOpenCommandPalette ? 'none' : undefined }}
                            className={`w-12 h-12 rounded-full flex items-center justify-center transition-all duration-300 transform
                                border-none absolute top-0 z-10 ${isLandscape ? (onRight ? 'right-0' : 'left-0') : 'right-0'} ${isOpen
                    ? 'bg-white text-black shadow-lg'
                    : `shadow-lg backdrop-blur-md ${isDaylight ? 'bg-white/70 text-zinc-900' : 'bg-black/40 text-white'}`}`}
                        >
                            {isOpen ? <X size={20} /> : <Settings2 size={20} />}
                        </button>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
        </>
    );
};

export default PanelHandle;
