import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, animate, motion, useMotionValue, useMotionValueEvent, useTransform, type MotionValue } from 'framer-motion';
import { Crosshair, List, Music, Pause, Play, Settings2, SkipBack, SkipForward, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PlayerState } from '../../types';
import type { LyricData, SongResult } from '../../types';
import { usePlaybackStore, selectDisplayCoverUrl, selectDisplaySong } from '../../stores/usePlaybackStore';
import { selectWallLocate, useBottomDockStore } from '../../stores/useBottomDockStore';
import { useSettingsModalStore } from '../../stores/useSettingsModalStore';
import { useJokePlayerBarStore } from '../../stores/useJokePlayerBarStore';
import { useAppViewStore } from '../../stores/useAppViewStore';
import { getSizedCoverUrl } from '../../utils/coverUrl';
import { getPlaybackSongKey } from '../../utils/appPlaybackGuards';
import { playPlayerHandoff } from './playerHandoff';
import PlayerQueueSheet from './PlayerQueueSheet';
import { glassSurface } from './GlassFlow';

// src/components/floating-player/DiscPlayer.tsx
// 手机上那只「唱片的角」：收起时只是右下角一颗圆封面，点它才长成一张小播放卡
//（进度、封面、歌名、歌手·专辑、歌词、上一首 / 播放 / 下一首），点卡片外的空白或者把它
// 往下拖就退回圆盘。原来横在底部的那条长胶囊在手机档里不再画，位置让给它。

type TrackNavigationLike = {
    canPrev: boolean;
    canNext: boolean;
    onPrev: () => void;
    onNext: () => void;
} | null;

export type DiscPlayerProps = {
    currentSong: { name: string; artists?: { name: string }[]; album?: { name: string } } | null;
    playerState: PlayerState;
    currentTime: MotionValue<number>;
    lyricCurrentTime?: MotionValue<number>;
    lyrics?: LyricData | null;
    duration: number;
    isDaylight: boolean;
    canTogglePlay?: boolean;
    controlsDisabled?: boolean;
    isHidden?: boolean;
    onSeek: (time: number) => void;
    onTogglePlay: () => void;
    onNavigateToPlayer: () => void;
    trackNavigation?: TrackNavigationLike;
    noTrackText?: string;
    /** 卡片上那颗「列表」按钮打开的播放队列：点一行就播它（不跳播放页）。 */
    onPlayQueueSong?: (song: any) => void;
    /** 旧接口：队列行上那颗「下一首播放」已按主人要求删掉，保留字段只为不惊动老调用方。 */
    onPlayQueueSongNext?: (index: number) => void;
    onRemoveQueueSong?: (index: number) => void;
    /** 当前主题的强调色：队列面板里正在唱的那一行用它。 */
    accentColor?: string;
};

const formatClock = (seconds: number): string => {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
    const total = Math.floor(seconds);
    const minutes = Math.floor(total / 60);
    const rest = total % 60;
    return `${minutes}:${rest < 10 ? '0' : ''}${rest}`;
};

const DISC_SIZE = 56;
const CARD_MAX_WIDTH = 386;
/** 往下拖过这么多像素就算「收起来」。 */
const DISMISS_DRAG_PX = 56;
/** 换边那一下：拉伸回正用的时长（位移本身由 spring 自己收敛）。 */
const FLIGHT_MS = 230;

