// src/services/appUpdate/updateChannel.ts
//
// 安卓端的应用内更新通道：读一份静态 JSON，比版本号，下载 APK，交给系统安装器。
//
// 下载与安装都由 cordova-plugin-apkupdater 完成（它已经编进包里）：它把 APK 存在应用私有目录，
// 装的时候用 de.kolbasa.apkupdater 的 FileProvider 交给系统，包名与签名对不上会被系统直接拒掉，
// 所以这里不需要自己再校验一遍签名。
//
// 数据来自哪：一份 update.json，字段见 UpdateManifest。多个地址按顺序试，第一个拿到的为准；
// 全部失败才算失败。地址都走 HTTPS，换了域名只要改 SOURCES 一处。

import { registerPlugin } from '@capacitor/core';
import { isCapacitorAndroid } from '../../platform/runtime';

export type UpdateManifest = {
    /** 版本名，例如 0.2.13。 */
    version: string;
    /** 版本号，比较用的是这个，不是版本名。 */
    versionCode: number;
    /** APK 的直链，必须是 https。 */
    apk: string;
    /** 字节数，用来在下载前说清楚有多大。 */
    size: number;
    /** 备用下载地址（镜像），主地址慢或失败时按顺序换。 */
    mirrors?: string[];
    /** 安装包的 SHA-256，下完在原生侧核对，防止镜像被换包。 */
    sha256?: string;
    /**
     * 这一版改了什么，一条一行。
     * 写法固定成「新增 / 修复 / 优化 + 具体功能」，是给用户看的话；
     * 别把开发过程里的原话、内部代号、域名贴进来。
     */
    notes?: string[];
    /** 发版时间，ISO 字符串，只用于展示。 */
    publishedAt?: string;
};

export type UpdateCheck =
    | { ok: true; manifest: UpdateManifest; current: number; newer: boolean }
    | { ok: false; error: 'unsupported' | 'network' | 'malformed' };

/**
 * 清单地址：全部并行拉，取版本号最高的那一份。
 *
 * 头三个是 jsDelivr 的各种入口（含国内加速域名）——GitHub Pages 和 github.com 在国内大概率
 * 整条不通，jsDelivr 的加速域名是唯一稳的那个，所以排前面；ghfast 这类 GitHub 反代再兜一层；
 * 官网和仓库发布放最后，它们只在能出国的时候才有用。
 */
const SOURCES = [
    'https://cdn.jsdmirror.com/gh/Jokehjh/huanhu-site@main/update.json',
    'https://jsd.onmicrosoft.cn/gh/Jokehjh/huanhu-site@main/update.json',
    'https://fastly.jsdelivr.net/gh/Jokehjh/huanhu-site@main/update.json',
    'https://cdn.jsdelivr.net/gh/Jokehjh/huanhu-site@main/update.json',
    'https://ghfast.top/https://raw.githubusercontent.com/Jokehjh/huanhu-site/main/update.json',
    'https://jokehjh.github.io/huanhu-site/update.json',
    'https://github.com/Jokehjh/Huanhu-Android/releases/latest/download/update.json',
];

const FETCH_TIMEOUT_MS = 9000;

type ApkUpdaterApi = {
    getInstalledVersion: () => Promise<{ version?: { code?: number; name?: string } }>;
    download: (url: string, options?: { onDownloadProgress?: (event: { progress?: number }) => void }) => Promise<unknown>;
    stop: () => Promise<void>;
    getDownloadedUpdate: () => Promise<{ version?: { code?: number } } | null>;
    install: () => Promise<void>;
    canRequestPackageInstalls?: () => Promise<boolean>;
    openInstallSetting?: () => Promise<boolean>;
};

/** 本应用自带的原生更新插件（见 android/.../JokeUpdaterPlugin.java）。 */
type JokeUpdaterApi = {
    download: (options: { url: string; urls?: string[]; fileName?: string; lanes?: number; sha256?: string }) => Promise<{ path: string; size?: number; versionCode?: number; source?: string }>;
    install: (options?: { path?: string }) => Promise<void>;
    canInstall: () => Promise<{ granted?: boolean }>;
    openInstallSettings: () => Promise<void>;
    stop: () => Promise<void>;
    downloaded: () => Promise<{ path?: string; versionCode?: number }>;
    addListener: (event: 'downloadProgress', handler: (data: { progress?: number }) => void) => Promise<{ remove: () => void }>;
};

