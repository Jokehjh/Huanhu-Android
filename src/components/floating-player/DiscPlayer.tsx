import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useTransform, type MotionValue } from 'framer-motion';
import { ChevronDown, Maximize2, Music, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { PlayerState } from '../../types';
import { usePlaybackStore, selectDisplayCoverUrl } from '../../stores/usePlaybackStore';
import { useBottomDockStore } from '../../stores/useBottomDockStore';
import { getSizedCoverUrl } from '../../utils/coverUrl';

// src/components/floating-player/DiscPlayer.tsx
// 手机上那只「唱片的角」：收起时只是右下角一颗圆封面，点它才长成一张小播放卡
//（封面、歌名、进度、上一首/播放/下一首），再点封面或左上那颗收起箭头退回圆盘。
// 原来横在底部的那条长胶囊（时间 + 进度 + 播放）在手机档里不再画，位置让给它。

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
};

const formatClock = (seconds: number): string => {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
    const total = Math.floor(seconds);
    const minutes = Math.floor(total / 60);
    const rest = total % 60;
    return `${minutes}:${rest < 10 ? '0' : ''}${rest}`;
};

/** 圆盘直径、展开卡片的宽度：都在这里定，动画里的位移只按它们算。 */
const DISC_SIZE = 56;
const CARD_MAX_WIDTH = 420;

