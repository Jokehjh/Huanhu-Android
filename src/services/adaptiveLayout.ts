// src/services/adaptiveLayout.ts
//
// 「自适应屏幕分辨率」开关的服务层。
//
// 真实状态存在原生 SharedPreferences 里（AdaptiveLayout.isEnabled），JS 侧只能异步经
// FoliaNative 桥读回来。为避免设置页打开时 UI 干等原生回包（冷启动 / 主线程繁忙时原生
// 往返可能被节流），这里在 localStorage 留一份最近一次确认的状态作为首帧兜底：原生读到
// 真实值后再覆盖，读不到就用缓存，开关永远不空占位。

export const ADAPTIVE_LAYOUT_STORAGE_KEY = 'folia_android_adaptive_layout';

type AdaptiveLayoutBridge = {
    getAdaptiveLayout?: () => Promise<{ enabled?: boolean }>;
    setAdaptiveLayout?: (options: { enabled: boolean }) => Promise<unknown>;
};

/** 原生读取最多等这么久；超时就用本地兜底值，不把开关一直留在占位上。 */
const NATIVE_READ_TIMEOUT_MS = 500;

const getNativeBridge = (): AdaptiveLayoutBridge | null => {
    if (typeof window === 'undefined') return null;
    return (window as unknown as {
        Capacitor?: { Plugins?: { FoliaNative?: AdaptiveLayoutBridge } };
    }).Capacitor?.Plugins?.FoliaNative ?? null;
};

/** 同步读本地兜底缓存；读不到按关闭。 */
export const readStoredAdaptiveLayout = (): boolean => {
    if (typeof window === 'undefined') return false;
    try {
        return localStorage.getItem(ADAPTIVE_LAYOUT_STORAGE_KEY) === 'true';
    } catch {
        return false;
    }
};

/** 写本地兜底缓存；存不下来也不能让开关当场失效。 */
export const writeStoredAdaptiveLayout = (enabled: boolean): void => {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(ADAPTIVE_LAYOUT_STORAGE_KEY, enabled ? 'true' : 'false');
    } catch {
        // ignore
    }
};

/**
 * 读原生真实状态。桥缺失、方法缺失、同步抛错、回包悬挂 / 拒绝都一律回退到兜底值，
 * 调用方永远拿到一个确定的布尔，不会因为 Promise 悬挂把开关卡在占位。
 */
export const readNativeAdaptiveLayout = (fallback: boolean): Promise<boolean> => {
    const bridge = getNativeBridge();
    const method = bridge?.getAdaptiveLayout;
    if (typeof method !== 'function') return Promise.resolve(fallback);

    const deadline = new Promise<boolean>(resolve => {
        setTimeout(() => resolve(fallback), NATIVE_READ_TIMEOUT_MS);
    });

    let result: Promise<{ enabled?: boolean }>;
    try {
        result = Promise.resolve(method.call(bridge)).then(value => ({ enabled: Boolean(value?.enabled) }));
    } catch {
        return Promise.resolve(fallback);
    }

    return Promise.race([result, deadline])
        .then(({ enabled }) => enabled)
        .catch(() => fallback);
};

/** 套用开关到原生；返回是否成功（失败调用方可以回滚 UI）。这里不抛异常。 */
export const applyNativeAdaptiveLayout = (enabled: boolean): Promise<boolean> => {
    const bridge = getNativeBridge();
    const method = bridge?.setAdaptiveLayout;
    if (typeof method !== 'function') return Promise.resolve(false);
    return Promise.resolve(method.call(bridge, { enabled }))
        .then(() => true)
        .catch(() => false);
};
