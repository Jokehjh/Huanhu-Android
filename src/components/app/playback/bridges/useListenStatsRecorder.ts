import { useCallback, useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { SongResult } from '../../../../types';
import { recordListenSession } from '../../../../services/listenStats';
import { getObservedMedia } from '../../../../services/hifi/hifiMediaShim';
import { usePlaybackStore } from '../../../../stores/usePlaybackStore';
import { getPlaybackSongKey } from '../../../../utils/appPlaybackGuards';

// src/components/app/playback/bridges/useListenStatsRecorder.ts
// 累计本机真实播放时长：跟着音频进度，只把真正连续前进过的秒数记下来；切歌 / 播完 / 退出时
// 结算一段会话入账。跳过几秒就走的不计（阈值在 listenStats 里）。与在线上报互不影响。

/** 进度一步超过这么多秒是拖动 / 跳转 / 卡顿，不计入连续收听。 */
const MAX_STEP_SECONDS = 2;

type Params = {
    audioRef: RefObject<HTMLAudioElement | null>;
    currentSong: SongResult | null;
    /** automix 换牌时 audioRef 指向另一枚元素，跟着重绑。 */
    activeDeck: string;
};

type Session = {
    song: SongResult;
    seconds: number;
    last: number;
};

export const useListenStatsRecorder = ({ audioRef, currentSong, activeDeck }: Params): void => {
    const songRef = useRef<SongResult | null>(currentSong);
    songRef.current = currentSong;
    const sessionRef = useRef<Session | null>(null);
    const playbackRoute = usePlaybackStore(state => state.playbackRoute);

    const settle = useCallback(() => {
        const session = sessionRef.current;
        sessionRef.current = null;
        if (session) recordListenSession(session.song, session.seconds);
    }, []);

    useEffect(() => {
        const audio = getObservedMedia(audioRef.current);
        if (!audio) return undefined;

        const handleTimeUpdate = () => {
            const song = songRef.current;
            if (!song || audio.paused || audio.ended) return;
            const now = audio.currentTime || 0;
            const session = sessionRef.current;

            if (!session || getPlaybackSongKey(session.song) !== getPlaybackSongKey(song)) {
                sessionRef.current = { song, seconds: 0, last: now };
                return;
            }
            const step = now - session.last;
            session.last = now;
            if (step > 0 && step <= MAX_STEP_SECONDS) session.seconds += step;
        };

        const handleEnded = () => settle();

        audio.addEventListener('timeupdate', handleTimeUpdate);
        audio.addEventListener('ended', handleEnded);

        const onHide = () => settle();
        window.addEventListener('pagehide', onHide);
        window.addEventListener('beforeunload', onHide);

        return () => {
            audio.removeEventListener('timeupdate', handleTimeUpdate);
            audio.removeEventListener('ended', handleEnded);
            window.removeEventListener('pagehide', onHide);
            window.removeEventListener('beforeunload', onHide);
            settle();
        };
        // activeDeck 换牌、playbackRoute 切 HiFi / 网页路线时重绑到新元素。
    }, [audioRef, activeDeck, playbackRoute, settle]);
};