const nativeUpdater = (): JokeUpdaterApi | null => {
    if (!isCapacitorAndroid()) return null;
    try {
        return registerPlugin<JokeUpdaterApi>('JokeUpdater');
    } catch {
        return null;
    }
};

/** 上一次下载好的安装包路径，交给系统安装器时要用。 */
let downloadedApkPath = '';

const updater = (): ApkUpdaterApi | null => {
    const api = (window as unknown as { ApkUpdater?: ApkUpdaterApi }).ApkUpdater;
    return api && typeof api.download === 'function' ? api : null;
};

export const isUpdateSupported = (): boolean => isCapacitorAndroid() && (nativeUpdater() !== null || updater() !== null);

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** 只认 https 的直链，别的一律当清单坏了。 */
const httpsOrEmpty = (value: unknown): string => {
    const link = text(value);
    if (!link) return '';
    try {
        const url = new URL(link);
        return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
    } catch {
        return '';
    }
};

const normalize = (raw: unknown): UpdateManifest | null => {
    if (!raw || typeof raw !== 'object') return null;
    const item = raw as Record<string, unknown>;
    const version = text(item.version);
    const versionCode = Number(item.versionCode ?? item.version_code ?? item.code);
    const apk = httpsOrEmpty(item.apk ?? item.url);
    const size = Number(item.size ?? 0);
    if (!version || !Number.isFinite(versionCode) || versionCode <= 0 || !apk) return null;
    const notes = Array.isArray(item.notes)
        ? item.notes.filter((line): line is string => typeof line === 'string' && line.trim().length > 0).slice(0, 12)
        : [];
    // 备用地址与校验值必须跟着清单一起带上：以前这里只挑了 apk/size/notes，mirrors 和 sha256 被丢掉了，
    // 于是下载只剩清单里那一个主地址，主地址连不上就报「下载失败」，也没有校验。
    const mirrors = Array.isArray(item.mirrors)
        ? item.mirrors
            .map((entry) => httpsOrEmpty(entry))
            .filter((entry): entry is string => Boolean(entry) && entry !== apk)
            .filter((entry, index, all) => all.indexOf(entry) === index)
            .slice(0, 6)
        : [];
    const sha = text(item.sha256).toLowerCase();
    return {
        version,
        versionCode: Math.round(versionCode),
        apk,
        size: Number.isFinite(size) && size > 0 ? Math.round(size) : 0,
        mirrors,
        sha256: /^[0-9a-f]{64}$/.test(sha) ? sha : undefined,
        notes,
        publishedAt: text(item.publishedAt) || undefined,
    };
};

