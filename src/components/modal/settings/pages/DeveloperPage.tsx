import React, { useSyncExternalStore } from 'react';
import { FolderOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
    getDebugModuleSnapshot,
    openDebugLogsFolder,
    setDebugModuleState,
    subscribeToDebugModule,
    type DebugLogMode,
} from '../../../../services/debug/debugModule';
import { Button, Group, Keys, Reveal, Row, Segmented, Toggle, option, type SettingsGroupDef, type SettingsOptionDef } from '../kit';

// src/components/modal/settings/pages/DeveloperPage.tsx
// The 开发者 page: the memory monitor only. The session log switches, the log-to-file row and the
// console viewer were removed from this build at the product owner's request.

const MEMORY: SettingsGroupDef = { id: 'developerMemory', titleKey: 'options.memoryMonitor' };

const O = {
    memoryMonitor: option(MEMORY, 'memoryMonitor', 'options.memoryMonitor'),
    memoryInterval: option(MEMORY, 'memoryMonitorInterval', 'options.memoryMonitorInterval'),
};

export const OPTIONS: SettingsOptionDef[] = Object.values(O);

const MEMORY_INTERVALS_MS = [1000, 2000, 5000, 15000];
const MEMORY_INTERVAL_CHOICES = MEMORY_INTERVALS_MS.map(interval => ({ value: String(interval), label: `${interval / 1000}s` }));

/** Where the recording is written: a path has no spaces, so it may break anywhere. */
const filePath = (path: string | null) => path && <span className="break-all">{path}</span>;

const DeveloperPage: React.FC = () => {
    const { t } = useTranslation();
    const debug = useSyncExternalStore(subscribeToDebugModule, getDebugModuleSnapshot);
    const modeChoices: Array<{ value: DebugLogMode; label: string }> = [
        { value: 'append', label: t('options.debugLogModeAppend') },
        { value: 'overwrite', label: t('options.debugLogModeOverwrite') },
    ];

    return (
        <Group def={MEMORY}>
            <Row desktopOnly option={O.memoryMonitor} hint={t('options.memoryMonitorDesc')}>
                <Keys keys={['Alt', 'Shift', 'M']} />
                <Toggle checked={debug.memoryMonitorEnabled} onChange={enabled => void setDebugModuleState({ memoryMonitorEnabled: enabled })} />
            </Row>
            {/* No samples are taken with the monitor off, so no file is written and no interval runs. */}
            <Reveal when={debug.memoryMonitorEnabled}>
                <Row sub desktopOnly label={t('options.debugLogsToFile')} hint={filePath(debug.memoryFile ?? debug.logsRoot)}>
                    <Button icon={FolderOpen} tip={t('options.debugLogsOpenFolder')} onClick={() => void openDebugLogsFolder('memory')} />
                    <Segmented
                        value={debug.memoryLogMode}
                        options={modeChoices}
                        onChange={mode => void setDebugModuleState({ memoryLogMode: mode })}
                        disabled={!debug.available || !debug.memoryLogEnabled}
                    />
                    <Toggle checked={debug.memoryLogEnabled} onChange={enabled => void setDebugModuleState({ memoryLogEnabled: enabled })} />
                </Row>
                <Row sub desktopOnly option={O.memoryInterval}>
                    <Segmented
                        value={String(debug.memoryIntervalMs)}
                        options={MEMORY_INTERVAL_CHOICES}
                        onChange={interval => void setDebugModuleState({ memoryIntervalMs: Number(interval) })}
                        disabled={!debug.available}
                    />
                </Row>
            </Reveal>
        </Group>
    );
};

export default DeveloperPage;