const DiscPlayer: React.FC<DiscPlayerProps> = ({
    currentSong,
    playerState,
    currentTime,
    lyricCurrentTime,
    lyrics = null,
    duration,
    isDaylight,
    canTogglePlay = false,
    controlsDisabled = false,
    isHidden = false,
    onSeek,
    onTogglePlay,
    onNavigateToPlayer,
    trackNavigation = null,
    noTrackText = 'No Track',
    onPlayQueueSong,
    onRemoveQueueSong,
    accentColor = 'var(--text-primary)',
}) => {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const [brokenCover, setBrokenCover] = useState<string | null>(null);
    const [scrubbing, setScrubbing] = useState(false);
    const [lyricIndex, setLyricIndex] = useState(-1);
    const barRef = useRef<HTMLDivElement | null>(null);
    // 卡片上那颗「列表」按钮打开的播放队列面板，以及它底下要留出来的卡片高度。
    const [queueOpen, setQueueOpen] = useState(false);
    const [cardHeight, setCardHeight] = useState(150);
    const cardRef = useRef<HTMLDivElement | null>(null);

    const wallLocate = useBottomDockStore(selectWallLocate);
    // 队列列表：Personal FM 里队列命令是藏起来的（只有电台自己的下一首算数），跟着一起藏。
    const isFmMode = usePlaybackStore(state => state.isFmMode);
    const playQueue = usePlaybackStore(state => state.playQueue);
    const displaySong = usePlaybackStore(selectDisplaySong);
    const currentSongKey = displaySong ? getPlaybackSongKey(displaySong) : null;
    // 设置 → 播放页 → 播放条：展开时居中。
    const centerExpanded = useJokePlayerBarStore(state => state.centerExpanded);
    // 设置窗口铺满整屏时，这颗角上的封面只会压在面板上，直接不画。
    const settingsOpen = useSettingsModalStore(state => state.settingsModalState.isOpen);
    // 播放面板（滑杆/队列/歌词等）的开关：卡片上那颗滑杆钮直接切它，替代右下角悬浮钮。
    const isPanelOpen = useAppViewStore(state => state.isPanelOpen);
    const setIsPanelOpen = useAppViewStore(state => state.setIsPanelOpen);
    // 播放面板只在全屏播放页挂载：首页点卡片上的面板钮，要先导航进播放页再展开。
    const currentView = useAppViewStore(state => state.view);
    const coverUrl = usePlaybackStore(selectDisplayCoverUrl);
    const coverSrc = (() => {
        const url = coverUrl ? getSizedCoverUrl(coverUrl, 160) : '';
        if (!url || url === brokenCover) return null;
        return url;
    })();

    const isPlaying = playerState === PlayerState.PLAYING;
    const hasSong = Boolean(currentSong);
    const title = currentSong?.name?.trim() || noTrackText;
    const artistLine = [
        currentSong?.artists?.map(a => a.name).filter(Boolean).join(' / '),
        currentSong?.album?.name,
    ].filter(Boolean).join(' · ');

    // 拖动进度时不再一秒一秒地把播放器往后拽（那样子会出快进的沙沙声）：手指按住的这段时间，
    // 只改 displayTime 这一个本地值给画面看，松手才真的 seek 一次。
    const displayTime = useMotionValue(currentTime.get());
    const scrubbingRef = useRef(false);
    const holdUntilRef = useRef(0);
    const scrubTimeRef = useRef(0);
    // 拖进度这一手别被卡片当成「往下拖收起」：按下就锁住，抬手 150ms 后再解锁。
    const scrubGuardRef = useRef(false);
    const scrubGuardTimer = useRef<number | undefined>(undefined);
    useMotionValueEvent(currentTime, 'change', (value) => {
        if (scrubbingRef.current) return;
        if (performance.now() < holdUntilRef.current) return;
        displayTime.set(value);
    });

    // 点歌词进播放页：卡片在幕布底下收起，播放页用一次淡入接上来，一镜到底。
    const goToPlayerWithHandoff = useCallback(() => {
        setOpen(false);
        playPlayerHandoff({ onNavigate: onNavigateToPlayer });
    }, [onNavigateToPlayer]);

    const fillWidth = useTransform(displayTime, (value) => {
        if (!duration) return '0%';
        return `${Math.max(0, Math.min(100, (value / duration) * 100))}%`;
    });
    const elapsedLabel = useTransform(displayTime, (value) => formatClock(value));
    const remainLabel = useTransform(displayTime, (value) => `-${formatClock(Math.max((duration || 0) - value, 0))}`);

    // 歌词：只在换行时 setState，逐帧的时钟不进 React。
    const lyricLines = useMemo(() => (lyrics?.lines ?? []).filter(line => line.fullText?.trim()), [lyrics]);
    const lyricClock = lyricCurrentTime ?? currentTime;
    const resolveLyricIndex = useCallback((value: number) => {
        let low = 0;
        let high = lyricLines.length - 1;
        let found = -1;
        while (low <= high) {
            const mid = (low + high) >> 1;
            if (lyricLines[mid].startTime <= value) {
                found = mid;
                low = mid + 1;
            } else {
                high = mid - 1;
            }
        }
        return found;
    }, [lyricLines]);
    // 刚打开时时钟可能一动不动（暂停着），先按当前值算一次，别等到第一次跳动才出歌词。
    useEffect(() => {
        setLyricIndex(resolveLyricIndex(lyricClock.get()));
    }, [resolveLyricIndex, lyricClock]);
    useMotionValueEvent(lyricClock, 'change', (value) => {
        const found = resolveLyricIndex(value);
        setLyricIndex(previous => (previous === found ? previous : found));
    });

    const currentLyric = lyricIndex >= 0 ? lyricLines[lyricIndex]?.fullText?.trim() ?? '' : '';

    const timeAtClientX = useCallback((clientX: number) => {
        const bar = barRef.current;
        if (!bar || !duration) return 0;
        const rect = bar.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(rect.width, 1)));
        return ratio * duration;
    }, [duration]);

    const handleScrubPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
        if (controlsDisabled || !duration) return;
        event.stopPropagation();
        event.currentTarget.setPointerCapture(event.pointerId);
        scrubbingRef.current = true;
        scrubGuardRef.current = true;
        window.clearTimeout(scrubGuardTimer.current);
        setScrubbing(true);
        scrubTimeRef.current = timeAtClientX(event.clientX);
        displayTime.set(scrubTimeRef.current);
    };

    const handleScrubPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
        if (!scrubbingRef.current) return;
        event.stopPropagation();
        scrubTimeRef.current = timeAtClientX(event.clientX);
        displayTime.set(scrubTimeRef.current);
    };

    const handleScrubPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
        if (!scrubbingRef.current) return;
        event.stopPropagation();
        scrubbingRef.current = false;
        setScrubbing(false);
        // 松手才跳一次：这里是一次 seek，不会像连续拖那样把音频一段段快进、带出杂音。
        holdUntilRef.current = performance.now() + 700;
        // 只跳一次，不碰播放状态：松手后照样接着放，不会停在那儿。
        onSeek(scrubTimeRef.current);
        window.clearTimeout(scrubGuardTimer.current);
        scrubGuardTimer.current = window.setTimeout(() => { scrubGuardRef.current = false; }, 150);
    };

    // 底部长胶囊不再渲染，右下角的挂件（面板把手、墙工具）不该再往它的右端靠，先解除停靠。
    useEffect(() => {
        useBottomDockStore.getState().setCapsule('none');
        return () => useBottomDockStore.getState().setCapsule('none');
    }, []);

    // 打开时按返回键（安卓）先收起卡片，而不是直接退出这一页。
    useEffect(() => {
        if (!open) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setOpen(false);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open]);

    // 换了歌就退回圆盘：一张卡停在半空指着一首已经播完的歌没有意义。
    // 例外是卡片上那两颗上一首/下一首：它们按下时记一笔「这次换歌是我按的」，换歌之后卡片留着。
    const songKey = currentSong ? currentSong.name : '';
    const holdOpenUntilRef = useRef(0);
    const holdCardOpen = useCallback((run: () => void) => {
        holdOpenUntilRef.current = performance.now() + 1500;
        run();
    }, []);
    // 播放队列面板里点一首歌：换的这首是面板里点的，卡片和面板都别收（主人明确要求过）。
    // 用一次性的记号而不是计时：网络慢、歌隔几秒才切过来也照样拦住这一回收起。
    const queueStayRef = useRef(false);
    const keepOpenForQueue = useCallback((run: () => void) => {
        queueStayRef.current = true;
        window.setTimeout(() => { queueStayRef.current = false; }, 8000);
        run();
    }, []);
    useEffect(() => {
        if (queueStayRef.current) {
            queueStayRef.current = false;
            return;
        }
        if (performance.now() < holdOpenUntilRef.current) return;
        setOpen(false);
    }, [songKey]);

    // 横屏（矮窗口）里卡片窄一档，只在右下角待着，别横到画面中间去。
    const [shortViewport, setShortViewport] = useState(() => (
        typeof window === 'undefined' ? false : window.innerHeight <= 560 && window.innerWidth > window.innerHeight
    ));
    // 圆盘住在哪个下角：默认右下，点另一侧的空位就滑过去，选过的边记在本地，下次打开还在那边。
    const [side, setSide] = useState<'right' | 'left'>(() => {
        if (typeof window === 'undefined') return 'right';
        try {
            return window.localStorage.getItem('huanhu.discCorner') === 'left' ? 'left' : 'right';
        } catch {
            return 'right';
        }
    });
    const [flying, setFlying] = useState(false);
    const draggedRef = useRef(false);
    const discDragX = useMotionValue(0);
    const flightTimer = useRef<number | undefined>(undefined);
    // 拉伸只在前 230ms 里做，回正不等位移收敛——否则到位后还会慢慢「抽」一下，看着像回弹迟了。
    const kickFlight = useCallback(() => {
        setFlying(true);
        window.clearTimeout(flightTimer.current);
        flightTimer.current = window.setTimeout(() => setFlying(false), FLIGHT_MS);
    }, []);
    useEffect(() => () => window.clearTimeout(flightTimer.current), []);
    const switchSide = useCallback(() => {
        kickFlight();
        setSide((previous) => {
            const next = previous === 'right' ? 'left' : 'right';
            try {
                window.localStorage.setItem('huanhu.discCorner', next);
            } catch {
                /* 写不进去就只在这次会话里换边，不影响动作 */
            }
            return next;
        });
    }, []);
    const [viewportWidth, setViewportWidth] = useState(() => (
        typeof window === 'undefined' ? 360 : window.innerWidth
    ));
    useEffect(() => {
        const sync = () => {
            setShortViewport(window.innerHeight <= 560 && window.innerWidth > window.innerHeight);
            setViewportWidth(window.innerWidth);
        };
        sync();
        window.addEventListener('resize', sync);
        window.addEventListener('orientationchange', sync);
        return () => {
            window.removeEventListener('resize', sync);
            window.removeEventListener('orientationchange', sync);
        };
    }, []);

    // 卡片收回圆盘（下拉、点外面、Esc、换边）时，上面的队列面板一起收。
    useEffect(() => {
        if (!open) setQueueOpen(false);
    }, [open]);

    // 卡片的高度会因为换行、系统字号、横竖屏而变：张开着的时候跟着量一次，面板才不多压住卡片。
    useEffect(() => {
        if (!open || !queueOpen) return;
        const measure = () => {
            const height = cardRef.current?.offsetHeight;
            if (height) setCardHeight(height);
        };
        measure();
        const element = cardRef.current;
        if (!element || typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        return () => observer.disconnect();
    }, [open, queueOpen]);

    const textColor = isDaylight ? '#141414' : 'var(--text-primary)';
    const subText = isDaylight ? 'rgba(20,20,20,0.56)' : 'var(--text-secondary)';
    const hairline = isDaylight ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.12)';
    const softFill = isDaylight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.10)';

    // 磨砂：底料和播放队列面板共用一份（GlassFlow 里的 glassSurface）。
    const glassStyle = glassSurface(isDaylight);

    if (isHidden || settingsOpen) return null;

    const cardWidth = Math.min(shortViewport ? 322 : CARD_MAX_WIDTH, Math.max(viewportWidth - 24, 180));
    // 容器右端永远贴着 right-3（12px），所以要挪到左边就是「视口宽 − 两侧 12px − 自己的宽」。
    // 「播放条居中展开」开着时，展开的那张卡不看圆盘停在哪一边，一律摆到视口正中；
    // 收起回圆盘时还是走下面那条，回到握持的那一侧贴边。
    const slideX = open && centerExpanded
        ? 12 + cardWidth / 2 - viewportWidth / 2
        : side === 'left'
            ? -Math.max(viewportWidth - 24 - (open ? cardWidth : DISC_SIZE), 0)
            : 0;
    // 居中的卡片从圆盘那一侧张开（还是从手上那只圆盘长出来），所以原点仍按圆盘在的边给。
    const originX = side === 'left' ? '0% 100%' : '100% 100%';

    const coverSize = shortViewport ? 38 : 48;
    const cardPadX = shortViewport ? 'px-3' : 'px-3.5';
    const playSize = shortViewport ? 'h-10 w-10' : 'h-11 w-11';

    const surface = (
        <>
            {/* 卡片张开时，点卡片以外的地方收回圆盘 */}
            <AnimatePresence>
                {open && (
                    <motion.div
                        key="disc-scrim"
                        className="absolute inset-0 z-[58]"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.18 }}
                        onClick={() => setOpen(false)}
                    />
                )}
            </AnimatePresence>

            {/* 对面那颗角：只留一块看不见的落点（56px，不画任何东西），点它就当是「把圆盘挪到这一角」。
                画面上什么都不多，但抬手就知道该往哪儿点。 */}
            {!open && hasSong && (
                <button
                    type="button"
                    onClick={switchSide}
                    className={`fixed z-[68] ${side === 'right' ? 'left-3' : 'right-3'}`}
                    style={{
                        width: DISC_SIZE,
                        height: DISC_SIZE,
                        bottom: 'calc(12px + env(safe-area-inset-bottom))',
                        background: 'transparent',
                        border: 'none',
                        padding: 0,
                    }}
                    aria-label={side === 'right'
                        ? t('ui.dockDiscLeft', { defaultValue: '把圆盘挪到左下角' })
                        : t('ui.dockDiscRight', { defaultValue: '把圆盘挪到右下角' })}
                />
            )}

            <div
                className="pointer-events-none fixed right-3 z-[70] flex flex-col items-end"
                style={{ bottom: 'calc(12px + env(safe-area-inset-bottom))' }}
            >
                {/* 换边的走法照屿灵那只角窗：临界阻尼的 travel（ω≈11，k=121 / c=22，不回荡），
                    飞的过程中顺着方向拉长一点、压扁一点，落地回正——像被甩过去而不是被挪过去。 */}
                <motion.div
                    className="flex flex-col items-end"
                    animate={{ x: slideX, scaleX: flying ? 1.07 : 1, scaleY: flying ? 0.96 : 1 }}
                    transition={{
                        x: { type: 'spring', stiffness: 156, damping: 25, mass: 1 },
                        scaleX: { duration: FLIGHT_MS / 1000, ease: [0.32, 0.72, 0, 1] },
                        scaleY: { duration: FLIGHT_MS / 1000, ease: [0.32, 0.72, 0, 1] },
                    }}
                    style={{ transformOrigin: originX }}
                >
                <AnimatePresence initial={false} mode="wait">
                    {open ? (
                        <motion.div
                            key="card"
                            ref={cardRef}
                            className="pointer-events-auto overflow-hidden rounded-[24px] border shadow-2xl"
                            style={{
                                ...glassStyle,
                                width: cardWidth,
                                borderColor: hairline,
                                color: textColor,
                                transformOrigin: originX,
                            }}
                            initial={{ opacity: 0, scale: 0.78, y: 18 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.78, y: 18 }}
                            transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.9 }}
                            drag={scrubbing ? false : 'y'}
                            dragConstraints={{ top: 0, bottom: 0 }}
                            dragElastic={{ top: 0, bottom: 0.5 }}
                            onDragEnd={(_, info) => {
                                // 这一手是从进度条上开始的（手指挪下一点也会被当成下拖）：不许收起
                                if (scrubGuardRef.current) return;
                                if (info.offset.y > DISMISS_DRAG_PX || info.velocity.y > 700) setOpen(false);
                            }}
                        >
                            {/* 玻璃里那层慢慢流的水光：只动 transform，不重绘，安卓 WebView 也扛得住 */}
                            <div className="relative z-[1] flex flex-col">
                            {/* 进度：两头钟点，中间一条能拖的细线 */}
                            <div className={`flex items-center gap-2 ${cardPadX} ${shortViewport ? 'pt-2' : 'pt-2.5'}`}>
                                <motion.span className="w-9 shrink-0 text-[11px] tabular-nums" style={{ color: subText }}>{elapsedLabel}</motion.span>
                                <div
                                    ref={barRef}
                                    onPointerDown={handleScrubPointerDown}
                                    onPointerMove={handleScrubPointerMove}
                                    onPointerUp={handleScrubPointerUp}
                                    onPointerCancel={handleScrubPointerUp}
                                    className="relative h-5 flex-1 cursor-pointer select-none"
                                    style={{ touchAction: 'none' }}
                                >
                                    <div
                                        className="absolute left-0 right-0 top-1/2 h-[3px] -translate-y-1/2 overflow-hidden rounded-full"
                                        style={{ background: isDaylight ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.20)' }}
                                    >
                                        <motion.div
                                            className="h-full rounded-full"
                                            style={{ width: fillWidth, background: isDaylight ? '#1c1c1e' : 'var(--text-primary)' }}
                                        />
                                    </div>
                                    <motion.div
                                        className="pointer-events-none absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full shadow"
                                        style={{ left: fillWidth, x: '-50%', background: isDaylight ? '#1c1c1e' : 'var(--text-primary)' }}
                                        animate={{ scale: scrubbing ? 1.45 : 1 }}
                                        transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                                    />
                                </div>
                                <motion.span className="w-10 shrink-0 text-right text-[11px] tabular-nums" style={{ color: subText }}>{remainLabel}</motion.span>
                            </div>

                            {/* 封面 + 歌名 + 歌手·专辑 + 菜单（进播放页） */}
                            <div className={`flex items-start gap-3 ${cardPadX} ${shortViewport ? 'pt-1' : 'pt-1.5'}`}>
                                <motion.button
                                    type="button"
                                    onClick={() => setOpen(false)}
                                    whileTap={{ scale: 0.94 }}
                                    className="relative shrink-0 overflow-hidden rounded-2xl shadow-md"
                                    style={{ width: coverSize, height: coverSize, background: isDaylight ? '#e7e2da' : 'rgba(255,255,255,0.10)' }}
                                    aria-label={t('ui.collapse', { defaultValue: '收起' })}
                                >
                                    {coverSrc
                                        ? <img src={coverSrc} alt="" decoding="async" draggable={false} className="absolute inset-0 h-full w-full object-cover" onError={() => setBrokenCover(coverSrc)} />
                                        : <Music size={18} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-40" />}
                                </motion.button>

                                <div className="min-w-0 flex-1 pt-0.5">
                                    <div className="truncate text-[16px] font-semibold leading-[22px]">{title}</div>
                                    <div className="mt-0.5 truncate text-[12px] leading-4" style={{ color: subText }}>{artistLine || '\u00A0'}</div>
                                </div>

                                <div className="flex shrink-0 items-center gap-1.5">
                                    {/* 播放面板开关：原右下角悬浮滑杆钮在手机紧凑档移入播放卡，面板打开时变 X 关闭。 */}
                                    <motion.button
                                        type="button"
                                        whileTap={{ scale: 0.9 }}
                                        onClick={() => {
                                            if (isPanelOpen) {
                                                setIsPanelOpen(false);
                                                return;
                                            }
                                            setQueueOpen(false);
                                            // 首页（歌单/网格）没有挂载播放面板，直接置 true 会“点了没反应”。
                                            // 先收起卡片、一镜到底进播放页，导航落地后再展开面板。
                                            if (currentView !== 'player') {
                                                setOpen(false);
                                                playPlayerHandoff({
                                                    onNavigate: () => {
                                                        onNavigateToPlayer();
                                                        setIsPanelOpen(true);
                                                    },
                                                });
                                                return;
                                            }
                                            setIsPanelOpen(true);
                                        }}
                                        className="flex h-9 w-9 items-center justify-center rounded-full"
                                        style={{
                                            background: isPanelOpen
                                                ? (isDaylight ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.22)')
                                                : softFill,
                                        }}
                                        aria-label={isPanelOpen ? t('ui.closePanel', { defaultValue: '关闭播放面板' }) : t('ui.openPanel', { defaultValue: '打开播放面板' })}
                                        title={isPanelOpen ? t('ui.closePanel', { defaultValue: '关闭播放面板' }) : t('ui.openPanel', { defaultValue: '打开播放面板' })}
                                        aria-expanded={isPanelOpen}
                                    >
                                        {isPanelOpen ? <X size={17} /> : <Settings2 size={17} />}
                                    </motion.button>
                                    {wallLocate && (
                                            <motion.button
                                                type="button"
                                                whileTap={{ scale: 0.9 }}
                                                onClick={() => { setOpen(false); wallLocate.run(); }}
                                                className="flex h-8 w-8 items-center justify-center rounded-full"
                                                style={{ background: softFill }}
                                                aria-label={wallLocate.title}
                                                title={wallLocate.title}
                                            >
                                                <Crosshair size={15} />
                                            </motion.button>
                                        )}
                                        {/* 播放队列：网格页右下角那颗「列表」按钮的功能搬进播放卡，
                                            点开就是在卡片上方展开的播放队列面板（不是命令面板那种搜索框）。 */}
                                        {!isFmMode && (
                                            <motion.button
                                                type="button"
                                                whileTap={{ scale: 0.9 }}
                                                onClick={() => {
                                                    if (queueOpen) {
                                                        setQueueOpen(false);
                                                        return;
                                                    }
                                                    const height = cardRef.current?.offsetHeight;
                                                    if (height) setCardHeight(height);
                                                    setQueueOpen(true);
                                                }}
                                                className="flex h-9 w-9 items-center justify-center rounded-full"
                                                style={{
                                                    background: queueOpen
                                                        ? (isDaylight ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.22)')
                                                        : softFill,
                                                }}
                                                aria-label={t('queue.title', { defaultValue: '播放队列' })}
                                                title={t('queue.title', { defaultValue: '播放队列' })}
                                                aria-expanded={queueOpen}
                                            >
                                                <List size={17} />
                                            </motion.button>
                                        )}
                                </div>
                            </div>

                            {/* 歌词和走带同一行：这句歌词靠左，三个键靠右（照主人给的那张样子排） */}
                            <div className={`flex items-center gap-3 ${cardPadX} ${shortViewport ? 'pb-2.5 pt-1' : 'pb-3 pt-1.5'}`}>
                                {/* 歌词这一条本身就是去播放页的入口：点一下就收起卡片、进播放页 */}
                                <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.98 }}
                                    onClick={goToPlayerWithHandoff}
                                    className="min-w-0 flex-1 text-left"
                                    aria-label={t('ui.openPlayer', { defaultValue: '打开播放页' })}
                                    title={t('ui.openPlayer', { defaultValue: '打开播放页' })}
                                >
                                    {currentLyric ? (
                                        <div className="truncate text-[13px] font-medium leading-[19px]">{currentLyric}</div>
                                    ) : (
                                        <div className="truncate text-[12.5px] leading-[19px]" style={{ color: subText }}>
                                            {t('ui.noLyricsAvailable', { defaultValue: '无可用歌词' })}
                                        </div>
                                    )}
                                </motion.button>
                                <div className={`flex shrink-0 items-center ${shortViewport ? 'gap-2.5' : 'gap-3'}`}>
                                    <motion.button
                                        type="button"
                                        whileTap={trackNavigation?.canPrev ? { scale: 0.86 } : undefined}
                                        disabled={!trackNavigation?.canPrev || controlsDisabled}
                                        onClick={() => holdCardOpen(() => trackNavigation?.onPrev())}
                                        className="flex h-9 w-9 items-center justify-center rounded-full disabled:opacity-30"
                                        aria-label={t('ui.previousTrack', { defaultValue: '上一首' })}
                                    >
                                        <SkipBack size={18} fill="currentColor" />
                                    </motion.button>
                                    <motion.button
                                        type="button"
                                        whileTap={{ scale: 0.92 }}
                                        disabled={!canTogglePlay || controlsDisabled}
                                        onClick={onTogglePlay}
                                        className={`flex ${playSize} items-center justify-center rounded-full shadow-lg disabled:opacity-40`}
                                        style={{ background: isDaylight ? '#1c1c1e' : 'var(--text-primary)', color: isDaylight ? '#fff' : 'var(--bg-color)' }}
                                        aria-label={isPlaying ? t('ui.pause', { defaultValue: '暂停' }) : t('ui.play', { defaultValue: '播放' })}
                                    >
                                        {isPlaying
                                            ? <Pause size={19} fill="currentColor" />
                                            : <Play size={19} fill="currentColor" className="ml-0.5" />}
                                    </motion.button>
                                    <motion.button
                                        type="button"
                                        whileTap={trackNavigation?.canNext ? { scale: 0.86 } : undefined}
                                        disabled={!trackNavigation?.canNext || controlsDisabled}
                                        onClick={() => holdCardOpen(() => trackNavigation?.onNext())}
                                        className="flex h-9 w-9 items-center justify-center rounded-full disabled:opacity-30"
                                        aria-label={t('ui.nextTrack', { defaultValue: '下一首' })}
                                    >
                                        <SkipForward size={18} fill="currentColor" />
                                    </motion.button>
                                </div>
                            </div>
                            </div>
                        </motion.div>
                    ) : (
                        <motion.button
                            key="disc"
                            type="button"
                            onClick={() => {
                                if (draggedRef.current) return;
                                if (hasSong) setOpen(true);
                            }}
                            drag="x"
                            dragConstraints={{ left: 0, right: 0 }}
                            dragElastic={0.16}
                            onDragStart={() => { draggedRef.current = false; }}
                            onDragEnd={(_, info) => {
                                // 甩过一小段（或者甩得够快）就认定要去另一边：位移本身交给外层那条 travel。
                                const leaving = Math.abs(info.offset.x) > 44 || Math.abs(info.velocity.x) > 420;
                                if (leaving) {
                                    draggedRef.current = true;
                                    window.setTimeout(() => { draggedRef.current = false; }, 320);
                                    switchSide();
                                }
                                // 手上的那点拖距当场收掉，不再叠一条慢 spring 在落地时才往回抽。
                                animate(discDragX, 0, leaving
                                    ? { duration: 0.12, ease: 'easeOut' }
                                    : { type: 'spring', stiffness: 520, damping: 40, mass: 0.8 });
                            }}
                            className="pointer-events-auto relative flex items-center justify-center rounded-full border shadow-2xl backdrop-blur-xl"
                            style={{
                                x: discDragX,
                                // 拖动要自己吃掉横向手势，别让背后的卡片墙把它当成翻页
                                touchAction: 'none',
                                width: DISC_SIZE,
                                height: DISC_SIZE,
                                background: isDaylight ? 'rgba(255,255,255,0.30)' : 'rgba(255,255,255,0.08)',
                                borderColor: hairline,
                            }}
                            initial={{ opacity: 0, scale: 0.6, y: 14 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.6, y: 14 }}
                            whileTap={{ scale: 0.9 }}
                            transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.9 }}
                            aria-label={hasSong ? t('ui.openPlayerCard', { defaultValue: '打开播放卡' }) : noTrackText}
                        >
                            <span className="absolute inset-0 overflow-hidden rounded-full">
                                {coverSrc
                                    ? <img src={coverSrc} alt="" decoding="async" draggable={false} className="absolute inset-0 h-full w-full object-cover" onError={() => setBrokenCover(coverSrc)} />
                                    : <Music size={20} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-40" />}
                            </span>
                            {isPlaying && (
                                <motion.span
                                    aria-hidden
                                    className="pointer-events-none absolute inset-0 rounded-full border"
                                    style={{ borderColor: isDaylight ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.55)' }}
                                    animate={{ opacity: [0.55, 0], scale: [1, 1.35] }}
                                    transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
                                />
                            )}
                        </motion.button>
                    )}
                </AnimatePresence>
                </motion.div>
            </div>

            {/* 播放队列面板：浮在播放卡上方，卡片的上下沿都还看得见 */}
            <PlayerQueueSheet
                open={queueOpen && open && !isFmMode}
                onClose={() => setQueueOpen(false)}
                queue={playQueue}
                currentSongKey={currentSongKey}
                isDaylight={isDaylight}
                accent={accentColor}
                bottomPx={cardHeight + 24}
                landscape={shortViewport}
                stackAboveCard={centerExpanded}
                reservedRightPx={cardWidth + 32}
                cardSide={side}
                onPlay={(song: SongResult) => keepOpenForQueue(() => onPlayQueueSong?.(song))}
                onRemove={(index: number) => onRemoveQueueSong?.(index)}
            />
        </>
    );

    // 挂到 body 上：祖先里只要有一个带 transform 的容器，fixed 就会照着它算，圆盘会被顶到半空。
    if (typeof document === 'undefined') return null;
    return createPortal(surface, document.body);
};

export default DiscPlayer;