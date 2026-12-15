import type { SongResult } from '../types';
import { getPlaybackSourceRef } from '../utils/appPlaybackGuards';
import { omni } from './onlineMusic/omni';
import { getSongResourceCacheKey } from './onlineMusic/resourceKeys';
import { hasCachedSongAudio, saveSongAudioLevel } from './onlineMusic/resourceCache';
import { saveAudioBlob } from './audioCache';
import { isCacheableAudioResponse } from './playbackRecovery/mediaCacheGuard';
import { useAudioSettingsStore } from '../stores/useAudioSettingsStore';

// src/services/offlineCache.ts
// 「下载」：把一首在线歌的音频整个取回来，存进本地媒体缓存（audioCache + 资源键），
// 之后播放走的就是这份本地副本，断网也能听。
//
// 和播放到底时那条缓存路径（playedTrackCache）共用同一套键与同一套「像不像音频」的判断：
// 缓存里读在先，所以这里写进去的副本就是播放会用的那一份。本地歌、Navidrome 歌、
// 平台自己的播放器出声的歌没有可下载的地址，直接回 unsupported，不假装成功。

export type OfflineCacheResult = 'cached' | 'already' | 'unsupported' | 'failed';

/** 这首歌此刻能不能下载（在线音源、且不是由平台自己的播放器出声的那种）。 */
export const canDownloadSong = (song: SongResult | null | undefined): boolean => {
    if (!song) return false;
    return getPlaybackSourceRef(song).kind === 'online';
};

/** 下载一首歌到本地缓存。已经有一份同音质的副本时直接回 already，不重复取。 */
export const cacheSongForOffline = async (song: SongResult | null | undefined): Promise<OfflineCacheResult> => {
    if (!song) return 'unsupported';
    const ref = getPlaybackSourceRef(song);
    if (ref.kind !== 'online') return 'unsupported';
    const preference = useAudioSettingsStore.getState().audioQuality;
    const level = omni.resolveAudioQuality(ref.providerId, preference);
    try {
        if (await hasCachedSongAudio(song, level)) return 'already';
        const source = await omni.getAudioSource(song, preference);
        const url = typeof source?.url === 'string' ? source.url : '';
        if (!url || url.startsWith('blob:')) return 'failed';
        const response = await fetch(url);
        if (!response.ok) return 'failed';
        const blob = await response.blob();
        // 错误页、JSON 错误、半截的文件都不是音频：缓存里的副本会先于平台给的地址被播，坏副本要不得。
        if (!isCacheableAudioResponse(response, blob)) return 'failed';
        await saveAudioBlob(getSongResourceCacheKey('audio', song), blob);
        await saveSongAudioLevel(song, level);
        return 'cached';
    } catch (error) {
        console.warn('[OfflineCache] download failed', { song: song.name }, error);
        return 'failed';
    }
};