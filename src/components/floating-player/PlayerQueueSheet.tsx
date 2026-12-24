import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { List as VirtualList } from 'react-window';
import { Music, Plus, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SheetLayerContext } from '../shared/Sheet';
import type { SongResult } from '../../types';
import { getSongArtistLabel, getSongCoverUrl } from '../../services/onlineMusic/songMetadata';
import { getPlaybackSongKey } from '../../utils/appPlaybackGuards';
import { getSizedCoverUrl } from '../../utils/coverUrl';
import { useAddToPlaylistStore } from '../../stores/useAddToPlaylistStore';
import { useAudioSettingsStore } from '../../stores/useAudioSettingsStore';
import { usePlaybackStore } from '../../stores/usePlaybackStore';
import { glassSurface } from './GlassFlow';
import { setStatusMessage } from '../../stores/useStatusMessageStore';
import { haptic } from '../../utils/haptics';

// src/components/floating-player/PlayerQueueSheet.tsx
// 手机档播放卡上那颗「列表」按钮打开的播放队列：一张和播放卡同料的玻璃面板，
// 标题是「播放队列 · N 首」，中间是整条队列（封面、歌名、歌手），每一行都能点来播，
// 右边一颗 × 从队列里移除，正在唱的那一行用强调色和一颗圆点标出来。
// 队列可能很长，所以列表走 react-window，只画看得见的那几行。

const ROW_H = 64;
/** 循环药丸的四格：循环模式 / 单曲循环 / 列表循环 / 随机播放。 */
type QueueLoopPill = 'loop' | 'one' | 'all' | 'shuffle';
const LOOP_PILL_ORDER: QueueLoopPill[] = ['loop', 'one', 'all', 'shuffle'];
/** 进入随机前的原始队列顺序（按歌曲 key）。离开随机时据此还原；模块级，面板关闭再开也不丢。 */
let shuffleOriginalKeys: string[] | null = null;
/** 面板最多占视口高度的比例：再高就把底下的播放条挤没了。 */
const MAX_VIEWPORT_RATIO = 0.52;

type QueueRowData = {
    queue: SongResult[];
    currentKey: string | null;
    accent: string;
    subText: string;
    isDaylight: boolean;
    labels: { remove: string; addToPlaylist: string };
    rowH: number;
    onPlay: (song: SongResult, index: number) => void;
    onRemove: (index: number) => void;
    onAddToPlaylist: (song: SongResult) => void;
};