const DiscPlayer: React.FC<DiscPlayerProps> = ({
    currentSong,
    playerState,
    currentTime,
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
}) => {
    const [open, setOpen] = useState(false);
    const [brokenCover, setBrokenCover] = useState<string | null>(null);
    const barRef = useRef<HTMLDivElement | null>(null);
    const [scrubbing, setScrubbing] = useState(false);

    const coverUrl = usePlaybackStore(selectDisplayCoverUrl);
    const coverSrc = (() => {
        const url = coverUrl ? getSizedCoverUrl(coverUrl, 160) : '';
        if (!url || url === brokenCover) return null;
        return url;
    })();

    const isPlaying = playerState === PlayerState.PLAYING;
    const hasSong = Boolean(currentSong);

    const title = currentSong?.name?.trim() || noTrackText;
    const artist = currentSong?.artists?.map(a => a.name).filter(Boolean).join(', ') || currentSong?.album?.name || '';

    // 进度：填充宽度和两头的钟点都直接从 MotionValue 来，逐帧更新不进 React。
    const fillWidth = useTransform(currentTime, (value) => {
        if (!duration) return '0%';
        return `${Math.max(0, Math.min(100, (value / duration) * 100))}%`;
    });
    const elapsedLabel = useTransform(currentTime, (value) => formatClock(value));
    const remainLabel = useTransform(currentTime, (value) => `-${formatClock(Math.max((duration || 0) - value, 0))}`);

    const seekToClientX = useCallback((clientX: number) => {
        const bar = barRef.current;
        if (!bar || !duration) return;
        const rect = bar.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(rect.width, 1)));
        onSeek(ratio * duration);
    }, [duration, onSeek]);

    const handleScrubPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
        if (controlsDisabled) return;
        event.stopPropagation();
        event.currentTarget.setPointerCapture(event.pointerId);
        setScrubbing(true);
        seekToClientX(event.clientX);
    };

    const handleScrubPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
        if (!scrubbing) return;
        event.stopPropagation();
        seekToClientX(event.clientX);
    };

    const handleScrubPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
        if (!scrubbing) return;
        event.stopPropagation();
        setScrubbing(false);
    };

    // 打开时按返回键（安卓）先收起卡片，而不是直接退出这一页。
    useEffect(() => {
        if (!open) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setOpen(false);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open]);

    // 底部长胶囊不再渲染，右下角的挂件（面板把手、墙工具）不该再往它的右端靠，先解除停靠。
    useEffect(() => {
        useBottomDockStore.getState().setCapsule('none');
        return () => useBottomDockStore.getState().setCapsule('none');
    }, []);

    // 换了歌就退回圆盘：一张卡停在半空指着一首已经播完的歌没有意义。
    const songKey = currentSong ? `${currentSong.name}` : '';
    useEffect(() => {
        setOpen(false);
    }, [songKey]);

    const surfaceBg = isDaylight
        ? 'color-mix(in srgb, #ffffff 82%, transparent)'
        : 'color-mix(in srgb, var(--bg-color) 78%, transparent)';
    const textColor = isDaylight ? '#141414' : 'var(--text-primary)';
    const subText = isDaylight ? 'rgba(20,20,20,0.58)' : 'var(--text-secondary)';

    if (isHidden) return null;

    return (
        <>
            {/* 卡片张开时，点卡片以外的地方收回圆盘 */}
            <AnimatePresence>
                {open && (
                    <motion.div
                        key="disc-scrim"
                        className="fixed inset-0 z-[58]"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.18 }}
                        onClick={() => setOpen(false)}
                    />
                )}
            </AnimatePresence>

            <div
                className="fixed right-4 z-[60] flex flex-col items-end"
                style={{ bottom: 'calc(84px + env(safe-area-inset-bottom))', pointerEvents: 'none' }}
            >
                <AnimatePresence initial={false} mode="wait">
                    {open ? (
                        <motion.div
                            key="card"
                            className="pointer-events-auto overflow-hidden rounded-[26px] border shadow-2xl backdrop-blur-2xl"
                            style={{
                                width: `min(${CARD_MAX_WIDTH}px, calc(100vw - 24px))`,
                                background: surfaceBg,
                                borderColor: isDaylight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.10)',
                                color: textColor,
                                transformOrigin: '100% 100%',
                            }}
                            initial={{ opacity: 0, scale: 0.72, y: 26, x: 10, borderRadius: 28 }}
                            animate={{ opacity: 1, scale: 1, y: 0, x: 0, borderRadius: 26 }}
                            exit={{ opacity: 0, scale: 0.72, y: 26, x: 10, borderRadius: 28 }}
                            transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.9 }}
                        >
                            <motion.div
                                className="flex items-start gap-3 p-3"
                                initial="hidden"
                                animate="shown"
                                variants={{ shown: { transition: { staggerChildren: 0.04, delayChildren: 0.06 } } }}
                            >
                                <motion.button
                                    type="button"
                                    onClick={() => setOpen(false)}
                                    variants={{ hidden: { opacity: 0, y: 8 }, shown: { opacity: 1, y: 0 } }}
                                    whileTap={{ scale: 0.94 }}
                                    className="relative h-[54px] w-[54px] shrink-0 overflow-hidden rounded-2xl shadow-lg"
                                    style={{ background: isDaylight ? '#e7e2da' : 'rgba(255,255,255,0.08)' }}
                                    aria-label="收起"
                                >
                                    {coverSrc
                                        ? <img src={coverSrc} alt="" decoding="async" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
                                        : <Music size={20} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-40" />}
                                </motion.button>

                                <motion.div
                                    className="min-w-0 flex-1 pt-0.5"
                                    variants={{ hidden: { opacity: 0, y: 8 }, shown: { opacity: 1, y: 0 } }}
                                >
                                    <div className="truncate text-[15px] font-semibold leading-5">{title}</div>
                                    <div className="mt-0.5 truncate text-xs leading-4" style={{ color: subText }}>{artist}</div>
                                </motion.div>

                                <motion.div
                                    className="flex shrink-0 items-center gap-1"
                                    variants={{ hidden: { opacity: 0, y: 8 }, shown: { opacity: 1, y: 0 } }}
                                >
                                    <motion.button
                                        type="button"
                                        whileTap={{ scale: 0.9 }}
                                        onClick={() => { setOpen(false); onNavigateToPlayer(); }}
                                        className="flex h-8 w-8 items-center justify-center rounded-full"
                                        style={{ background: isDaylight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)' }}
                                        aria-label="打开播放页"
                                        title="打开播放页"
                                    >
                                        <Maximize2 size={14} />
                                    </motion.button>
                                    <motion.button
                                        type="button"
                                        whileTap={{ scale: 0.9 }}
                                        onClick={() => setOpen(false)}
                                        className="flex h-8 w-8 items-center justify-center rounded-full"
                                        style={{ background: isDaylight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)' }}
                                        aria-label="收起播放卡"
                                        title="收起"
                                    >
                                        <ChevronDown size={15} />
                                    </motion.button>
                                </motion.div>
                            </motion.div>

                            {/* 进度：两头是钟点，中间一条能拖的细线 */}
                            <motion.div
                                className="flex items-center gap-2 px-3 pb-1"
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.08, duration: 0.22 }}
                            >
                                <motion.span className="w-9 shrink-0 text-right text-[11px] tabular-nums" style={{ color: subText }}>{elapsedLabel}</motion.span>
                                <div
                                    ref={barRef}
                                    onPointerDown={handleScrubPointerDown}
                                    onPointerMove={handleScrubPointerMove}
                                    onPointerUp={handleScrubPointerUp}
                                    onPointerCancel={handleScrubPointerUp}
                                    className="relative h-6 flex-1 cursor-pointer touch-none select-none"
                                    style={{ touchAction: 'none' }}
                                >
                                    <div
                                        className="absolute left-0 right-0 top-1/2 h-1 -translate-y-1/2 overflow-hidden rounded-full"
                                        style={{ background: isDaylight ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.16)' }}
                                    >
                                        <motion.div
                                            className="h-full rounded-full"
                                            style={{ width: fillWidth, background: isDaylight ? '#1c1c1e' : 'var(--text-primary)' }}
                                        />
                                    </div>
                                    <motion.div
                                        className="pointer-events-none absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full shadow"
                                        style={{ left: fillWidth, x: '-50%', background: isDaylight ? '#1c1c1e' : 'var(--text-primary)' }}
                                        animate={{ scale: scrubbing ? 1.5 : 1 }}
                                        transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                                    />
                                </div>
                                <motion.span className="w-9 shrink-0 text-[11px] tabular-nums" style={{ color: subText }}>{remainLabel}</motion.span>
                            </motion.div>

                            <motion.div
                                className="flex items-center justify-center gap-6 px-3 pb-3 pt-1"
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.1, duration: 0.24 }}
                            >
                                <motion.button
                                    type="button"
                                    whileTap={trackNavigation?.canPrev ? { scale: 0.86 } : undefined}
                                    disabled={!trackNavigation?.canPrev || controlsDisabled}
                                    onClick={() => trackNavigation?.onPrev()}
                                    className="flex h-10 w-10 items-center justify-center rounded-full disabled:opacity-30"
                                    aria-label="上一首"
                                >
                                    <SkipBack size={18} fill="currentColor" />
                                </motion.button>
                                <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.9 }}
                                    disabled={!canTogglePlay || controlsDisabled}
                                    onClick={onTogglePlay}
                                    className="flex h-12 w-12 items-center justify-center rounded-full shadow-lg disabled:opacity-40"
                                    style={{ background: isDaylight ? '#1c1c1e' : 'var(--text-primary)', color: isDaylight ? '#fff' : 'var(--bg-color)' }}
                                    aria-label={isPlaying ? '暂停' : '播放'}
                                >
                                    {isPlaying
                                        ? <Pause size={18} fill="currentColor" />
                                        : <Play size={18} fill="currentColor" className="ml-0.5" />}
                                </motion.button>
                                <motion.button
                                    type="button"
                                    whileTap={trackNavigation?.canNext ? { scale: 0.86 } : undefined}
                                    disabled={!trackNavigation?.canNext || controlsDisabled}
                                    onClick={() => trackNavigation?.onNext()}
                                    className="flex h-10 w-10 items-center justify-center rounded-full disabled:opacity-30"
                                    aria-label="下一首"
                                >
                                    <SkipForward size={18} fill="currentColor" />
                                </motion.button>
                            </motion.div>
                        </motion.div>
                    ) : (
                        <motion.button
                            key="disc"
                            type="button"
                            onClick={() => hasSong && setOpen(true)}
                            className="pointer-events-auto relative flex items-center justify-center rounded-full border shadow-2xl backdrop-blur-xl"
                            style={{
                                width: DISC_SIZE,
                                height: DISC_SIZE,
                                background: isDaylight ? '#e7e2da' : 'rgba(255,255,255,0.08)',
                                borderColor: isDaylight ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.16)',
                            }}
                            initial={{ opacity: 0, scale: 0.6, y: 18 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.6, y: 18 }}
                            whileTap={{ scale: 0.9 }}
                            transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.9 }}
                            aria-label={hasSong ? '打开播放卡' : noTrackText}
                        >
                            <span className="absolute inset-0 overflow-hidden rounded-full">
                                {coverSrc
                                    ? <img src={coverSrc} alt="" decoding="async" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
                                    : <Music size={20} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-40" />}
                            </span>
                            {/* 在播时圈外一圈波纹：一眼能看出它还在走 */}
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
            </div>
        </>
    );
};

export default DiscPlayer;