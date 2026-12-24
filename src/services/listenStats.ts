import type { SongResult } from '../../types';
import { getStoredJson, setStoredJson } from '../stores/storagePrimitives';
import { getPlaybackSongKey } from '../utils/appPlaybackGuards';

// src/services/listenStats.ts
// 本机听歌统计：累计真实播放时长、收听次数、今日/本周、最近 7 天每日收听，以及最常听排行。
// 只存本地、不上传。一次「会话」从一首歌开始到切歌 / 暂停 / 播完 / 退出，结算时把这段实际
// 前进过的秒数入账；跳过几秒就切走的不计入。

const STORAGE_KEY = 'folia_listen_stats';
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
/** 一首少于这么多秒不算收听，不计次数也不计时长。 */
const MIN_SESSION_SECONDS = 5;
/** 只保留最近这么多天的按天统计。 */
const KEEP_DAYS = 30;
/** 最常听最多留多少首。 */
const MAX_SONGS = 300;
/** 一周按 7 天统计。 */
const WEEK_DAYS = 7;
/** 凌晨这个点之前算前一天，跨午夜的晚间收听归到前一晚。 */
const DAY_BEGINS_HOUR = 4;

type StoredSong = {
    name: string;
    artist: string;
    count: number;
    seconds: number;
};

type StoredStats = {
    version: number;
    byDay: Record<number, number>;
    byDayPlays: Record<number, number>;
    bySong: Record<string, StoredSong>;
    totalSeconds: number;
    totalPlays: number;
};

const EMPTY: StoredStats = { version: 1, byDay: {}, byDayPlays: {}, bySong: {}, totalSeconds: 0, totalPlays: 0 };

/** 本地听众的「一天」序号，按设备时区、凌晨 4 点换日。 */
const dayOf = (at: number): number =>
    Math.floor((at - new Date(at).getTimezoneOffset() * 60 * 1000 - DAY_BEGINS_HOUR * HOUR_MS) / DAY_MS);

const read = (): StoredStats => {
    const saved = getStoredJson<StoredStats | null>(STORAGE_KEY, null);
    if (!saved || typeof saved !== 'object') return { ...EMPTY };
    return {
        version: 1,
        byDay: saved.byDay && typeof saved.byDay === 'object' ? saved.byDay : {},
        byDayPlays: saved.byDayPlays && typeof saved.byDayPlays === 'object' ? saved.byDayPlays : {},
        bySong: saved.bySong && typeof saved.bySong === 'object' ? saved.bySong : {},
        totalSeconds: Number(saved.totalSeconds) || 0,
        totalPlays: Number(saved.totalPlays) || 0,
    };
};

const write = (stats: StoredStats): void => setStoredJson(STORAGE_KEY, stats);

/** 清空本机听歌统计（不影响播放历史/歌单等其它本地数据）。 */
export const clearListenStats = (): void => write({ ...EMPTY });

const artistName = (song: SongResult): string =>
    song.artists?.map(artist => artist.name).filter(Boolean).join(' / ') ?? '';

/**
 * 结算一段收听会话：把实际听了多少秒记到今天、这首歌和总量上。
 * 时长不足阈值的跳过不计。
 */
export const recordListenSession = (song: SongResult | null, listenedSeconds: number): void => {
    if (!song) return;
    const seconds = Math.round(listenedSeconds);
    if (!Number.isFinite(seconds) || seconds < MIN_SESSION_SECONDS) return;

    const stats = read();
    const today = dayOf(Date.now());
    stats.byDay[today] = (stats.byDay[today] ?? 0) + seconds;
    stats.byDayPlays[today] = (stats.byDayPlays[today] ?? 0) + 1;

    const key = getPlaybackSongKey(song);
    const existing = stats.bySong[key];
    stats.bySong[key] = existing
        ? { ...existing, count: existing.count + 1, seconds: existing.seconds + seconds }
        : { name: song.name, artist: artistName(song), count: 1, seconds };

    stats.totalSeconds += seconds;
    stats.totalPlays += 1;

    // 清掉过期的按天记录；歌曲表只留前 MAX_SONGS 首（按累计秒数）。
    const oldest = today - KEEP_DAYS;
    for (const day of Object.keys(stats.byDay)) {
        if (Number(day) < oldest) {
            delete stats.byDay[Number(day)];
            delete stats.byDayPlays[Number(day)];
        }
    }
    const songEntries = Object.entries(stats.bySong).sort((a, b) => b[1].seconds - a[1].seconds);
    if (songEntries.length > MAX_SONGS) {
        stats.bySong = Object.fromEntries(songEntries.slice(0, MAX_SONGS));
    }

    write(stats);
};

export type ListenTopSong = {
    key: string;
    name: string;
    artist: string;
    count: number;
    seconds: number;
};

export type ListenDay = {
    day: number;
    label: string;
    seconds: number;
};

export type ListenStats = {
    totalSeconds: number;
    totalPlays: number;
    todaySeconds: number;
    todayPlays: number;
    weekSeconds: number;
    weekPlays: number;
    last7Days: ListenDay[];
    topSongs: ListenTopSong[];
};

const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六'];

/** 近 7 天的「一天」序号，旧 → 新，最后一个是今天。 */
const recentDays = (today: number): number[] => Array.from({ length: WEEK_DAYS }, (_, i) => today - (WEEK_DAYS - 1 - i));

const labelForDay = (day: number): string => {
    const ms = day * DAY_MS + DAY_BEGINS_HOUR * HOUR_MS;
    return WEEKDAY_LABELS[new Date(ms).getDay()];
};

/** 汇总本机统计，供设置页展示。 */
export const readListenStats = (): ListenStats => {
    const stats = read();
    const today = dayOf(Date.now());
    const days = recentDays(today);

    const last7Days: ListenDay[] = days.map(day => ({
        day,
        label: labelForDay(day),
        seconds: Math.round(stats.byDay[day] ?? 0),
    }));

    const todaySeconds = stats.byDay[today] ?? 0;
    const weekSeconds = last7Days.reduce((sum, item) => sum + item.seconds, 0);

    const todayPlays = stats.byDayPlays[today] ?? 0;
    const weekPlays = days.reduce((sum, day) => sum + (stats.byDayPlays[day] ?? 0), 0);

    const topSongs: ListenTopSong[] = Object.entries(stats.bySong)
        .map(([key, song]) => ({ key, ...song }))
        .sort((a, b) => b.count - a.count || b.seconds - a.seconds)
        .slice(0, 5);

    return {
        totalSeconds: Math.round(stats.totalSeconds),
        totalPlays: stats.totalPlays,
        todaySeconds: Math.round(todaySeconds),
        todayPlays,
        weekSeconds: Math.round(weekSeconds),
        weekPlays,
        last7Days,
        topSongs,
    };
};