const QueueRow = ({ index, style, queue, currentKey, accent, subText, isDaylight, labels, rowH, onPlay, onRemove, onAddToPlaylist }: any) => {
    const song = queue[index] as SongResult | undefined;
    if (!song) return null;
    const key = getPlaybackSongKey(song);
    const isCurrent = key === currentKey;
    const artist = getSongArtistLabel(song);
    const rawCover = getSongCoverUrl(song);
    const cover = rawCover ? getSizedCoverUrl(rawCover, 96) : null;
    const coverSize = rowH <= 56 ? 32 : 38;
    // 两颗动作按钮跟着行高缩：横屏窄条给 26，竖屏 30，图标再小一号
    const actionSize = rowH <= 56 ? 26 : 30;
    const actionIcon = rowH <= 56 ? 14 : 15;
    const iconColor = isDaylight ? 'rgba(20,20,20,0.5)' : 'var(--text-secondary)';
    // 正在唱的那一行：拿强调色兑一成底，标题和圆点也用强调色（照主人给的那张样子）。
    const accentFill = /^#[0-9a-f]{6}$/i.test(accent) ? `${accent}1f` : (isDaylight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.10)');

    return (
        <div style={style} className="px-2">
            {/* 横屏那一窄条矮一档（56），竖屏照旧 64。
                按压反馈挂在整行上：封面、歌名、艺人、右边那颗 × 一起缩，不再只有文字在动。 */}
            <motion.div
                role="option"
                aria-selected={isCurrent}
                onClick={() => onPlay(song, index)}
                whileTap={{ scale: 0.97 }}
                transition={{ type: 'spring', stiffness: 520, damping: 32, mass: 0.6 }}
                className="flex items-center gap-2 rounded-2xl px-2 transition-colors"
                style={{ height: rowH - 4, ...(isCurrent ? { background: accentFill } : null) }}
            >
                {/* 正在播放的那一行左边亮一颗圆点 */}
                <span className="flex w-2 shrink-0 justify-center">
                    {isCurrent && <span className="h-1.5 w-1.5 rounded-full" style={{ background: accent }} />}
                </span>
                {/* 封面顶掉原来的序号：这一行是哪一首，看脸比看数字快 */}
                <span
                    className="relative shrink-0 overflow-hidden rounded-xl"
                    style={{
                        width: coverSize,
                        height: coverSize,
                        background: isDaylight ? '#e7e2da' : 'rgba(255,255,255,0.10)',
                    }}
                >
                    {cover ? (
                        <img
                            src={cover}
                            alt=""
                            decoding="async"
                            draggable={false}
                            loading="lazy"
                            className="absolute inset-0 h-full w-full object-cover"
                            onError={event => { event.currentTarget.style.visibility = 'hidden'; }}
                        />
                    ) : (
                        <Music size={15} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-40" />
                    )}
                </span>
                <div className="min-w-0 flex-1 text-left">
                    <div
                        className="truncate text-[15px] font-medium leading-[20px]"
                        style={{ color: isCurrent ? accent : undefined }}
                    >
                        {song.name}
                    </div>
                    <div className="mt-0.5 truncate text-[12px] leading-4" style={{ color: subText }}>
                        {artist || '\u00A0'}
                    </div>
                </div>
                {/* 添加到歌单：点开就是「加到哪张歌单」那个面板，和原来星星的位置一样 */}
                <button
                    type="button"
                    onClick={event => { event.stopPropagation(); onAddToPlaylist(song); }}
                    className="flex shrink-0 items-center justify-center rounded-full transition-transform active:scale-90"
                    style={{
                        width: actionSize,
                        height: actionSize,
                        background: isDaylight ? 'rgba(0,0,0,0.055)' : 'rgba(255,255,255,0.10)',
                        color: iconColor,
                        scale: 1,
                    }}
                    aria-label={labels.addToPlaylist}
                    title={labels.addToPlaylist}
                >
                    <Plus size={actionIcon + 2} strokeWidth={2} />
                </button>
                <button
                    type="button"
                    disabled={isCurrent}
                    onClick={event => { event.stopPropagation(); onRemove(index); }}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full disabled:opacity-25"
                    style={{ color: iconColor, scale: 1 }}
                    aria-label={labels.remove}
                    title={labels.remove}
                >
                    <X size={17} />
                </button>
            </motion.div>
        </div>
    );
};

