import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, RefreshCw } from 'lucide-react';
import { Button, Progress, Row, Status } from '../modal/settings/kit';
import {
    canInstallPackages,
    checkForUpdate,
    downloadUpdate,
    downloadedVersionCode,
    installDownloaded,
    isUpdateSupported,
    openInstallSettings,
    stopDownload,
    waitForDownloadedVersion,
    type UpdateManifest,
} from '../../services/appUpdate/updateChannel';

// src/components/appUpdate/AboutUpdateRow.tsx
// 关于页里的「版本更新」一行：进来静默问一次清单，有新版才换成「下载更新」。
// 下载时这一行下面走一条进度，下完自动拉起系统安装器；若系统要求授权，再引导去设置。

type Phase =
    | { kind: 'idle' }
    | { kind: 'checking' }
    | { kind: 'latest' }
    | { kind: 'available'; manifest: UpdateManifest }
    | { kind: 'downloading'; manifest: UpdateManifest; progress: number }
    | { kind: 'ready'; manifest: UpdateManifest }
    | { kind: 'installing'; manifest: UpdateManifest }
    | { kind: 'permission'; manifest: UpdateManifest }
    | { kind: 'error'; reason: 'network' | 'malformed' | 'download' | 'install'; manifest?: UpdateManifest };

const megabytes = (bytes: number): string => (bytes > 0 ? `${(bytes / 1048576).toFixed(1)} MB` : '');

