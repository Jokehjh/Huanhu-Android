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
    /** stale：网络全不通，用的是上一次存下来的清单，可能不是最新。 */
    | { ok: true; manifest: UpdateManifest; current: number; newer: boolean; stale?: boolean }
    | { ok: false; error: 'unsupported' | 'network' | 'malformed' };

/**
 * 清单地址：全部并行拉，取版本号最高的那一份。
 *
 * 国内能不能连上，看的不是协议而是这些域名这一跳通不通，而且今天通不代表明天通，
 * 所以这里不押一个「主站」，而是把所有还活着的入口一次全发出去（单份清单只有 1 KB 出头，
 * 十几条并发也就几十 KB），任何一条回来就够用：
 *
 * - jsDelivr 家族的四个域名（jsdmirror / onmicrosoft 都是国内加速入口，fastly 与 testingcf 走不同节点）
 *   —— 它们走的是 CDN，比 GitHub 反代快一个量级，排前面；
 * - 三个 GitHub 反代直接读 raw（反代时会 302 到 raw.githubusercontent，插件在原生侧自己跟跳转）；
 * - 官网 Pages 与 Releases 的 latest/download 各兜一层，能出国的时候它们最准。
 *
 * 顺序只影响「谁先回来」，正确性由「取最高版本号」保证：任何一条给的版本比当前新，就一定真有新版；
 * 反过来某一条陈旧（CDN 缓存），也不会把整个检查判成「已是最新」。
 */
const SOURCES = [
    // jsDelivr 家族走 CDN，国内通常比 GitHub 反代快得多。这里用 @latest（对应最新的 tag）
    // 而不是 @main：@main 的缓存能挂十二小时，实测过停在 0.3.66；@latest 每次发版都会指向新 tag，
    // 文件内容随之变化，缓存不再成为问题。
    'https://cdn.jsdmirror.com/gh/Jokehjh/huanhu-site@latest/update.json',
    'https://jsd.onmicrosoft.cn/gh/Jokehjh/huanhu-site@latest/update.json',
    'https://fastly.jsdelivr.net/gh/Jokehjh/huanhu-site@latest/update.json',
    'https://testingcf.jsdelivr.net/gh/Jokehjh/huanhu-site@latest/update.json',
    'https://cdn.jsdelivr.net/gh/Jokehjh/huanhu-site@latest/update.json',
    // 三种 GitHub 反代直接读 raw，这几种是「刚推上去就能看到」的，用来兜住 CDN 的缓存期。
    'https://gh-proxy.com/https://raw.githubusercontent.com/Jokehjh/huanhu-site/main/update.json',
    'https://ghfast.top/https://raw.githubusercontent.com/Jokehjh/huanhu-site/main/update.json',
    'https://ghproxy.net/https://raw.githubusercontent.com/Jokehjh/huanhu-site/main/update.json',
    // 官网 Pages 与 Releases 的 latest/download：能出国时它们最准。
    'https://jokehjh.github.io/huanhu-site/update.json',
    'https://github.com/Jokehjh/Huanhu-Android/releases/latest/download/update.json',
    // @main 留一条：其它都失手时它至少能答出个版本，哪怕稍旧。
    'https://cdn.jsdelivr.net/gh/Jokehjh/huanhu-site@main/update.json',
];

// 一份清单 1 KB 出头，正常一两秒就回来；六秒还没回来的源基本就是这一跳不通了。
const FETCH_TIMEOUT_MS = 6000;
/** 上一次成功拿到的清单：所有地址都不通时用它顶上，总比一句「连不上」有用。 */
const CACHE_KEY = 'huanhu_update_manifest_v2';
/** 官网安装包在仓库的 assets/ 目录下，版本号在文件名里，所以这三种地址可以按文件名直接拼出来。 */
const ASSET_BASES = [
    'https://cdn.jsdmirror.com/gh/Jokehjh/huanhu-site@main/assets/',
    'https://jsd.onmicrosoft.cn/gh/Jokehjh/huanhu-site@main/assets/',
    'https://fastly.jsdelivr.net/gh/Jokehjh/huanhu-site@main/assets/',
];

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
    /** 原生侧并发取清单：绕开 WebView 的 DNS 与 CORS，每条地址各自短超时。 */
    fetchManifest?: (options: { urls: string[]; timeoutMs?: number }) => Promise<{ items?: { url?: string; body?: string }[]; ms?: number }>;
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

