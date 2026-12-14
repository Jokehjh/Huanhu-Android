import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { useLatticeSettingsStore } from '../../../../stores/useLatticeSettingsStore';
import { usePlaybackEntryViewStore } from '../../../../stores/usePlaybackEntryViewStore';
import { usePlaybackStore } from '../../../../stores/usePlaybackStore';
import { setStatusMessage } from '../../../../stores/useStatusMessageStore';
import { hasNowPlayingCardSong, useNowPlayingCardLayoutStore } from '../../../app/overlays/now-playing-toast/nowPlayingCardLayoutStore';
import { useJokePlayerBarStore } from '../../../../stores/useJokePlayerBarStore';
import { useStageSettingsStore } from '../../../../stores/useStageSettingsStore';
import { ensureVideoLayerFileRestored, useVideoLayerSettingsStore, VIDEO_LAYER_OPACITY_BOUNDS } from '../../../../stores/useVideoLayerSettingsStore';
import { Button, Group, PictureChoice, Reveal, Row, Segmented, Slider, TextField, Toggle, Value, option, type SettingsGroupDef, type SettingsOptionDef } from '../kit';
import { EntryViewPicture } from './pictures';

// src/components/modal/settings/pages/PlayerPage.tsx
// The 播放页 page: which view play opens and the look of the queue collage, the now-playing card, and
// the video behind the lyrics. The card's 在首页显示 switch is not drawn while the home screen is a
// wall (bravais): the card is always on the wall, whatever it says.

const VIEW: SettingsGroupDef = { id: 'playbackEntryView', titleKey: 'options.settingsHeadingView' };
const BAR: SettingsGroupDef = { id: 'playerBarSettings', titleKey: 'options.settingsHeadingPlayerBar' };
const CARD: SettingsGroupDef = { id: 'stageTrackPill', titleKey: 'options.stageTrackPill' };
const VIDEO: SettingsGroupDef = { id: 'videoLayerSettings', titleKey: 'options.videoLayerSettings' };

const O = {
    entryView: option(VIEW, 'playbackEntryViewChoice', 'options.playbackEntryView'),
    wallForm: option(VIEW, 'latticeWallForm', 'options.latticeWallForm'),
    radioHideUpcoming: option(VIEW, 'latticeRadioHideUpcoming', 'options.latticeRadioHideUpcoming'),
    vignette: option(VIEW, 'latticeSettings', 'options.latticeVignette'),
    tint: option(VIEW, 'latticePosterTint', 'options.latticePosterTint'),
    centerExpanded: option(BAR, 'playerBarCenterExpanded', 'options.playerBarCenterExpanded'),
    cardMode: option(CARD, 'stageTrackPillMode', 'options.stageTrackPillMode'),
    cardTimeout: option(CARD, 'stageTrackPillTimeout', 'options.stageTrackPillTimeout'),
    cardPosition: option(CARD, 'stageTrackPillReposition', 'options.stageTrackPillReposition'),
    videoEnabled: option(VIDEO, 'videoLayerEnabled', 'options.videoLayerEnabled'),
    videoFile: option(VIDEO, 'videoLayerLocalFile', 'options.videoLayerLocalFile'),
    videoUrl: option(VIDEO, 'videoLayerUrl', 'options.videoLayerUrl'),
    videoOpacity: option(VIDEO, 'videoLayerOpacity', 'options.videoLayerOpacity'),
    videoFit: option(VIDEO, 'videoLayerFit', 'options.videoLayerFit'),
};

export const OPTIONS: SettingsOptionDef[] = Object.values(O);

const percent = (value: number) => `${Math.round(value * 100)}%`;