export const AboutUpdateRow: React.FC = () => {
    const { t } = useTranslation();
    const supported = isUpdateSupported();
    const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
    // 这次检查是不是全部通道都没通、用的是上次存下的清单：是的话在下面补一句说明。
    const [stale, setStale] = useState(false);
    const mounted = useRef(true);
    // 每次检查拿一个号，只认最后发起的那一次，避免手点和静默检查的结论互相覆盖。
    const attempt = useRef(0);
    // 下载任务可能在进度 100% 后仍在解析 APK；用序号和安装标记防止旧回调覆盖新状态。
    const downloadSeq = useRef(0);
    const installStarted = useRef(false);
    // 真的有一笔下载在跑吗：按钮虽然藏起来了，但「检查更新」或离开页面时得知道要先停掉它。
    const downloading = useRef(false);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            // 页面关了就别继续占着网络：分段都留在缓存里，下次进来接着下。
            if (downloading.current) void stopDownload();
        };
    }, []);

    // 从系统安装器返回时，把「正在打开安装器」恢复成可再次点击的就绪态。
    useEffect(() => {
        const onVisible = () => {
            if (document.visibilityState !== 'visible') return;
            setPhase((current) => (
                current.kind === 'installing'
                    ? { kind: 'ready', manifest: current.manifest }
                    : current
            ));
        };
        document.addEventListener('visibilitychange', onVisible);
        return () => document.removeEventListener('visibilitychange', onVisible);
    }, []);

    const check = useCallback(async (manual: boolean) => {
        if (!supported) return;
        if (downloading.current) {
            downloading.current = false;
            await stopDownload();
        }
        const token = ++attempt.current;
        downloadSeq.current += 1;
        installStarted.current = false;
        if (manual) setPhase({ kind: 'checking' });
        const answer = await checkForUpdate({ force: manual });
        if (!mounted.current || token !== attempt.current) return;
        if (!answer.ok) {
            // 只要这台机器连上过服务器，就绝不再甩一句「连不上」：静默回 idle，手点重试即可。
            if (manual && !answer.silent) {
                setPhase({ kind: 'error', reason: answer.error === 'unsupported' ? 'network' : answer.error });
            } else {
                setPhase({ kind: 'idle' });
            }
            return;
        }
        setStale(Boolean(answer.stale));
        if (!answer.newer) { setPhase({ kind: 'latest' }); return; }
        // 上次下到一半的包还在，就直接给「安装更新」。
        const downloaded = await downloadedVersionCode();
        if (!mounted.current || token !== attempt.current) return;
        setPhase(downloaded === answer.manifest.versionCode
            ? { kind: 'ready', manifest: answer.manifest }
            : { kind: 'available', manifest: answer.manifest });
    }, [supported]);

    useEffect(() => { void check(false); }, [check]);

    const install = useCallback(async (manifest: UpdateManifest) => {
        if (!mounted.current) return;
        installStarted.current = true;
        setPhase({ kind: 'installing', manifest });

        const canInstall = await canInstallPackages();
        if (!mounted.current) return;
        if (!canInstall) {
            setPhase({ kind: 'permission', manifest });
            return;
        }

        const result = await installDownloaded();
        if (!mounted.current) return;
        if (!result.ok) setPhase({ kind: 'error', reason: 'install' });
        // 成功时不改状态：系统安装器已经盖在上面了，回来这一页也已经换了版本。
    }, []);

    const requestPermissionAndInstall = useCallback(async (manifest: UpdateManifest) => {
        setPhase({ kind: 'installing', manifest });
        const opened = await openInstallSettings();
        if (!mounted.current) return;
        if (!opened) {
            setPhase({ kind: 'permission', manifest });
            return;
        }
        // 系统设置刚打开时授权还没发生；等主人在设置里打开开关、回到应用后自动继续，
        // 不必再点一次按钮。设置页在前台时定时器会暂停，回来后自然继续轮询。
        const deadline = Date.now() + 90_000;
        let granted = await canInstallPackages();
        while (!granted && Date.now() < deadline) {
            await new Promise((resolve) => setTimeout(resolve, 700));
            if (!mounted.current) return;
            granted = await canInstallPackages();
        }
        if (!mounted.current) return;
        if (!granted) {
            setPhase({ kind: 'permission', manifest });
            return;
        }
        await install(manifest);
    }, [install]);

    const startDownload = async (manifest: UpdateManifest) => {
        // 正在下就别再开一笔：两笔同时跑等于把同一个文件写两遍。
        if (downloading.current) return;
        const seq = ++downloadSeq.current;
        installStarted.current = false;
        downloading.current = true;
        setPhase({ kind: 'downloading', manifest, progress: 0 });

        let fullProgressTimer: number | undefined;
        // 兜底看门狗：进度到了 99% 以上，若连续 45 秒一个字节都没再动，才断定这一笔卡死，
        // 主动停掉并给出「接着下载」。只要还在持续收字节就不断重置，慢但在走的下载不会被误杀。
        let stallTimer: number | undefined;
        const armStallTimer = () => {
            if (stallTimer !== undefined) window.clearTimeout(stallTimer);
            stallTimer = window.setTimeout(async () => {
                if (!mounted.current || seq !== downloadSeq.current || installStarted.current) return;
                await stopDownload();
                downloading.current = false;
                if (!mounted.current || seq !== downloadSeq.current || installStarted.current) return;
                setPhase({ kind: 'error', reason: 'download', manifest });
            }, 45000);
        };
        const result = await downloadUpdate(manifest, (value, reset) => {
            if (!mounted.current || seq !== downloadSeq.current) return;
            setPhase((current) => (current.kind === 'downloading' ? { ...current, progress: value } : current));
            // 只要还在持续收字节（含换源重置后的新下载），就把看门狗往后顺延；
            // 连续 45 秒一个字节都不动才判定卡死。
            armStallTimer();

            // 原生进度到 100% 后，下载 Promise 还可能在解析 APK。若文件已落盘且版本正确，
            // 不必继续等回调，直接进入安装流程；旧 Promise 稍后结束时用 installStarted 挡住。
            if (value >= 1 && fullProgressTimer === undefined) {
                fullProgressTimer = window.setTimeout(async () => {
                    if (!mounted.current || seq !== downloadSeq.current || installStarted.current) return;
                    const ready = await waitForDownloadedVersion(manifest.versionCode);
                    if (!mounted.current || seq !== downloadSeq.current || installStarted.current) return;
                    if (ready) void install(manifest);
                }, 1200);
            }
        });

        if (fullProgressTimer !== undefined) window.clearTimeout(fullProgressTimer);
        if (stallTimer !== undefined) window.clearTimeout(stallTimer);
        downloading.current = false;
        if (!mounted.current || seq !== downloadSeq.current || installStarted.current) return;

        if (result.ok) {
            void install(manifest);
            return;
        }

        // 下载回调报错时，也可能文件已经完整落盘；先核对版本，避免误报下载失败。
        const downloaded = await downloadedVersionCode();
        if (!mounted.current || seq !== downloadSeq.current || installStarted.current) return;
        if (downloaded === manifest.versionCode) {
            void install(manifest);
            return;
        }
        setPhase({ kind: 'error', reason: 'download', manifest });
    };

    if (!supported) {
        return <Row label={t('about.update')} hint={t('about.updateUnsupported')} />;
    }

    const manifest = phase.kind === 'available'
        || phase.kind === 'error'
        || phase.kind === 'downloading'
        || phase.kind === 'ready'
        || phase.kind === 'installing'
        || phase.kind === 'permission'
        ? phase.manifest
        : null;

    const status = (() => {
        switch (phase.kind) {
            case 'checking': return <Status>{t('about.updateChecking')}</Status>;
            case 'latest': return <Status tone="ok">{t('about.updateLatest')}</Status>;
            case 'available': return <Status tone="warn">{t('about.updateAvailable', { version: phase.manifest.version })}</Status>;
            case 'downloading':
                return (
                    <Status tone="warn">
                        {phase.progress >= 0.999
                            ? t('about.updateVerifying')
                            : t('about.updateDownloading', { percent: Math.round(phase.progress * 100) })}
                    </Status>
                );
            case 'ready': return <Status tone="warn">{t('about.updateReady')}</Status>;
            case 'installing': return <Status tone="warn">{t('about.updateInstalling')}</Status>;
            case 'permission': return <Status tone="error">{t('about.updatePermission')}</Status>;
            case 'error': return <Status tone="error">{t(`about.updateError.${phase.reason}`)}</Status>;
            default: return <Status>{t('about.updateIdle')}</Status>;
        }
    })();

    const action = (() => {
        if (phase.kind === 'checking' || phase.kind === 'downloading') return null;
        if (phase.kind === 'available') {
            return (
                <Button icon={Download} variant="primary" onClick={() => void startDownload(phase.manifest)}>
                    {t('about.updateDownload')}
                </Button>
            );
        }
        if (phase.kind === 'ready' || phase.kind === 'installing') {
            return (
                <Button icon={Download} variant="primary" onClick={() => void install(phase.manifest)}>
                    {t('about.updateInstall')}
                </Button>
            );
        }
        if (phase.kind === 'permission') {
            return (
                <Button icon={Download} variant="primary" onClick={() => void requestPermissionAndInstall(phase.manifest)}>
                    {t('about.updateOpenSettings')}
                </Button>
            );
        }
        if (phase.kind === 'error' && phase.manifest) {
            // 包已经下好、只是没装起来：再拉一次系统安装器，不用重下 19MB。
            if (phase.reason === 'install') {
                return (
                    <Button icon={Download} variant="primary" onClick={() => void install(phase.manifest as UpdateManifest)}>
                        {t('about.updateReinstall', { defaultValue: '再试一次安装' })}
                    </Button>
                );
            }
            // 没下完就再来一遍：已下的字节还在，这一遍从断点接着下，不会回到 0。
            return (
                <Button icon={RefreshCw} onClick={() => void startDownload(phase.manifest as UpdateManifest)}>
                    {t('about.updateRedownload', { defaultValue: '接着下载' })}
                </Button>
            );
        }
        return (
            <Button icon={RefreshCw} onClick={() => void check(true)}>
                {phase.kind === 'error' ? t('about.updateRetry') : t('about.updateCheck')}
            </Button>
        );
    })();

    return (
        <Row
            label={t('about.update')}
            hint={manifest ? megabytes(manifest.size) : undefined}
            below={(
                <>
                    {phase.kind === 'downloading' ? (
                        <div className="pt-2">
                            <Progress value={phase.progress}>{`${Math.round(phase.progress * 100)}%`}</Progress>
                        </div>
                    ) : null}
                    {stale && phase.kind === 'available' ? (
                        <p className="pt-1 text-xs leading-[19px] text-[color:var(--st-t3)]">{t('about.updateOfflineNote')}</p>
                    ) : null}
                    {manifest && manifest.notes && manifest.notes.length > 0 && phase.kind !== 'downloading' ? (
                        <ul className="flex flex-col gap-1 pt-1 text-xs leading-[19px] text-[color:var(--st-t2)]">
                            {manifest.notes.map((line, index) => (
                                <li key={index} className="flex gap-1.5">
                                    <span aria-hidden className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[var(--st-t3)]" />
                                    <span className="min-w-0">{line}</span>
                                </li>
                            ))}
                        </ul>
                    ) : null}
                </>
            )}
        >
            <span className="flex min-w-0 items-center gap-3">
                {status}
                {action}
            </span>
        </Row>
    );
};

export default AboutUpdateRow;
