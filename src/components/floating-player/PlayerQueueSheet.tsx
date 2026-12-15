import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { List as VirtualList } from 'react-window';
import { Heart, Music, Star, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { SongResult } from '../../types';
import { getSongArtistLabel, getSongCoverUrl } from '../../services/onlineMusic/songMetadata';
import { getPlaybackSongKey } from '../../utils/appPlaybackGuards';
import { getSizedCoverUrl } from '../../utils/coverUrl';
import { omni } from '../../services/onlineMusic/omni';
import { useOnlineProviderAccountStore } from '../../stores/useOnlineProviderAccountStore';
import { useFoliaPlaylistsStore } from '../../stores/useFoliaPlaylistsStore';
import { setFoliaSongFavorite, toggleFoliaSongFavorite } from '../../services/foliaPlaylist/foliaPlaylistService';
import { useAddToPlaylistStore } from '../../stores/useAddToPlaylistStore';
import { useAudioSettingsStore } from '../../stores/useAudioSettingsStore';
import { loopModeLabelName } from '../shared/loopModeDisplay';
import { setStatusMessage } from '../../stores/useStatusMessageStore';
import { recentPlaysOf, watchRecentPlays } from '../app/home/explore/recentPlays';
import { cacheSongForOffline, canDownloadSong } from '../../services/offlineCache';
import { glassSurface } from './GlassFlow';

// src/components/floating-player/PlayerQueueSheet.tsx
// 手机档播放卡上那颗「列表」按钮打开的播放队列：一张和播放卡同料的玻璃面板，
// 标题是「播放队列 · N 首」，中间是整条队列（封面、歌名、歌手），每一行都能点来播，
// 右边一颗 × 从队列里移除，正在唱的那一行用强调色和一颗圆点标出来。
// 队列可能很长，所以列表走 react-window，只画看得见的那几行。

const ROW_H = 64;
/** 面板最多占视口高度的比例：再高就把底下的播放条挤没了。 */
const MAX_VIEWPORT_RATIO = 0.52;

type QueueRowData = {
    queue: SongResult[];
    currentKey: string | null;
    accent: string;
    subText: string;
    isDaylight: boolean;
    labels: { remove: string; like: string; unlike: string; star: string };
    rowH: number;
    onPlay: (song: SongResult, index: number) => void;
    onRemove: (index: number) => void;
    onLike: (song: SongResult) => void;
    onStar: (song: SongResult) => void;
    likedOf: (song: SongResult) => boolean;
    labels: { remove: string; like: string; unlike: string; star: string };
};

const QueueRow = ({ index, style, queue, currentKey, accent, subText, isDaylight, labels, rowH, onPlay, onRemove, onLike, onStar, likedOf }: any) => {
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
    const liked = likedOf(song);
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
                {/* 喜欢：按下去把这一首收进「喜欢的音乐」，已经喜欢的红心是实心的 */}
                <button
                    type="button"
                    onClick={event => { event.stopPropagation(); onLike(song); }}
                    className="flex shrink-0 items-center justify-center rounded-[10px]"
                    style={{
                        width: actionSize,
                        height: actionSize,
                        background: isDaylight ? 'rgba(0,0,0,0.055)' : 'rgba(255,255,255,0.10)',
                        color: liked ? '#e0396b' : iconColor,
                        scale: 1,
                    }}
                    aria-label={liked ? labels.unlike : labels.like}
                    title={liked ? labels.unlike : labels.like}
                >
                    <Heart size={actionIcon} fill={liked ? 'currentColor' : 'none'} strokeWidth={liked ? 0 : 1.9} />
                </button>
                {/* 收藏：点开收藏到歌单（哪几张歌单、要不要新建，都在那个面板里选） */}
                <button
                    type="button"
                    onClick={event => { event.stopPropagation(); onStar(song); }}
                    className="flex shrink-0 items-center justify-center rounded-[10px]"
                    style={{
                        width: actionSize,
                        height: actionSize,
                        background: isDaylight ? 'rgba(0,0,0,0.055)' : 'rgba(255,255,255,0.10)',
                        color: iconColor,
                        scale: 1,
                    }}
                    aria-label={labels.star}
                    title={labels.star}
                >
                    <Star size={actionIcon} strokeWidth={1.9} />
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
    // 面板的两个视图：队列本身、以及「历史」（最近播放）。历史那颗药丸点一下就切过去。
    const [view, setView] = useState<'queue' | 'history'>('queue');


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
        if (!open) {
            // 收起之后回到队列：下次点开看到的是队列，不是上次停在的历史。
            setView('queue');
            return;
        }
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
        if (!open || view !== 'queue') return;
        const frame = window.requestAnimationFrame(() => scrollToCurrent('instant'));
        return () => window.cancelAnimationFrame(frame);
    }, [open, scrollToCurrent, view]);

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

    // 喜欢状态：在线歌读账号缓存（omni 那边按音源存），Folia 管的歌读「我喜欢的音乐」里的键。
    // 订阅账号表与歌单表，按一下红心这里就会重画。
    const accounts = useOnlineProviderAccountStore(state => state.accounts);
    const favoriteKeys = useFoliaPlaylistsStore(state => state.favoriteKeys);
    const likedOf = useCallback((song: SongResult) => {
        if (omni.canLikeSong(song)) return accounts && omni.isSongLiked(song);
        return favoriteKeys.has(getPlaybackSongKey(song));
    }, [accounts, favoriteKeys]);
    const onLike = useCallback((song: SongResult) => {
        if (omni.canLikeSong(song)) {
            // 平台写成了，再记一份进幻湖的「我喜欢的音乐」：播放页 / 队列里红心过的歌在幻湖里都看得到。
            void omni.toggleSongLike(song)
                .then(liked => setFoliaSongFavorite(song, liked))
                .catch(error => console.warn('[Like] Folia favorite mirror failed', error));
            return;
        }
        // 账号没有收藏能力的音源、以及本地歌：红心记在 Folia 的「我喜欢的音乐」里。
        void toggleFoliaSongFavorite(song);
    }, []);
    const onStar = useCallback((song: SongResult) => {
        useAddToPlaylistStore.getState().open([song]);
    }, []);
    const labels = useMemo(() => ({
        remove: t('queue.remove', { defaultValue: '移除' }),
        like: t('player.like', { defaultValue: '喜欢' }),
        unlike: t('player.unlike', { defaultValue: '取消喜欢' }),
        star: t('queue.addToPlaylist', { defaultValue: '收藏到歌单' }),
    }), [t]);

    // 循环：药丸上写当前模式，点一下切（关 → 列表循环 → 单曲循环 → 关）。
    const loopMode = useAudioSettingsStore(state => state.loopMode);
    const toggleLoopMode = useAudioSettingsStore(state => state.handleToggleLoopMode);
    const loopLabel = t(`player.${loopModeLabelName(loopMode)}`, {
        defaultValue: loopMode === 'one' ? '单曲循环' : loopMode === 'all' ? '列表循环' : '关闭循环',
    });

    // 正在播的那一首：下载和定位都用它。
    const currentSong = useMemo(
        () => (currentSongKey ? queue.find(song => getPlaybackSongKey(song) === currentSongKey) ?? null : null),
        [queue, currentSongKey],
    );

    // 历史：本机的最近播放按音源、按账号各记一份，取当前音源那个账号的。
    const activeProviderId = useOnlineProviderAccountStore(state => state.activeProviderId);
    const historyAccountId = accounts?.[activeProviderId]?.user?.id;
    const readHistory = useCallback(
        () => (historyAccountId ? recentPlaysOf(activeProviderId, String(historyAccountId)) : []),
        [activeProviderId, historyAccountId],
    );
    const history = useSyncExternalStore(watchRecentPlays, readHistory, readHistory);

    const onDownload = useCallback(() => {
        if (!currentSong) {
            setStatusMessage({ type: 'error', text: t('queue.downloadNothing', { defaultValue: '没有正在播放的歌' }), nonce: Date.now() });
            return;
        }
        if (!canDownloadSong(currentSong)) {
            setStatusMessage({ type: 'error', text: t('queue.downloadOnlineOnly', { defaultValue: '只有在线歌曲可以下载' }), nonce: Date.now() });
            return;
        }
        setStatusMessage({ type: 'success', text: t('queue.downloading', { defaultValue: '正在下载…' }), nonce: Date.now() });
        void cacheSongForOffline(currentSong).then(result => {
            if (result === 'cached') {
                setStatusMessage({ type: 'success', text: t('queue.downloaded', { defaultValue: '已下载到本地，断网也能听' }), nonce: Date.now() });
                return;
            }
            if (result === 'already') {
                setStatusMessage({ type: 'success', text: t('queue.downloadAlready', { defaultValue: '这首歌已经在本地了' }), nonce: Date.now() });
                return;
            }
            setStatusMessage({ type: 'error', text: t('queue.downloadFailed', { defaultValue: '下载失败，检查网络后重试' }), nonce: Date.now() });
        });
    }, [currentSong, t]);

    const onLocate = useCallback(() => {
        // 在历史视图里点定位：先回到队列，再把正在唱的那一行滚到中间。
        setView('queue');
        window.requestAnimationFrame(() => window.requestAnimationFrame(() => scrollToCurrent('smooth')));
    }, [scrollToCurrent]);

    const rowProps = useMemo<QueueRowData>(() => ({
        queue,
        currentKey: currentSongKey,
        accent,
        subText: isDaylight ? 'rgba(20,20,20,0.56)' : 'var(--text-secondary)',
        isDaylight,
        labels,
        rowH: rowHeight,
        onPlay,
        onRemove,
        onLike,
        onStar,
        likedOf,
    }), [queue, currentSongKey, accent, isDaylight, labels, rowHeight, onPlay, onRemove, onLike, onStar, likedOf]);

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
                                {view === 'queue'
                                    ? t('queue.title', { defaultValue: '播放队列' })
                                    : t('queue.historyTitle', { defaultValue: '播放历史' })}
                                <span className="ml-1.5 text-[12px] font-normal tabular-nums" style={{ color: subText }}>
                                    {view === 'queue' ? queue.length : history.length}
                                </span>
                            </div>
                            {/* 四个小药丸：历史、下载、循环（写当前模式）、定位。摆标题和 × 中间那块空地上。 */}
                            <div className="flex min-w-0 flex-1 items-center justify-end gap-1 overflow-hidden">
                                {[
                                    {
                                        id: 'history',
                                        label: t('queue.history', { defaultValue: '历史' }),
                                        active: view === 'history',
                                        run: () => setView(current => (current === 'history' ? 'queue' : 'history')),
                                    },
                                    {
                                        id: 'download',
                                        label: t('queue.download', { defaultValue: '下载' }),
                                        active: false,
                                        run: onDownload,
                                    },
                                    {
                                        id: 'loop',
                                        label: loopLabel,
                                        active: loopMode !== 'off',
                                        run: () => toggleLoopMode(),
                                    },
                                    {
                                        id: 'locate',
                                        label: t('queue.locate', { defaultValue: '定位' }),
                                        active: false,
                                        run: onLocate,
                                    },
                                ].map(pill => (
                                    <button
                                        key={pill.id}
                                        type="button"
                                        data-queue-pill={pill.id}
                                        onClick={pill.run}
                                        className={`shrink-0 whitespace-nowrap rounded-full transition-colors ${
                                            wide ? 'px-1.5 py-[2px] text-[10px] leading-4' : 'px-2 py-[3px] text-[11px] leading-4'
                                        }`}
                                        style={{
                                            background: pill.active
                                                ? (isDaylight ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.18)')
                                                : softFill,
                                            color: pill.active ? accent : subText,
                                            scale: 1,
                                        }}
                                        aria-pressed={pill.id === 'history' ? view === 'history' : undefined}
                                    >
                                        {pill.label}
                                    </button>
                                ))}
                            </div>
                            <motion.button
                                type="button"
                                whileTap={{ scale: 0.9 }}
                                onClick={onClose}
                                className={`flex shrink-0 items-center justify-center rounded-full ${wide ? 'h-7 w-7' : 'h-8 w-8'}`}
                                style={{ background: softFill }}
                                aria-label={t('ui.close', { defaultValue: '关闭' })}
                                title={t('ui.close', { defaultValue: '关闭' })}
                            >
                                <X size={wide ? 14 : 16} />
                            </motion.button>
                        </div>

                        {view === 'history' ? (
                            <div
                                className="hh-queue-scroll px-2"
                                style={{
                                    maxHeight: listHeight,
                                    overflowY: 'auto',
                                    maskImage: 'linear-gradient(to bottom, transparent 0, #000 10px, #000 calc(100% - 8px), transparent 100%)',
                                    WebkitMaskImage: 'linear-gradient(to bottom, transparent 0, #000 10px, #000 calc(100% - 8px), transparent 100%)',
                                }}
                            >
                                {history.length === 0 ? (
                                    <div className="flex h-24 items-center justify-center px-4 text-center text-[13px]" style={{ color: subText }}>
                                        {t('queue.historyEmpty', { defaultValue: '这个音源还没有最近播放' })}
                                    </div>
                                ) : history.slice(0, 80).map(song => {
                                    const cover = getSongCoverUrl(song);
                                    return (
                                        <button
                                            key={getPlaybackSongKey(song)}
                                            type="button"
                                            onClick={() => onPlay(song, -1)}
                                            className="flex w-full items-center gap-2 rounded-2xl px-2 text-left"
                                            style={{ height: rowHeight - 4, scale: 1 }}
                                        >
                                            <span
                                                className="relative shrink-0 overflow-hidden rounded-xl"
                                                style={{
                                                    width: rowHeight <= 56 ? 32 : 38,
                                                    height: rowHeight <= 56 ? 32 : 38,
                                                    background: isDaylight ? '#e7e2da' : 'rgba(255,255,255,0.10)',
                                                }}
                                            >
                                                {cover ? (
                                                    <img
                                                        src={getSizedCoverUrl(cover, 96)}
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
                                            <div className="min-w-0 flex-1">
                                                <div className="truncate text-[15px] font-medium leading-[20px]" style={{ color: textColor }}>
                                                    {song.name}
                                                </div>
                                                <div className="mt-0.5 truncate text-[12px] leading-4" style={{ color: subText }}>
                                                    {getSongArtistLabel(song) || '\u00A0'}
                                                </div>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        ) : (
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
                        )}
                    </div>
                </motion.div>
            )}
            </AnimatePresence>
        </>,
        document.body,
    );
};

export default PlayerQueueSheet;