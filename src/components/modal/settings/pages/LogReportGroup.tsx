import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { buildDiagnosticReport } from '../../../../utils/buildDiagnosticReport';
import { exportDiagnosticReport, type DiagnosticExportResult } from '../../../../services/exportDiagnosticReport';
import {
    clearConsoleLog,
    formatConsoleLog,
    getConsoleCaptureDurationMs,
    getConsoleCaptureStartAt,
    getConsoleLogEntries,
    isConsoleCaptureEnabled,
    setConsoleCaptureEnabled,
    subscribeToConsoleLog,
    type ConsoleLevel,
} from '../../../../utils/consoleLogBuffer';
import { clearCrashDiagnostics } from '../../../../utils/crashDiagnostics';
import { useThemeSettingsStore } from '../../../../stores/useThemeSettingsStore';
import { useConfirmDialog } from '../../../shared/useConfirmDialog';
import { Group, Row, Toggle, type SettingsGroupDef } from '../kit';

// src/components/modal/settings/pages/LogReportGroup.tsx
// 高级分组里的日志采集：出问题后一键把运行日志、崩溃记录和设备现场打包成文件，
// 走系统分享面板发给开发者；只采集本机留存的现场，不含 cookie / token / 账号信息。

const LOG_REPORT: SettingsGroupDef = { id: 'logReport', titleKey: 'options.logReportTitle' };

/**
 * console 缓冲追加到报告：先给各级别条数统计，再把错误 / 警告单独置顶列出，
 * 最后是从启动到采集的全量流水。缓冲一直在记录，不需要用户选择采集时长。
 */
const buildConsoleSection = (): string => {
    const startAt = getConsoleCaptureStartAt();
    const all = getConsoleLogEntries();
    // 只取本次采集窗口（起点之后）落进缓冲的条目；暂停定格后缓冲里留的就是这一段。
    const entries = startAt !== null ? all.filter(entry => entry.at >= startAt) : all;
    if (entries.length === 0) return '';

    const counts: Record<ConsoleLevel, number> = { log: 0, info: 0, warn: 0, error: 0, debug: 0 };
    entries.forEach(entry => { counts[entry.level] += 1; });

    const issues = entries.filter(entry => entry.level === 'error' || entry.level === 'warn');
    const durationMs = getConsoleCaptureDurationMs();
    const durationLabel = durationMs === null ? 'n/a' : `${Math.floor(durationMs / 1000)}s`;
    const summary = `total=${entries.length} capture=${durationLabel} error=${counts.error} warn=${counts.warn} log=${counts.log} info=${counts.info} debug=${counts.debug}`;

    let section = `\n\nconsole summary: ${summary}`;
    if (issues.length > 0) {
        section += `\n\`\`\`text\nerrors & warnings:\n${formatConsoleLog(issues)}\n\`\`\``;
    }
    section += `\n\`\`\`text\nconsole session log:\n${formatConsoleLog(entries)}\n\`\`\``;
    return section;
};

const LogReportGroup: React.FC = () => {
    const { t } = useTranslation();
    const isDaylight = useThemeSettingsStore(state => state.isDaylight);
    const { ask, dialog } = useConfirmDialog(isDaylight);

    const [busy, setBusy] = useState(false);
    const [outcome, setOutcome] = useState<DiagnosticExportResult | 'error' | null>(null);

    // 采集开关：开着就在后台记日志；关掉即暂停并定格本次时长，留存的日志可再分享。
    const capturing = useSyncExternalStore(subscribeToConsoleLog, isConsoleCaptureEnabled);
    const onToggleCapture = (next: boolean) => setConsoleCaptureEnabled(next);

    // 采集开着时每秒刷新一次时长；暂停后定格，不再跳秒。
    const [, setTick] = useState(0);
    useEffect(() => {
        if (!capturing) return undefined;
        const timer = window.setInterval(() => setTick(n => n + 1), 1000);
        return () => window.clearInterval(timer);
    }, [capturing]);

    const durationMs = getConsoleCaptureDurationMs();
    const durationSeconds = durationMs === null ? null : Math.floor(durationMs / 1000);
    const captureHint = capturing
        ? (durationSeconds !== null ? t('options.logReportCaptureRunning', { n: durationSeconds }) : t('options.logReportCaptureDesc'))
        : (durationSeconds !== null ? t('options.logReportCapturePaused', { n: durationSeconds }) : t('options.logReportCaptureDesc'));

    /**
     * 综合诊断报告 + 会话 console 日志流水一起打包。
     * 报告本体已经包含崩溃记录、播放连续性、帧耗时、设备现场；这里补上 console 缓冲里
     * 还没进崩溃列表的普通运行日志。
     */
    const onExport = async () => {
        if (busy) return;
        setBusy(true);
        setOutcome(null);
        try {
            const report = await buildDiagnosticReport();
            const content = report + buildConsoleSection();
            const result = await exportDiagnosticReport(content, t('options.logReportShareTitle'));
            setOutcome(result);
        } catch (error) {
            console.warn('[LogReport] export failed', error);
            setOutcome('error');
        } finally {
            setBusy(false);
        }
    };

    const onClear = async () => {
        const ok = await ask({
            title: t('options.logReportClearConfirmTitle'),
            description: t('options.logReportClearConfirmDesc'),
            confirmText: t('options.logReportClearConfirm'),
            confirmVariant: 'danger',
        });
        if (!ok) return;
        clearConsoleLog();
        await clearCrashDiagnostics();
        setOutcome(null);
    };

    const outcomeText = (() => {
        if (outcome === 'shared') return t('options.logReportShared');
        if (outcome === 'downloaded') return t('options.logReportDownloaded');
        if (outcome === 'error') return t('options.logReportError');
        return null;
    })();

    return (
        <Group def={LOG_REPORT} foot={t('options.logReportDesc')}>
            <Row label={t('options.logReportCapture')} hint={captureHint}>
                <Toggle checked={capturing} onChange={onToggleCapture} />
            </Row>

            <Row
                label={busy ? t('options.logReportExporting') : t('options.logReportExport')}
                hint={t('options.logReportExportDesc')}
                disabled={busy}
                onClick={() => void onExport()}
            />

            <Row
                label={t('options.logReportClear')}
                hint={t('options.logReportClearDesc')}
                onClick={() => void onClear()}
            />

            {outcomeText && (
                <p className="mx-5 mb-3 mt-1 text-[12px] leading-4 text-[color:var(--st-t3)]">{outcomeText}</p>
            )}

            {dialog}
        </Group>
    );
};

export default LogReportGroup;
