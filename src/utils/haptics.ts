// 队列/按钮的轻触觉反馈。Android WebView 支持 navigator.vibrate，
// 只需 VIBRATE 普通权限（安装即授予，不弹运行时授权框）。
// 不支持的环境（iOS/桌面/未授权）静默忽略，不影响功能。

export type HapticStyle = 'light' | 'medium' | 'heavy';

const DURATION: Record<HapticStyle, number> = {
    light: 8,
    medium: 14,
    heavy: 22,
};

export function haptic(style: HapticStyle = 'light'): void {
    try {
        if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
        navigator.vibrate(DURATION[style] ?? DURATION.light);
    } catch {
        // 某些 ROM 禁用震动或权限被拒：忽略，按钮逻辑照常。
    }
}
