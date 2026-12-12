import React from 'react';
import { useTranslation } from 'react-i18next';
import { Group, Row, Slider, Toggle, type SettingsGroupDef, type SettingsOptionDef } from '../kit';
import {
    JOKE_BAR_SCALE_MAX,
    JOKE_BAR_SCALE_MIN,
    JOKE_BAR_WIDTH_MAX,
    JOKE_BAR_WIDTH_MIN,
    useJokePlayerBarStore,
} from '../../../../stores/useJokePlayerBarStore';

// src/components/modal/settings/pages/JokeBarPage.tsx
// The bottom player bar's own page: how big it is, how wide, and whether it tucks itself away
// when nothing is happening.

const LAYOUT: SettingsGroupDef = { id: 'jokeBarLayout', titleKey: 'jokeBar.layout' };
const BEHAVIOR: SettingsGroupDef = { id: 'jokeBarBehavior', titleKey: 'jokeBar.behavior' };

export const OPTIONS: SettingsOptionDef[] = [];

const JokeBarPage: React.FC = () => {
    const { t } = useTranslation();
    const scale = useJokePlayerBarStore((state) => state.scale);
    const widthExtra = useJokePlayerBarStore((state) => state.widthExtra);
    const autoHide = useJokePlayerBarStore((state) => state.autoHide);
    const setScale = useJokePlayerBarStore((state) => state.setScale);
    const setWidthExtra = useJokePlayerBarStore((state) => state.setWidthExtra);
    const setAutoHide = useJokePlayerBarStore((state) => state.setAutoHide);

    return (
        <>
            <Group def={LAYOUT}>
                <Row label={t('jokeBar.size')} note={t('jokeBar.sizeDesc')}>
                    <Slider
                        value={scale}
                        min={JOKE_BAR_SCALE_MIN}
                        max={JOKE_BAR_SCALE_MAX}
                        step={0.01}
                        onChange={setScale}
                        format={(value) => `${Math.round(value * 100)}%`}
                        marks={[{ value: 1, label: '100%' }]}
                    />
                </Row>
                <Row label={t('jokeBar.width')} note={t('jokeBar.widthDesc')}>
                    <Slider
                        value={widthExtra}
                        min={JOKE_BAR_WIDTH_MIN}
                        max={JOKE_BAR_WIDTH_MAX}
                        step={4}
                        onChange={setWidthExtra}
                        format={(value) => `+${Math.round(value)}px`}
                    />
                </Row>
            </Group>
            <Group def={BEHAVIOR}>
                <Row label={t('jokeBar.autoHide')} note={t('jokeBar.autoHideDesc')}>
                    <Toggle checked={autoHide} onChange={setAutoHide} />
                </Row>
            </Group>
        </>
    );
};

export default JokeBarPage;
