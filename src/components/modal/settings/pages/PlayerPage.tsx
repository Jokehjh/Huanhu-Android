import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useJokePlayerBarStore } from '../../../../stores/useJokePlayerBarStore';
import { useGlowSilkShapeStore, type GlowSilkShape } from '../../../../stores/useGlowSilkShapeStore';
import { PALETTE_OPTIONS, useGlowSilkPaletteStore } from '../../../../stores/useGlowSilkPaletteStore';
import { Group, Reveal, Row, Segmented, Slider, Toggle, option, type SettingsGroupDef, type SettingsOptionDef } from '../kit';

// src/components/modal/settings/pages/PlayerPage.tsx
// 播放条与光丝（唱片背后的浮光）设置。视图、墙面形态、视频层、歌曲信息卡片已挪到「播放」分组。

const BAR: SettingsGroupDef = { id: 'playerBarSettings', titleKey: 'options.settingsHeadingPlayerBar' };
const HALO: SettingsGroupDef = { id: 'glowSilkShape', titleKey: 'options.glowSilkShape' };

const O = {
    centerExpanded: option(BAR, 'playerBarCenterExpanded', 'options.playerBarCenterExpanded'),
    autoHideBar: option(BAR, 'playerBarAutoHide', 'options.playerBarAutoHide'),
    autoHideDelay: option(BAR, 'playerBarAutoHideDelay', 'options.playerBarAutoHideDelay'),
    glowSilkShape: option(HALO, 'glowSilkShapeChoice', 'options.glowSilkShape'),
    glowSilkPalette: option(HALO, 'glowSilkPaletteChoice', 'options.glowSilkPalette'),
};

export const OPTIONS: SettingsOptionDef[] = Object.values(O);

const PlayerPage: React.FC = () => {
    const { t } = useTranslation();
    const barCenterExpanded = useJokePlayerBarStore(state => state.centerExpanded);
    const setBarCenterExpanded = useJokePlayerBarStore(state => state.setCenterExpanded);
    const barAutoHide = useJokePlayerBarStore(state => state.autoHide);
    const setBarAutoHide = useJokePlayerBarStore(state => state.setAutoHide);
    const barAutoHideDelaySec = useJokePlayerBarStore(state => state.autoHideDelaySec);
    const setBarAutoHideDelaySec = useJokePlayerBarStore(state => state.setAutoHideDelaySec);

    const glowSilkShape = useGlowSilkShapeStore(state => state.glowSilkShape);
    const setGlowSilkShape = useGlowSilkShapeStore(state => state.setGlowSilkShape);
    const glowSilkPalette = useGlowSilkPaletteStore(state => state.palette);
    const setGlowSilkPalette = useGlowSilkPaletteStore(state => state.setPalette);

    // 开关关闭时记住最后选中的形态，重新打开时还原。
    type HaloShape = Exclude<GlowSilkShape, 'off'>;
    const lastActiveHalo = useRef<HaloShape>(glowSilkShape === 'off' ? 'random' : glowSilkShape);
    const haloOn = glowSilkShape !== 'off';
    const toggleHalo = (on: boolean) => {
        if (on) {
            setGlowSilkShape(lastActiveHalo.current);
        } else {
            if (glowSilkShape !== 'off') lastActiveHalo.current = glowSilkShape;
            setGlowSilkShape('off');
        }
    };
    const pickHaloShape = (shape: HaloShape) => {
        lastActiveHalo.current = shape;
        setGlowSilkShape(shape);
    };

    return (
        <>
            <Group def={BAR}>
                <Row option={O.centerExpanded} hint={t('options.playerBarCenterExpandedDesc')}>
                    <Toggle checked={barCenterExpanded} onChange={setBarCenterExpanded} />
                </Row>
                <Row option={O.autoHideBar} hint={t('options.playerBarAutoHideDesc')}>
                    <Toggle checked={barAutoHide} onChange={setBarAutoHide} />
                </Row>
                <Reveal when={barAutoHide}>
                    <Row sub option={O.autoHideDelay}>
                        <Slider
                            value={barAutoHideDelaySec}
                            min={2}
                            max={10}
                            step={1}
                            onChange={setBarAutoHideDelaySec}
                            format={value => `${value} 秒`}
                        />
                    </Row>
                </Reveal>
            </Group>

            <Group def={HALO}>
                <Row
                    option={O.glowSilkShape}
                    hint={t('options.glowSilkShapeDesc')}
                    below={(
                        <Segmented
                            nowrap
                            gap
                            value={haloOn ? glowSilkShape : 'random'}
                            options={[
                                { value: 'random', label: t('options.glowSilkShape_random') },
                                { value: 'flower', label: t('options.glowSilkShape_flower') },
                                { value: 'orbit', label: t('options.glowSilkShape_orbit') },
                                { value: 'water', label: t('options.glowSilkShape_water') },
                                { value: 'butterfly', label: t('options.glowSilkShape_butterfly') },
                            ]}
                            onChange={pickHaloShape}
                        />
                    )}
                >
                    <Toggle checked={haloOn} onChange={toggleHalo} />
                </Row>
                <Row option={O.glowSilkPalette} hint={t('options.glowSilkPaletteDesc')}>
                    <div className="flex items-center gap-2.5">
                        {PALETTE_OPTIONS.map(option => (
                            <button
                                key={option.id}
                                type="button"
                                aria-pressed={option.id === glowSilkPalette}
                                title={t(option.labelKey)}
                                onClick={() => setGlowSilkPalette(option.id)}
                                className="st-t-fast grid h-8 w-8 place-items-center rounded-full transition-transform enabled:active:scale-90"
                            >
                                <span
                                    aria-hidden="true"
                                    className={`h-6 w-6 rounded-full shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.55)] transition-shadow ${option.id === glowSilkPalette ? 'ring-2 ring-[var(--st-accent)] ring-offset-2 ring-offset-[var(--st-win)]' : ''}`}
                                    style={{ backgroundColor: option.color }}
                                />
                            </button>
                        ))}
                    </div>
                </Row>
            </Group>
        </>
    );
};

export default PlayerPage;