// 定位那颗图标：一圈细线，上下左右各一道向内的短齿，照主人给的那张图画的。
const LocateCross = ({ size = 15 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden>
        <circle cx="12" cy="12" r="8.2" />
        <path d="M12 3.8v3.4M12 16.8v3.4M3.8 12h3.4M16.8 12h3.4" />
    </svg>
);

// 面板列表不要滚动条（Chrome/WebView 与 Firefox 各一套写法）
const QUEUE_SCROLL_CSS = `
.hh-queue-scroll, .hh-queue-scroll * { scrollbar-width: none; -ms-overflow-style: none; }
.hh-queue-scroll::-webkit-scrollbar, .hh-queue-scroll *::-webkit-scrollbar { width: 0; height: 0; display: none; }
`;

export type PlayerQueueSheetProps = {
    open: boolean;
    onClose: () => void;
    queue: SongResult[];
    currentSongKey: string | null;
    isDaylight: boolean;
    accent: string;
    /** 面板底边离视口底的距离（把播放卡的高度让出来）。 */
    bottomPx: number;
    /** 横屏：面板收成一窄条，摆在播放卡左边那块空地上，不再整幅铺开。 */
    landscape?: boolean;
    /** 卡片在中间（「播放条居中展开」开着）：横屏也只能叠在它上方，不能和它抢同一块地。 */
    stackAboveCard?: boolean;
    /** 横屏时播放卡占掉的宽度：面板靠到卡片边上，中间不留一条空缝。 */
    reservedRightPx?: number;
    /** 播放卡在哪一侧：面板永远站在它的对面，卡片挪到左边时面板就贴右边。 */
    cardSide?: 'left' | 'right';
    onPlay: (song: SongResult, index: number) => void;
    onRemove: (index: number) => void;
};

const PlayerQueueSheet: React.FC<PlayerQueueSheetProps> = ({
    open,
    onClose,
    queue,
    currentSongKey,
    isDaylight,
    accent,
    bottomPx,
    landscape = false,
    stackAboveCard = false,
    reservedRightPx = 0,
    cardSide = 'right',
    onPlay,
    onRemove,
}) => {
    const { t } = useTranslation();
    // 队列和「收藏到歌单」这类对话框必须在同一个层叠上下文里：
    // 对话框 z-200、队列 z-74。以前队列直接挂 document.body，而应用根节点是
    // fixed 定位、自己形成层叠上下文，结果对话框整个被压在队列下面。
    const sheetLayer = useContext(SheetLayerContext);
    const [viewport, setViewport] = React.useState(() => ({
        width: typeof window === 'undefined' ? 400 : window.innerWidth,
        height: typeof window === 'undefined' ? 800 : window.innerHeight,
    }));
    const listRef = useRef<any>(null);
    // 横屏一律走窄条：宽高比一翻过来就换排版，不指望别的组件替我们判断。
    const wide = landscape || viewport.width > viewport.height;
    // 卡片居中展开时左边那块地正好压着它，横屏也还是照竖屏那样叠在卡片上方。
    const narrow = wide && !stackAboveCard;
    const rowHeight = wide ? 56 : ROW_H;


    useEffect(() => {
        const sync = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
        window.addEventListener('resize', sync);
        window.addEventListener('orientationchange', sync);
        return () => {
            window.removeEventListener('resize', sync);
            window.removeEventListener('orientationchange', sync);
        };
    }, []);

    // Esc 收起：和播放卡自己的 Esc 一致，先收最上面这一层。
    useEffect(() => {
        if (!open) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    // 打开时把正在唱的那一首滚到中间。
    const scrollToCurrent = useCallback((behavior: 'instant' | 'smooth' = 'instant') => {
        const currentIndex = currentSongKey
            ? queue.findIndex(song => getPlaybackSongKey(song) === currentSongKey)
            : -1;
        if (currentIndex < 0) return;
        const list = listRef.current;
        if (list && typeof list.scrollToRow === 'function') {
            // 横屏那一窄条只露四五行，硬把人往中间怼会切出半截行；让它贴到最近的整行。
            list.scrollToRow({ index: currentIndex, align: narrow ? 'auto' : 'center', behavior });
        }
    }, [currentSongKey, queue, narrow]);

    useEffect(() => {
        if (!open) return;
        const frame = window.requestAnimationFrame(() => scrollToCurrent('instant'));
        return () => window.cancelAnimationFrame(frame);
    }, [open, scrollToCurrent]);

    // 横屏：面板站在播放卡左边那块空地上（不放上面），能用的高度就是屏幕上边到下面留白这一段。
    const sheetBottom = narrow ? 12 : bottomPx;
    const availableAbove = Math.max(viewport.height - sheetBottom - 70, 120);
    const listHeight = useMemo(() => {
        const cap = narrow
            ? Math.min(availableAbove, Math.round(viewport.height * 0.74))
            : Math.min(availableAbove, Math.max(viewport.height * MAX_VIEWPORT_RATIO, 200));
        // 只露整行：半截行挂在面板底边最难看出是能滚的。
        const rows = Math.max(Math.floor((cap - 8) / rowHeight), 1);
        return Math.max(Math.min(queue.length, rows) * rowHeight, 60);
    }, [queue.length, viewport.height, availableAbove, narrow, rowHeight]);

    // 横屏那一窄条：右边贴着播放卡（让出 20px），左边至少留 12px，别在屏幕中间留一条空缝。
    const landscapeWidth = Math.max(
        Math.min(
            Math.round(viewport.width * 0.46),
            460,
            viewport.width - reservedRightPx - 12,
        ),
        240,
    );

    // 队列里只留两件事：加进歌单（＋）和从队列移除（×）。喜欢/取消喜欢在播放页做。
    const onAddToPlaylist = useCallback((song: SongResult) => {
        haptic('light');
        useAddToPlaylistStore.getState().open([song]);
    }, []);
    const handleRowPlay = useCallback((song: SongResult, index: number) => {
        haptic('light');
        onPlay(song, index);
    }, [onPlay]);
    const handleRowRemove = useCallback((index: number) => {
        haptic('medium');
        onRemove(index);
    }, [onRemove]);
    const labels = useMemo(() => ({
        remove: t('queue.remove', { defaultValue: '移除' }),
        addToPlaylist: t('queue.addToPlaylist', { defaultValue: '添加到歌单' }),
    }), [t]);

    // 循环那颗药丸：按主人给的顺序转一圈 —— 循环模式 → 单曲循环 → 列表循环 → 随机播放 → 循环模式。
    // 前三种落到播放器自己的 loopMode；「随机播放」是把队列洗一遍再挂列表循环，标签停在这一格。
    const loopMode = useAudioSettingsStore(state => state.loopMode);
    const setLoopMode = useAudioSettingsStore(state => state.handleSetLoopMode);
    const [loopPill, setLoopPill] = useState<QueueLoopPill>(() => (
        loopMode === 'one' ? 'one' : loopMode === 'all' ? 'all' : 'loop'
    ));
    // 别处（播放页那颗循环键）改了模式时跟着走，别让药丸写着和实际不一样的话。
    useEffect(() => {
        setLoopPill(prev => {
            if (prev === 'shuffle') return prev;
            if (loopMode === 'one') return 'one';
            if (loopMode === 'all') return 'all';
            return 'loop';
        });
    }, [loopMode]);

    const shuffleQueueHere = useCallback(() => {
        const { playQueue, currentSong: playingSong, setPlayQueue, isFmMode } = usePlaybackStore.getState();
        if (isFmMode || playQueue.length < 2) return;
        // 进随机前先记下原始顺序，关掉随机时原样还原（期间增删的歌按 key 合并）。
        shuffleOriginalKeys = playQueue.map(song => getPlaybackSongKey(song));
        const playingKey = playingSong ? getPlaybackSongKey(playingSong) : null;
        const pinned = playingKey ? playQueue.find(song => getPlaybackSongKey(song) === playingKey) ?? null : null;
        const rest = playingKey ? playQueue.filter(song => getPlaybackSongKey(song) !== playingKey) : [...playQueue];
        for (let index = rest.length - 1; index > 0; index -= 1) {
            const pick = Math.floor(Math.random() * (index + 1));
            [rest[index], rest[pick]] = [rest[pick], rest[index]];
        }
        setPlayQueue(pinned ? [pinned, ...rest] : rest);
    }, []);

    // 离开随机：按进随机前的顺序还原。删掉的歌自动跳过，随机期间新加的歌追加到队尾，
    // 正在播放的那首仍在队列里，播放不中断。
    const restoreOriginalOrder = useCallback(() => {
        const originalKeys = shuffleOriginalKeys;
        if (!originalKeys) return;
        shuffleOriginalKeys = null;
        const { playQueue, setPlayQueue } = usePlaybackStore.getState();
        const byKey = new Map<string, SongResult>();
        for (const song of playQueue) byKey.set(getPlaybackSongKey(song), song);
        const restored: SongResult[] = [];
        const seen = new Set<string>();
        for (const key of originalKeys) {
            const song = byKey.get(key);
            if (song) {
                restored.push(song);
                seen.add(key);
            }
        }
        for (const song of playQueue) {
            const key = getPlaybackSongKey(song);
            if (!seen.has(key)) restored.push(song);
        }
        setPlayQueue(restored);
    }, []);

    const cycleLoopPill = useCallback(() => {
        const next = LOOP_PILL_ORDER[(LOOP_PILL_ORDER.indexOf(loopPill) + 1) % LOOP_PILL_ORDER.length];
        const wasShuffle = loopPill === 'shuffle';
        haptic('light');
        setLoopPill(next);
        if (next === 'shuffle') {
            setLoopMode('all');
            shuffleQueueHere();
            // 随机只是把 loopMode 设成 all，模式值没变时 handleSetLoopMode 不会弹提示，这里显式弹。
            setStatusMessage({
                type: 'success',
                text: t('queue.shufflePlay', { defaultValue: '随机播放' }),
                nonce: Date.now(),
            });
            return;
        }
        if (wasShuffle) restoreOriginalOrder();
        setLoopMode(next === 'one' ? 'one' : next === 'all' ? 'all' : 'off');
    }, [loopPill, setLoopMode, shuffleQueueHere, restoreOriginalOrder, t]);

    const onLocate = useCallback(() => {
        haptic('light');
        // 把正在唱的那一行滚到中间。
        window.requestAnimationFrame(() => window.requestAnimationFrame(() => scrollToCurrent('smooth')));
    }, [scrollToCurrent]);

    const loopPillLabel = loopPill === 'one'
        ? t('player.loopOne', { defaultValue: '单曲循环' })
        : loopPill === 'all'
            ? t('player.loopAll', { defaultValue: '列表循环' })
            : loopPill === 'shuffle'
                ? t('queue.shufflePlay', { defaultValue: '随机播放' })
                : t('queue.loopMode', { defaultValue: '循环模式' });

    const rowProps = useMemo<QueueRowData>(() => ({
        queue,
        currentKey: currentSongKey,
        accent,
        subText: isDaylight ? 'rgba(20,20,20,0.56)' : 'var(--text-secondary)',
        isDaylight,
        labels,
        rowH: rowHeight,
        onPlay: handleRowPlay,
        onRemove: handleRowRemove,
        onAddToPlaylist,
    }), [queue, currentSongKey, accent, isDaylight, labels, rowHeight, handleRowPlay, handleRowRemove, onAddToPlaylist]);

    const rowComponent = useCallback((props: any) => <QueueRow {...props} />, []);

    if (typeof document === 'undefined') return null;

    const textColor = isDaylight ? '#141414' : 'var(--text-primary)';
    const subText = rowProps.subText;
    const hairline = isDaylight ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.12)';
    const softFill = isDaylight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.10)';
    // 底料直接从 GlassFlow 拿：和播放卡是同一份定义，改一处两边一起变。
    const glass = glassSurface(isDaylight);

    return createPortal(
        <>
            {/* 滚动条按主人要求藏掉：那条灰杠挂在面板右边太难看了。
                放在 AnimatePresence 外面，只在播放器挂载时插一次，开合面板不再重算样式。 */}
            <style>{QUEUE_SCROLL_CSS}</style>
            <AnimatePresence>
            {open && (
                <motion.div
                    key="player-queue-sheet"
                    data-folia-keyboard-window="true"
                    className={`pointer-events-auto fixed z-[74] overflow-hidden border shadow-2xl ${
                        narrow ? 'rounded-[20px]' : 'inset-x-3 rounded-[24px]'
                    }`}
                    style={{
                        ...glass,
                        willChange: 'opacity',
                        transform: 'translateZ(0)',
                        borderColor: hairline,
                        color: textColor,
                        bottom: `calc(${sheetBottom}px + env(safe-area-inset-bottom))`,
                        ...(narrow
                            ? {
                                width: landscapeWidth,
                                ...(cardSide === 'left'
                                    ? { left: reservedRightPx, right: 'auto' }
                                    : { right: reservedRightPx, left: 'auto' }),
                            }
                            : null),
                    }}
                    /* 只做淡入淡出：这块面板带 backdrop-filter，只要出现位移或缩放，
                       每一帧都得重算整片模糊，安卓上看着就是在抽搐。不动位置、不用 spring。 */
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.18, ease: 'easeOut' }}
                    role="dialog"
                    aria-label={t('queue.title', { defaultValue: '播放队列' })}
                >
                    <div className="relative z-[1]">
                        <div className={`flex items-center gap-1.5 ${wide ? 'px-3 pb-1 pt-2' : 'px-4 pb-1.5 pt-3'}`}>
                            <div className={`min-w-0 shrink-0 truncate font-semibold ${wide ? 'text-[14px]' : 'text-[15px]'}`}>
                                {t('queue.title', { defaultValue: '播放队列' })}
                                <span className="ml-1.5 text-[12px] font-normal tabular-nums" style={{ color: subText }}>
                                    {queue.length}
                                </span>
                            </div>
                            {/* 只剩两颗：循环模式（写当前那一格）、定位（一颗准星图标）。历史和下载按主人要求删干净了。 */}
                            <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 overflow-hidden">
                                <motion.button
                                    type="button"
                                    data-queue-pill="loop"
                                    onClick={cycleLoopPill}
                                    whileTap={{ scale: 0.88 }}
                                    animate={{ scale: 1 }}
                                    transition={{ type: 'spring', stiffness: 520, damping: 26, mass: 0.6 }}
                                    className={`flex shrink-0 items-center justify-center overflow-hidden whitespace-nowrap rounded-full transition-colors ${
                                        wide ? 'h-6 px-1.5 text-[10px]' : 'h-7 px-2 text-[11px]'
                                    }`}
                                    style={{
                                        background: loopPill === 'loop'
                                            ? softFill
                                            : (isDaylight ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.18)'),
                                        color: loopPill === 'loop' ? subText : accent,
                                    }}
                                    aria-label={loopPillLabel}
                                    title={loopPillLabel}
                                >
                                    {/* 换格时字从下面顶上来，点一下就有回应 */}
                                    <AnimatePresence mode="popLayout" initial={false}>
                                        <motion.span
                                            key={loopPill}
                                            initial={{ opacity: 0, y: 6 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, y: -6 }}
                                            transition={{ duration: 0.14, ease: 'easeOut' }}
                                            className="inline-block leading-4"
                                        >
                                            {loopPillLabel}
                                        </motion.span>
                                    </AnimatePresence>
                                </motion.button>
                                <motion.button
                                    type="button"
                                    data-queue-pill="locate"
                                    onClick={onLocate}
                                    whileTap={{ scale: 0.88 }}
                                    transition={{ type: 'spring', stiffness: 520, damping: 26, mass: 0.6 }}
                                    className={`flex shrink-0 items-center justify-center rounded-full transition-colors ${
                                        wide ? 'h-6 w-6' : 'h-7 w-7'
                                    }`}
                                    style={{ background: softFill, color: '#e8622a' }}
                                    aria-label={t('queue.locate', { defaultValue: '定位' })}
                                    title={t('queue.locate', { defaultValue: '定位' })}
                                >
                                    <LocateCross size={wide ? 13 : 15} />
                                </motion.button>
                            </div>
                            <motion.button
                                type="button"
                                whileTap={{ scale: 0.9 }}
                                onClick={() => { haptic('light'); onClose(); }}
                                className={`flex shrink-0 items-center justify-center rounded-full ${wide ? 'h-7 w-7' : 'h-8 w-8'}`}
                                style={{ background: softFill }}
                                aria-label={t('ui.close', { defaultValue: '关闭' })}
                                title={t('ui.close', { defaultValue: '关闭' })}
                            >
                                <X size={wide ? 14 : 16} />
                            </motion.button>
                        </div>

                        <div
                            className={`hh-queue-scroll px-1 ${wide ? 'pb-1.5' : 'pb-2'}`}
                            style={{ maskImage: 'linear-gradient(to bottom, transparent 0, #000 10px, #000 calc(100% - 8px), transparent 100%)', WebkitMaskImage: 'linear-gradient(to bottom, transparent 0, #000 10px, #000 calc(100% - 8px), transparent 100%)' }}
                        >
                            {queue.length === 0 ? (
                                <div className="flex h-24 items-center justify-center text-[13px]" style={{ color: subText }}>
                                    {t('queue.empty', { defaultValue: '播放列表为空' })}
                                </div>
                            ) : (
                                <VirtualList
                                    listRef={listRef}
                                    style={{ height: listHeight, width: '100%' }}
                                    rowCount={queue.length}
                                    rowHeight={rowHeight}
                                    rowProps={rowProps}
                                    rowComponent={rowComponent}
                                    className="overflow-x-hidden"
                                />
                            )}
                        </div>
                    </div>
                </motion.div>
            )}
            </AnimatePresence>
        </>,
        sheetLayer ?? document.body,
    );
};

export default PlayerQueueSheet;