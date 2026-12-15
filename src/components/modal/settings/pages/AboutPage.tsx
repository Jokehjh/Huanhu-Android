import React from 'react';
import { useTranslation } from 'react-i18next';
import { Radio, Users } from 'lucide-react';
import { CopyButton, CopyValue, Group, Link, Row, Value, type SettingsGroupDef, type SettingsOptionDef } from '../kit';
import { QQ_COMMUNITY_GROUP_NUMBER, QQ_OFFICIAL_CHANNEL_ID } from '../../../shared/qqCommunity';
import { iconLabel } from './iconLabel';
import { AboutUpdateRow } from '../../../appUpdate/AboutUpdateRow';

// src/components/modal/settings/pages/AboutPage.tsx
// The 关于 page: what this build is, who made it from what, and the licence it ships under.
// A personal build of Folia names itself here instead of the repository it came from.

const BASIC: SettingsGroupDef = { id: 'aboutBasic', titleKey: 'about.basic' };
const LEGAL: SettingsGroupDef = { id: 'aboutLegal', titleKey: 'about.legal' };

const VERSION_TEXT = `${__APP_VERSION_LABEL__} v${__APP_VERSION__}`;
const PACKAGE_NAME = 'io.github.jokehjh.joke';

export const OPTIONS: SettingsOptionDef[] = [];

const AboutPage: React.FC = () => {
    const { t } = useTranslation();

    return (
        <>
            <div className="jk-about-hero">
                <div className="jk-about-hero-eyebrow">{t('about.appNameValue')}</div>
                <div className="jk-about-hero-figure">
                    <span className="jk-about-hero-v">v</span>{__APP_VERSION__}
                </div>
                <div className="jk-about-hero-caption">{t('about.buildTypeValue')}</div>
            </div>
            <Group def={BASIC}>
                <Row label={t('about.version')}>
                    <span className="flex min-w-0 items-center gap-2">
                        <span className="min-w-0 select-text text-right font-mono text-xs text-[color:var(--st-t2)] [overflow-wrap:anywhere]">{VERSION_TEXT}</span>
                        <CopyButton text={VERSION_TEXT} />
                    </span>
                </Row>
                <AboutUpdateRow />
                <Row label={iconLabel(Users, t('about.community'))} hint={t('about.communityDesc')}>
                    <CopyValue value={QQ_COMMUNITY_GROUP_NUMBER} />
                </Row>
                <Row label={iconLabel(Radio, t('about.officialChannel'))} hint={t('about.officialChannelDesc')}>
                    <CopyValue value={QQ_OFFICIAL_CHANNEL_ID} />
                </Row>
                <Row label={t('about.packageName')}>
                    <Value>{PACKAGE_NAME}</Value>
                </Row>
            </Group>
            <Group def={LEGAL}>
                <Row label={t('about.license')}>
                    <Value>{t('about.licenseValue')}</Value>
                </Row>
                <Row label={t('about.sourceCode')}>
                    <Link href="https://github.com/Jokehjh/Huanhu-Android">{t('about.sourceCodeValue')}</Link>
                </Row>
                <Row label={t('about.licenseFull')}>
                    <Link href="https://github.com/Jokehjh/Huanhu-Android/blob/main/LICENSE">{t('about.licenseFullValue')}</Link>
                </Row>
                <Row sub notice={t('about.licenseNote')} />
                <Row sub
                    note={<>
                        {t('about.contentCopyrightHint')}
                        <Link href="https://www.gnu.org/licenses/agpl-3.0.html">AGPL-3.0</Link>
                    </>}
                />
            </Group>
        </>
    );
};

export default AboutPage;