const PlayerPage: React.FC = () => {
    const { t } = useTranslation();
    const { playbackEntryView, setPlaybackEntryView } = usePlaybackEntryViewStore(useShallow(state => ({
        playbackEntryView: state.playbackEntryView,
        setPlaybackEntryView: state.setPlaybackEntryView,
    })));
    const lattice = useLatticeSettingsStore(useShallow(state => ({
        wallForm: state.latticeWallForm,
        radioHideUpcoming: state.latticeRadioHideUpcoming,
        vignette: state.latticeVignette,
        tintEnabled: state.latticePosterTintEnabled,
        setWallForm: state.handleSetLatticeWallForm,
        setRadioHideUpcoming: state.handleToggleLatticeRadioHideUpcoming,
        setVignette: state.handleToggleLatticeVignette,
        setTintEnabled: state.handleToggleLatticePosterTint,
    })));
    const card = useStageSettingsStore(useShallow(state => ({
        mode: state.stageTrackPillMode,
        timeoutSec: state.stageTrackPillTimeoutSec,
        setMode: state.handleSetStageTrackPillMode,
        setTimeoutSec: state.handleSetStageTrackPillTimeoutSec,
    })));
    const video = useVideoLayerSettingsStore(useShallow(state => ({
        enabled: state.videoLayerEnabled,
        url: state.videoLayerUrl,
        opacity: state.videoLayerOpacity,
        fit: state.videoLayerFit,
        localFileName: state.localFileName,
        localFileStatus: state.localFileStatus,
        canPersistLocalFile: state.canPersistLocalFile,
        setEnabled: state.setVideoLayerEnabled,
        setUrl: state.setVideoLayerUrl,
        setOpacity: state.setVideoLayerOpacity,
        setFit: state.setVideoLayerFit,
        pickLocalFile: state.pickLocalFile,
        clearLocalFile: state.clearLocalFile,
        regrantLocalFile: state.regrantLocalFile,
    })));
    const barCenterExpanded = useJokePlayerBarStore(state => state.centerExpanded);
    const setBarCenterExpanded = useJokePlayerBarStore(state => state.setCenterExpanded);
    const canPositionCard = usePlaybackStore(hasNowPlayingCardSong);
    const requestCardPosition = useNowPlayingCardLayoutStore(state => state.requestPositioning);

    // The URL commits on blur/Enter, so a half-typed address never reaches the <video>.
    const [urlDraft, setUrlDraft] = useState(video.url);
    useEffect(() => {
        ensureVideoLayerFileRestored();
    }, []);
    useEffect(() => {
        setUrlDraft(video.url);
    }, [video.url]);
    const pickVideo = async () => {
        try {
            await video.pickLocalFile();
        } catch (error) {
            console.error('[VideoLayer] Failed to pick a video:', error);
            setStatusMessage({ type: 'error', text: t('options.videoLayerPickFailed') });
        }
    };

    return (
        <>
            <Group def={VIEW}>
                <Row option={O.entryView} hint={t('options.playbackEntryViewDesc')}>
                    <PictureChoice
                        value={playbackEntryView}
                        options={[
                            { value: 'player', label: t('playbackEntryView.player.title'), picture: <EntryViewPicture view="player" /> },
                            { value: 'lattice', label: t('playbackEntryView.lattice.title'), picture: <EntryViewPicture view="lattice" /> },
                        ]}
                        onChange={setPlaybackEntryView}
                    />
                </Row>
                <Row option={O.wallForm}>
                    <Segmented
                        value={lattice.wallForm}
                        options={[
                            { value: 'poster', label: t('options.latticeWallForm_poster') },
                            { value: 'radio', label: t('options.latticeWallForm_radio') },
                        ]}
                        onChange={lattice.setWallForm}
                    />
                </Row>
                <Reveal when={lattice.wallForm === 'radio'}>
                    <Row sub option={O.radioHideUpcoming} hint={t('options.latticeRadioHideUpcomingDesc')}>
                        <Toggle checked={lattice.radioHideUpcoming} onChange={lattice.setRadioHideUpcoming} />
                    </Row>
                </Reveal>
                <Row option={O.vignette}>
                    <Toggle checked={lattice.vignette} onChange={lattice.setVignette} />
                </Row>
                <Row option={O.tint}>
                    <Toggle checked={lattice.tintEnabled} onChange={lattice.setTintEnabled} />
                </Row>
            </Group>

            <Group def={BAR}>
                <Row option={O.centerExpanded} hint={t('options.playerBarCenterExpandedDesc')}>
                    <Toggle checked={barCenterExpanded} onChange={setBarCenterExpanded} />
                </Row>
            </Group>

            <Group def={CARD}>
                <Row
                    option={O.cardPosition}
                    hint={canPositionCard ? undefined : t('options.stageTrackPillRepositionUnavailable')}
                    onClick={requestCardPosition}
                    disabled={!canPositionCard}
                />
                <Row option={O.cardMode} note={t('options.stageTrackPillDesc')}>
                    <Segmented
                        value={card.mode}
                        options={[
                            { value: 'auto', label: t('options.stageTrackPillMode_auto') },
                            { value: 'always', label: t('options.stageTrackPillMode_always') },
                            { value: 'never', label: t('options.stageTrackPillMode_never') },
                        ]}
                        onChange={card.setMode}
                    />
                </Row>
                <Reveal when={card.mode === 'auto'}>
                    <Row sub option={O.cardTimeout}>
                        <Slider value={card.timeoutSec} min={3} max={60} onChange={card.setTimeoutSec} format={value => `${value}s`} />
                    </Row>
                </Reveal>
            </Group>

            <Group def={VIDEO}>
                <Row
                    option={O.videoEnabled}
                    note={(
                        <>
                            {t('options.videoLayerDesc')}
                            <br />
                            {t('options.videoLayerNotInExport')}
                        </>
                    )}
                >
                    <Toggle checked={video.enabled} onChange={video.setEnabled} />
                </Row>
                {/* 本地视频的选择/清除不依赖「启用」：没启用也能先选、也能清掉之前选的。 */}
                <Row
                    sub
                    option={O.videoFile}
                        note={t(video.canPersistLocalFile ? 'options.videoLayerLocalFileDesc' : 'options.videoLayerLocalFileSessionDesc')}
                    >
                        {video.localFileStatus !== 'none' && (
                            <>
                                <Value tip={video.localFileName ?? undefined}>{video.localFileName}</Value>
                                <Button icon={X} tip={t('options.videoLayerClearFile')} onClick={() => void video.clearLocalFile()} />
                            </>
                        )}
                        {video.localFileStatus === 'needs-permission' && (
                            <Button onClick={() => void video.regrantLocalFile()}>{t('options.videoLayerRegrant')}</Button>
                        )}
                        <Button onClick={() => void pickVideo()}>{t('options.videoLayerPickFile')}</Button>
                    </Row>
                <Reveal when={video.enabled}>
                    <Row sub option={O.videoUrl} hint={t('options.videoLayerUrlDesc')}>
                        <TextField
                            type="url"
                            value={urlDraft}
                            onChange={setUrlDraft}
                            onCommit={() => video.setUrl(urlDraft)}
                            placeholder="https://example.com/loop.mp4"
                        />
                    </Row>
                    <Row sub option={O.videoOpacity}>
                        <Slider
                            value={video.opacity}
                            min={VIDEO_LAYER_OPACITY_BOUNDS.min}
                            max={VIDEO_LAYER_OPACITY_BOUNDS.max}
                            step={0.05}
                            onChange={video.setOpacity}
                            format={percent}
                        />
                    </Row>
                    <Row sub option={O.videoFit}>
                        <Segmented
                            value={video.fit}
                            options={[
                                { value: 'cover', label: t('options.videoLayerFitCover') },
                                { value: 'contain', label: t('options.videoLayerFitContain') },
                            ]}
                            onChange={video.setFit}
                        />
                    </Row>
                </Reveal>
            </Group>
        </>
    );
};

export default PlayerPage;