import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { List as VirtualList } from 'react-window';
import { ListPlus, Music, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { SongResult } from '../../types';
import { getSongArtistLabel, getSongCoverUrl } from '../../services/onlineMusic/songMetadata';
import { getPlaybackSongKey } from '../../utils/appPlaybackGuards';
import { getSizedCoverUrl } from '../../utils/coverUrl';

// src/components/floating-player/PlayerQueueSheet.tsx
// 手机档播放卡上那颗「列表」按钮打开的播放队列：一张浮在播放条上方的玻璃面板，
// 标题是「播放队列 · N 首」，中间是整条队列（序号、歌名、歌手），每一行都能点来播，
// 右边两颗是「下一首播放」和「移除」，正在唱的那一行用强调色和一颗圆点标出来。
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
    labels: { playNext: string; remove: string };
    rowH: number;
    onPlay: (song: SongResult, index: number) => void;
    onPlayNext: (index: number) => void;
    onRemove: (index: number) => void;
};

const QueueRow = ({ index, style, queue, currentKey, accent, subText, isDaylight, labels, rowH, onPlay, onPlayNext, onRemove }: any) => {
    const song = queue[index] as SongResult | undefined;
    if (!song) return null;
    const key = getPlaybackSongKey(song);
    const isCurrent = key === currentKey;
    const artist = getSongArtistLabel(song);
    const rawCover = getSongCoverUrl(song);
    const cover = rawCover ? getSizedCoverUrl(rawCover, 96) : null;
    const coverSize = rowH <= 56 ? 32 : 38;
    const iconColor = isDaylight ? 'rgba(20,20,20,0.5)' : 'var(--text-secondary)';
    // 正在唱的那一行：拿强调色兑一成底，标题和圆点也用强调色（照主人给的那张样子）。
    const accentFill = /^#[0-9a-f]{6}$/i.test(accent) ? `${accent}1f` : (isDaylight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.10)');

    return (
        <div style={style} className="px-2">
            {/* 横屏那一窄条矮一档（56），竖屏照旧 64 */}
            <div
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
                <button
                    type="button"
                    onClick={() => onPlay(song, index)}
                    className="min-w-0 flex-1 text-left"
                    aria-current={isCurrent ? 'true' : undefined}
                >
                    <div
                        className="truncate text-[15px] font-medium leading-[20px]"
                        style={{ color: isCurrent ? accent : undefined }}
                    >
                        {song.name}
                    </div>
                    <div className="mt-0.5 truncate text-[12px] leading-4" style={{ color: subText }}>
                        {artist || '\u00A0'}
                    </div>
                </button>
                {!isCurrent && (
                    <button
                        type="button"
                        onClick={() => onPlayNext(index)}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                        style={{ color: iconColor }}
                        aria-label={labels.playNext}
                        title={labels.playNext}
                    >
                        <ListPlus size={16} />
                    </button>
                )}
                <button
                    type="button"
                    disabled={isCurrent}
                    onClick={() => onRemove(index)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full disabled:opacity-25"
                    style={{ color: iconColor }}
                    aria-label={labels.remove}
                    title={labels.remove}
                >
                    <X size={17} />
                </button>
            </div>
        </div>
    );
};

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
    /** 横屏时右边被播放卡占掉的宽度：面板靠到卡片边上，中间不留一条空缝。 */
    reservedRightPx?: number;
    onPlay: (song: SongResult, index: number) => void;
    onPlayNext: (index: number) => void;
    onRemove: (index: number) => void;
};