const fetchManifest = async (url: string): Promise<UpdateManifest | null> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
        // 同一个地址每次都当新的读：CDN 缓存十分钟，不能让「检查更新」卡在旧清单上。
        const response = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`, {
            cache: 'no-store',
            signal: controller.signal,
            headers: { accept: 'application/json' },
        });
        if (!response.ok) return null;
        return normalize(await response.json());
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
    }
};

export const installedVersionCode = async (): Promise<number> => {
    const api = updater();
    if (!api) return 0;
    try {
        const info = await api.getInstalledVersion();
        const code = Number(info?.version?.code);
        return Number.isFinite(code) ? code : 0;
    } catch {
        return 0;
    }
};

export const checkForUpdate = async (): Promise<UpdateCheck> => {
    if (!isUpdateSupported()) return { ok: false, error: 'unsupported' };
    const current = await installedVersionCode();
    // 三个通道同时拉，取版本号最高的那一份。
    //
    // 这里原来是一条一条试、取「第一个比当前版本高的」：主站 github.io 在国内经常连不上，
    // 就会退到 jsDelivr —— 而 jsDelivr 对 @main 分支的文件缓存很久（实测停在 0.3.6），
    // 再退到 GitHub latest 那条也停过 0.3.2。旧清单的版本号不高于当前，于是整个检查
    // 返回「已是最新」，软件里就永远看不到新版。并行取最大值以后，任何一条通道陈旧都拖不住更新。
    const manifests = (
        await Promise.all(SOURCES.map((source) => fetchManifest(source)))
    ).filter((item): item is UpdateManifest => Boolean(item));
    if (!manifests.length) return { ok: false, error: 'network' };
    const best = manifests.reduce((a, b) => (b.versionCode > a.versionCode ? b : a));
    return { ok: true, manifest: best, current, newer: best.versionCode > current };
};

export const downloadUpdate = async (
    manifest: UpdateManifest,
    onProgress: (value: number) => void,
): Promise<{ ok: boolean; error?: string }> => {
    const native = nativeUpdater();
    if (native) {
        let listener: { remove: () => void } | null = null;
        try {
            listener = await native.addListener('downloadProgress', (event) => {
                const value = Number(event?.progress);
                if (Number.isFinite(value)) onProgress(Math.min(1, Math.max(0, value)));
            });
            const fileName = manifest.apk.split('/').pop() || 'huanhu-update.apk';
            // 6 条连接并行取段，并且不同段走不同镜像：单个连接在 GitHub Pages 上常常只有一两百 KB/s，
            // 把几份带宽叠起来才够用。
            const result = await native.download({
                url: manifest.apk,
                urls: manifest.mirrors,
                fileName,
                lanes: 6,
                sha256: manifest.sha256,
            });
            downloadedApkPath = result?.path || '';
            onProgress(1);
            return { ok: true };
        } catch (error) {
            return { ok: false, error: error instanceof Error ? error.message : String(error) };
        } finally {
            listener?.remove();
        }
    }

    const api = updater();
    if (!api) return { ok: false, error: 'unsupported' };
    try {
        await api.download(manifest.apk, {
            onDownloadProgress: (event) => {
                const value = Number(event?.progress);
                if (Number.isFinite(value)) onProgress(Math.min(1, Math.max(0, value)));
            },
        });
        onProgress(1);
        return { ok: true };
    } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
};

/** 装：系统安装器会自己核对包名与签名，对不上就停在那里并说明原因。 */
export const installDownloaded = async (): Promise<{ ok: boolean; error?: string }> => {
    const native = nativeUpdater();
    if (native) {
        try {
            if (!downloadedApkPath) {
                const cached = await native.downloaded();
                downloadedApkPath = cached?.path || '';
            }
            await native.install(downloadedApkPath ? { path: downloadedApkPath } : {});
            return { ok: true };
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            return { ok: false, error: message };
        }
    }

    const api = updater();
    if (!api) return { ok: false, error: 'unsupported' };
    try {
        await api.install();
        return { ok: true };
    } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
};

/** Android 8+ 要求用户单独允许「安装未知应用」；查不到时不拦，交给系统安装器报错。 */
export const canInstallPackages = async (): Promise<boolean> => {
    const native = nativeUpdater();
    if (native) {
        try {
            const answer = await native.canInstall();
            return answer?.granted !== false;
        } catch {
            return true;
        }
    }
    const api = updater();
    if (!api?.canRequestPackageInstalls) return true;
    try {
        return await api.canRequestPackageInstalls();
    } catch {
        return true;
    }
};

/** 打开当前应用的「安装未知应用」系统设置；用户返回后插件会 resolve。 */
export const openInstallSettings = async (): Promise<boolean> => {
    const native = nativeUpdater();
    if (native) {
        try {
            await native.openInstallSettings();
            return true;
        } catch {
            return false;
        }
    }
    const api = updater();
    if (!api?.openInstallSetting) return false;
    try {
        return await api.openInstallSetting();
    } catch {
        return false;
    }
};

/** 下载进度到 100% 后，原生侧还可能在解析 APK；轮询确认安装包已经落盘且版本正确。 */
export const waitForDownloadedVersion = async (versionCode: number, timeoutMs = 6000): Promise<boolean> => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        const code = await downloadedVersionCode();
        if (code === versionCode) return true;
        await new Promise((resolve) => setTimeout(resolve, 400));
    }
    return false;
};

/** 上一次下到一半的包还在不在：在就可以直接装，不用重下。 */
export const downloadedVersionCode = async (): Promise<number> => {
    const native = nativeUpdater();
    if (native) {
        try {
            const cached = await native.downloaded();
            downloadedApkPath = cached?.path || '';
            const code = Number(cached?.versionCode);
            return Number.isFinite(code) ? code : 0;
        } catch {
            return 0;
        }
    }
    const api = updater();
    if (!api) return 0;
    try {
        const downloaded = await api.getDownloadedUpdate();
        const code = Number(downloaded?.version?.code);
        return Number.isFinite(code) ? code : 0;
    } catch {
        return 0;
    }
};
