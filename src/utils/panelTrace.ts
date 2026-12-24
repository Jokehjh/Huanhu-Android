// src/utils/panelTrace.ts
// 播放面板开/关轨迹的轻量环形缓冲，专供真机复现「面板 X 关不掉」时定位：
// 哪条路径写了 isPanelOpen、写入前后的值、调用点栈。只保留最近若干条，随诊断报告一并导出。
// 临时诊断代码，定位完根因后可连同读取入口一起删除。

export interface PanelTraceEntry {
    at: number;
    /** 写入路径：disc-player-x / backdrop-click / doc-pointerup / escape / effect / ... */
    source: string;
    /** 写入前的面板状态。 */
    prev: boolean;
    /** 写入后的面板状态（resolve 后的目标值）。 */
    next: boolean;
    /** 调用点附近的简短栈片段，便于认出是哪个组件触发。 */
    stack: string;
}

const LIMIT = 120;
let entries: PanelTraceEntry[] = [];

/** 取最近一帧栈里最能认出调用点的两行（去掉无用的框架内帧）。 */
const shortStack = (): string => {
    try {
        const raw = new Error().stack ?? '';
        const frames = raw.split('\n').slice(1).map(line => line.trim());
        const kept = frames
            .filter(line => line.includes('/src/') || line.includes('\\src\\'))
            .slice(0, 3)
            .map(line => line.replace(/^at\s+/, ''));
        return kept.join(' | ');
    } catch {
        return '';
    }
};

export const recordPanelTrace = (source: string, prev: boolean, next: boolean): void => {
    try {
        entries.push({ at: Date.now(), source, prev, next, stack: shortStack() });
        if (entries.length > LIMIT) entries = entries.slice(-LIMIT);
    } catch {
        // 诊断缓冲绝不能影响主流程。
    }
};

export const getPanelTraceEntries = (): readonly PanelTraceEntry[] => entries;