// 面板里那层「水」：一团白雾慢慢漂、一片强调色涟漪反向荡、一道扫光横着掠过。
// 全是 transform/opacity 动画，走合成层，不给滚动列表添负担；系统关掉动效就整层静止。
const QUEUE_FLOW_CSS = `
@keyframes hhQueueDrift {
    0% { transform: translate3d(-12%, -8%, 0) scale(1) rotate(0deg); }
    50% { transform: translate3d(14%, 10%, 0) scale(1.16) rotate(6deg); }
    100% { transform: translate3d(-12%, -8%, 0) scale(1) rotate(0deg); }
}
@keyframes hhQueueRipple {
    0% { transform: translate3d(12%, 12%, 0) scale(0.88); opacity: 0.26; }
    50% { transform: translate3d(-14%, -12%, 0) scale(1.24); opacity: 0.46; }
    100% { transform: translate3d(12%, 12%, 0) scale(0.88); opacity: 0.26; }
}
@keyframes hhQueueSheen {
    0%, 12% { transform: translate3d(-130%, 0, 0) rotate(10deg); }
    62%, 100% { transform: translate3d(130%, 0, 0) rotate(10deg); }
}
@keyframes hhQueueWave {
    0% { background-position: 220% 0; }
    100% { background-position: -80% 0; }
}
@media (prefers-reduced-motion: reduce) {
    .hh-queue-flow { animation: none !important; }
}
`;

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
    onPlay,
    onPlayNext,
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
    useEffect(() => {
        if (!open) return;
        const currentIndex = currentSongKey
            ? queue.findIndex(song => getPlaybackSongKey(song) === currentSongKey)
            : -1;
        if (currentIndex < 0) return;
        const frame = window.requestAnimationFrame(() => {
            const list = listRef.current;
            if (list && typeof list.scrollToRow === 'function') {
                // 横屏那一窄条只露四五行，硬把人往中间怼会切出半截行；让它贴到最近的整行。
                list.scrollToRow({ index: currentIndex, align: narrow ? 'auto' : 'center', behavior: 'instant' });
            }
        });
        return () => window.cancelAnimationFrame(frame);
    }, [open, currentSongKey, queue, narrow]);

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

    const labels = useMemo(() => ({
        playNext: t('queue.playNext', { defaultValue: '下一首播放' }),
        remove: t('queue.remove', { defaultValue: '移除' }),
    }), [t]);

    const rowProps = useMemo<QueueRowData>(() => ({
        queue,
        currentKey: currentSongKey,
        accent,
        subText: isDaylight ? 'rgba(20,20,20,0.56)' : 'var(--text-secondary)',
        isDaylight,
        labels,
        rowH: rowHeight,
        onPlay,
        onPlayNext,
        onRemove,
    }), [queue, currentSongKey, accent, isDaylight, labels, rowHeight, onPlay, onPlayNext, onRemove]);

    const rowComponent = useCallback((props: any) => <QueueRow {...props} />, []);

    if (typeof document === 'undefined') return null;

    const textColor = isDaylight ? '#141414' : 'var(--text-primary)';
    const subText = rowProps.subText;
    const hairline = isDaylight ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.12)';
    const softFill = isDaylight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.10)';
    // 和右边那张播放卡同一套磨砂：半透明底 + blur 32 + saturate，透出来的底色也一致。
    const glass: React.CSSProperties = isDaylight
        ? { background: 'rgba(255,255,255,0.38)', backdropFilter: 'blur(32px) saturate(190%)', WebkitBackdropFilter: 'blur(32px) saturate(190%)' }
        : { background: 'rgba(22,22,24,0.34)', backdropFilter: 'blur(32px) saturate(170%)', WebkitBackdropFilter: 'blur(32px) saturate(170%)' };

    return createPortal(
        <AnimatePresence>
            {open && (
                <motion.div
                    key="player-queue-sheet"
                    className={`pointer-events-auto fixed z-[74] overflow-hidden border shadow-2xl ${
                        narrow ? 'rounded-[20px]' : 'inset-x-3 rounded-[24px]'
                    }`}
                    style={{
                        ...glass,
                        borderColor: hairline,
                        color: textColor,
                        bottom: `calc(${sheetBottom}px + env(safe-area-inset-bottom))`,
                        ...(narrow ? { width: landscapeWidth, right: reservedRightPx, left: 'auto' } : null),
                        boxShadow: isDaylight
                            ? '0 24px 60px rgba(20,28,40,0.20), inset 0 1px 0 rgba(255,255,255,0.55)'
                            : '0 24px 60px rgba(0,0,0,0.46), inset 0 1px 0 rgba(255,255,255,0.10)',
                    }}
                    initial={{ opacity: 0, y: 16, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 16, scale: 0.96 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 34, mass: 0.9 }}
                    role="dialog"
                    aria-label={t('queue.title', { defaultValue: '播放队列' })}
                >
                    <style>{QUEUE_FLOW_CSS}</style>
                    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
                        <span
                            className="hh-queue-flow"
                            style={{
                                position: 'absolute',
                                left: '-20%',
                                top: '-45%',
                                width: '95%',
                                height: '170%',
                                borderRadius: '9999px',
                                background: `radial-gradient(closest-side, rgba(255,255,255,${isDaylight ? 0.62 : 0.20}), rgba(255,255,255,${isDaylight ? 0.14 : 0.06}) 58%, transparent 78%)`,
                                filter: 'blur(18px)',
                                animation: 'hhQueueDrift 16s ease-in-out infinite',
                            }}
                        />
                        <span
                            className="hh-queue-flow"
                            style={{
                                position: 'absolute',
                                right: '-25%',
                                top: '-30%',
                                width: '85%',
                                height: '150%',
                                borderRadius: '9999px',
                                background: `radial-gradient(closest-side, ${/^#[0-9a-f]{6}$/i.test(accent) ? `${accent}3d` : 'rgba(120,170,200,0.22)'}, transparent 76%)`,
                                filter: 'blur(22px)',
                                animation: 'hhQueueRipple 13s ease-in-out infinite',
                            }}
                        />
                        <span
                            className="hh-queue-flow"
                            style={{
                                position: 'absolute',
                                left: 0,
                                top: '-20%',
                                width: '55%',
                                height: '140%',
                                background: `linear-gradient(90deg, transparent 0%, rgba(255,255,255,${isDaylight ? 0.44 : 0.12}) 50%, transparent 100%)`,
                                filter: 'blur(10px)',
                                animation: 'hhQueueSheen 11s ease-in-out infinite',
                            }}
                        />
                        {/* 细长的水纹：两道浅亮带一直往右淌，慢得刚好能看出在动 */}
                        <span
                            className="hh-queue-flow"
                            style={{
                                position: 'absolute',
                                inset: '-20% -40%',
                                backgroundImage: `linear-gradient(102deg, transparent 0 26%, rgba(255,255,255,${isDaylight ? 0.22 : 0.08}) 36%, transparent 46% 56%, rgba(255,255,255,${isDaylight ? 0.14 : 0.05}) 62%, transparent 74% 100%)`,
                                backgroundSize: '240% 100%',
                                backgroundRepeat: 'no-repeat',
                                animation: 'hhQueueWave 21s linear infinite',
                            }}
                        />
                    </div>
                    <div className="relative">
                        <div className={`flex items-center gap-2 ${wide ? 'px-3 pb-1 pt-2' : 'px-4 pb-1.5 pt-3'}`}>
                            <div className={`min-w-0 flex-1 truncate font-semibold ${wide ? 'text-[14px]' : 'text-[15px]'}`}>
                                {t('queue.title', { defaultValue: '播放队列' })}
                                <span className="ml-1.5 text-[12px] font-normal tabular-nums" style={{ color: subText }}>
                                    {queue.length}
                                </span>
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

                        <div
                            className={`px-1 ${wide ? 'pb-1.5' : 'pb-2'}`}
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
        </AnimatePresence>,
        document.body,
    );
};

export default PlayerQueueSheet;