/** 一条地址的兜底拉法：没有原生通道时（网页版、桌面版）走浏览器的 fetch。 */
const fetchText = async (url: string): Promise<string | null> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
        // 同一个地址每次都当新的读：CDN 可能缓存几分钟，不能让「检查更新」卡在旧清单上。
        const response = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`, {
            cache: 'no-store',
            signal: controller.signal,
            headers: { accept: 'application/json' },
        });
        if (!response.ok) return null;
        return await response.text();
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
    }
};

/**
 * 同时问所有地址，拿回能解析的清单。
 *
 * 原生通道（JokeUpdater.fetchManifest）先跑：它在 Java 侧并发开连接，每条地址各自 6 秒超时，
 * 不受 WebView 的 DNS 缓存和跨域限制，也不受「页面在后台被限流」影响；
 * 原生通道不可用时退回浏览器 fetch，逻辑一样。
 */
const collectManifests = async (): Promise<UpdateManifest[]> => {
    const native = nativeUpdater();
    const bodies: string[] = [];
    if (native?.fetchManifest) {
        try {
            const answer = await native.fetchManifest({ urls: SOURCES, timeoutMs: FETCH_TIMEOUT_MS });
            for (const item of answer?.items ?? []) {
                const body = typeof item?.body === 'string' ? item.body : '';
                if (body) bodies.push(body);
            }
        } catch {
            // 原生通道自己出错就交给下面的 fetch。
        }
    }
    if (!bodies.length) {
        const texts = await Promise.all(SOURCES.map((source) => fetchText(source)));
        for (const body of texts) if (body) bodies.push(body);
    }
    const manifests: UpdateManifest[] = [];
    for (const body of bodies) {
        try {
            const parsed = normalize(JSON.parse(body) as unknown);
            if (parsed) manifests.push(parsed);
        } catch {
            // 这一条不是 JSON（多半是被网关换成了错误页），跳过。
        }
    }
    return manifests;
};

type CachedManifest = { manifest: UpdateManifest; savedAt: number };

const readCache = (): CachedManifest | null => {
    try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as CachedManifest;
        const manifest = normalize(parsed?.manifest);
        if (!manifest || !Number.isFinite(Number(parsed?.savedAt))) return null;
        return { manifest, savedAt: Number(parsed.savedAt) };
    } catch {
        return null;
    }
};

const writeCache = (manifest: UpdateManifest): void => {
    try {
        localStorage.setItem(CACHE_KEY, JSON.stringify({ manifest, savedAt: Date.now() }));
    } catch {
        // 存不下就算了，下次再取。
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
    // 十几条通道同时拉，取版本号最高的那一份。
    //
    // 这里原来是一条一条试、取「第一个比当前版本高的」：主站 github.io 在国内经常连不上，
    // 就会退到 jsDelivr —— 而 jsDelivr 对 @main 分支的文件缓存很久（实测停在 0.3.6），
    // 再退到 GitHub latest 那条也停过 0.3.2。旧清单的版本号不高于当前，于是整个检查
    // 返回「已是最新」，软件里就永远看不到新版。并行取最大值以后，任何一条通道陈旧都拖不住更新。
    let manifests = await collectManifests();
    if (!manifests.length) {
        // 一轮全灭多半是这一瞬间网络抖动或 DNS 刚恢复：等半秒再问一遍，别让用户手点第二次。
        await new Promise((resolve) => setTimeout(resolve, 500));
        manifests = await collectManifests();
    }
    if (!manifests.length) {
        // 一条都没回来：用上一次存下的清单顶上（有就还能提示新版，没有才报网络不通）。
        const cached = readCache();
        if (cached) {
            return {
                ok: true,
                manifest: cached.manifest,
                current,
                newer: cached.manifest.versionCode > current,
                stale: true,
            };
        }
        return { ok: false, error: 'network' };
    }
    const best = manifests.reduce((a, b) => (b.versionCode > a.versionCode ? b : a));
    writeCache(best);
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
            // 安装包同时躺在官网仓库的 assets/ 里，文件名带版本号，所以可以从文件名直接拼出
            // jsDelivr 的直链。它们在国内是 CDN 节点，通常比 GitHub 反代快好几倍，
            // 放在 mirrors 最前面：分段下载会先量速，快的源优先，慢的只在快源失手时兜底。
            const derived = /^[A-Za-z0-9._-]+\.apk$/i.test(fileName)
                ? ASSET_BASES.map((base) => `${base}${fileName}`)
                : [];
            const mirrorList = Array.from(new Set([...derived, ...(manifest.mirrors ?? [])]))
                .filter((entry) => entry !== manifest.apk)
                .slice(0, 8);
            // 6 条连接并行取段，并且不同段走不同镜像：单个连接在 GitHub Pages 上常常只有一两百 KB/s，
            // 把几份带宽叠起来才够用。
            const result = await native.download({
                url: manifest.apk,
                urls: mirrorList,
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
