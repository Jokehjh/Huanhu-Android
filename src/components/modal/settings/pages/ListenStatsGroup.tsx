import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { readListenStats, clearListenStats, type ListenStats } from '../../../../services/listenStats';
import { useThemeSettingsStore } from '../../../../stores/useThemeSettingsStore';
import { useConfirmDialog } from '../../../shared/useConfirmDialog';
import { Button, Group, type SettingsGroupDef } from '../kit';

// src/components/modal/settings/pages/ListenStatsGroup.tsx
// 高级分组里的本机听歌统计：累计时长、播放次 / 今日 / 本周、最近 7 天柱图、最常听排行。
// 数据只存本机，不上传。

const STATS: SettingsGroupDef = { id: 'listenStats', titleKey: 'options.listenStatsTitle' };

/** 秒 → 可读时长：1 小时以上按时分，其余按分秒。 */
const formatDuration = (sec: number): string => {
    const total = Math.max(0, Math.round(sec));
    if (total >= 3600) {
        const h = Math.floor(total / 3600);
        const m = Math.round((total % 3600) / 60);
        return m > 0 ? `${h} ${m} 分` : `${h} 时`;
    }
    if (total >= 60) {
        const m = Math.floor(total / 60);
        const s = total % 60;
        return s > 0 ? `${m} 分 ${s} 秒` : `${m} 分`;
    }
    return `${total} 秒`;
};

const ListenStatsGroup: React.FC = () => {
    const { t } = useTranslation();
    const [stats, setStats] = useState<ListenStats>(() => readListenStats());
    const isDaylight = useThemeSettingsStore(state => state.isDaylight);
    const { ask, dialog } = useConfirmDialog(isDaylight);

    useEffect(() => {
        setStats(readListenStats());
    }, []);

    const onClear = async () => {
        const ok = await ask({
            title: t('options.listenStatsClearConfirmTitle'),
            description: t('options.listenStatsClearConfirmDesc'),
            confirmText: t('options.listenStatsClearConfirm'),
            confirmVariant: 'danger',
        });
        if (!ok) return;
        clearListenStats();
        setStats(readListenStats());
    };

    const maxDaySeconds = Math.max(1, ...stats.last7Days.map(day => day.seconds));
    const todayIndex = stats.last7Days.length - 1;

    return (
        <Group def={STATS}>
            {/* 累计听歌大卡 */}
            <div className="m-3 rounded-2xl bg-[color-mix(in_srgb,var(--st-accent)_10%,transparent)] p-4">
                <div className="text-[13px] text-[color:var(--st-t2)]">{t('options.listenStatsTotal')}</div>
                <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="text-[32px] font-semibold leading-9 text-[color:var(--st-t1)]">{formatDuration(stats.totalSeconds)}</span>
                </div>
                <div className="mt-1 text-[12px] text-[color:var(--st-t2)]">
                    {t('options.listenStatsTodayWeek', { today: formatDuration(stats.todaySeconds), week: formatDuration(stats.weekSeconds) })}
                </div>
            </div>

            {/* 三小卡：播放次 / 今日 / 本周 */}
            <div className="mx-3 grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl bg-[var(--st-fill)] p-3">
                    <div className="text-[12px] text-[color:var(--st-t2)]">{t('options.listenStatsPlays')}</div>
                    <div className="mt-1 text-[18px] font-semibold leading-6 text-[color:var(--st-t1)]">{stats.totalPlays}</div>
                    <div className="text-[11px] text-[color:var(--st-t3)]">{t('options.listenStatsPlaysUnit')}</div>
                </div>
                <div className="rounded-2xl bg-[var(--st-fill)] p-3">
                    <div className="text-[12px] text-[color:var(--st-t2)]">{t('options.listenStatsToday')}</div>
                    <div className="mt-1 text-[18px] font-semibold leading-6 text-[color:var(--st-t1)]">{formatDuration(stats.todaySeconds)}</div>
                </div>
                <div className="rounded-2xl bg-[var(--st-fill)] p-3">
                    <div className="text-[12px] text-[color:var(--st-t2)]">{t('options.listenStatsWeek')}</div>
                    <div className="mt-1 text-[18px] font-semibold leading-6 text-[color:var(--st-t1)]">{formatDuration(stats.weekSeconds)}</div>
                </div>
            </div>

            {/* 最近 7 天柱图 */}
            <div className="mx-3 mt-3">
                <div className="mb-2 text-[12px] font-medium text-[color:var(--st-t2)]">{t('options.listenStatsLast7Days')}</div>
                <div className="flex items-end gap-2">
                    {stats.last7Days.map((day, index) => {
                        const heightPct = Math.max(6, Math.round((day.seconds / maxDaySeconds) * 100));
                        const isToday = index === todayIndex;
                        return (
                            <div key={day.day} className="flex flex-1 flex-col items-center gap-1.5">
                                <div className="flex h-16 w-full items-end justify-center">
                                    <div
                                        className={`w-full max-w-[22px] rounded-md ${isToday ? 'bg-[var(--st-accent)]' : 'bg-[var(--st-fill2)]'}`}
                                        style={{ height: `${heightPct}%` }}
                                    />
                                </div>
                                <span className={`text-[11px] ${isToday ? 'font-semibold text-[color:var(--st-t1)]' : 'text-[color:var(--st-t3)]'}`}>
                                    {isToday ? t('options.listenStatsTodayShort') : day.label}
                                </span>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* 最常听 Top5 */}
            <div className="mx-3 mb-3 mt-4">
                <div className="mb-2 text-[12px] font-medium text-[color:var(--st-t2)]">{t('options.listenStatsTop')}</div>
                {stats.topSongs.length === 0 ? (
                    <div className="rounded-2xl bg-[var(--st-fill)] px-3 py-4 text-center text-[12px] text-[color:var(--st-t3)]">
                        {t('options.listenStatsEmpty')}
                    </div>
                ) : (
                    <div className="flex flex-col">
                        {stats.topSongs.map((song, index) => (
                            <div key={song.key} className="flex items-center gap-3 py-2">
                                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--st-fill)] text-[12px] font-semibold text-[color:var(--st-t2)]">
                                    {index + 1}
                                </span>
                                <div className="min-w-0 flex-1">
                                    <div className="truncate text-[14px] leading-5 text-[color:var(--st-t1)]">{song.name}</div>
                                    {song.artist && <div className="truncate text-[12px] leading-4 text-[color:var(--st-t2)]">{song.artist}</div>}
                                </div>
                                <span className="shrink-0 text-[12px] text-[color:var(--st-t2)]">
                                    {t('options.listenStatsRepeated', { count: song.count })}
                                </span>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* 清空本地统计：只删统计，不动播放历史。 */}
            <div className="mx-3 mb-3 mt-1 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1 text-[12px] leading-4 text-[color:var(--st-t2)]">
                    {t('options.listenStatsClearDesc')}
                </div>
                <Button onClick={() => void onClear()}>{t('options.listenStatsClear')}</Button>
            </div>

            {dialog}
        </Group>
    );
};

export default ListenStatsGroup;
