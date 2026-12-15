// src/components/floating-player/playerHandoff.ts
// 点歌词进播放页的那一手：一次纯淡入，不垫任何颜色。
//
// 用的是浏览器自己的 View Transition：换页那一刻，旧画面、新页面各留一张快照，
// 旧的那张 180ms 退掉，新的那张 320ms 慢慢显出来——中间没有黑、没有白、没有灰，
// 也没有封面飞过去，只是这一页渐渐露出来。快照在合成层上，跑起来不占主线程。
// 设备不支持（或开了减弱动态效果）就直接换页，同样不会闪什么。

const OLD_MS = 180;
const NEW_MS = 320;
const STYLE_ID = 'hh-player-handoff-style';

type ViewTransitionDocument = Document & {
    startViewTransition?: (update: () => void | Promise<void>) => { finished: Promise<void> };
};

const prefersReducedMotion = () => typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const ensureTransitionStyle = () => {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
        ::view-transition-old(root),
        ::view-transition-new(root) { animation: none; mix-blend-mode: normal; }
        ::view-transition-old(root) {
            animation: hh-page-out ${OLD_MS}ms cubic-bezier(0.4, 0, 0.2, 1) forwards;
        }
        ::view-transition-new(root) {
            animation: hh-page-in ${NEW_MS}ms cubic-bezier(0.22, 0.61, 0.16, 1) forwards;
        }
        @keyframes hh-page-out { from { opacity: 1; } to { opacity: 0; } }
        @keyframes hh-page-in { from { opacity: 0; } to { opacity: 1; } }
    `;
    document.head.appendChild(style);
};

/**
 * 等 React 把新的一页画到屏上。这期间 rAF 会被快照挡着，别拿它计时：给一小段定时更稳，
 * 计时长了会让浏览器判这次转场超时（Transition was aborted because of timeout in DOM update）。
 */
const afterPaint = () => new Promise<void>((resolve) => {
    window.setTimeout(resolve, 32);
});

export const playPlayerHandoff = ({ onNavigate }: { onNavigate: () => void }): void => {
    if (typeof document === 'undefined' || prefersReducedMotion()) {
        onNavigate();
        return;
    }

    const doc = document as ViewTransitionDocument;
    if (typeof doc.startViewTransition !== 'function') {
        onNavigate();
        return;
    }

    ensureTransitionStyle();

    try {
        doc.startViewTransition(async () => {
            onNavigate();
            await afterPaint();
        });
    } catch {
        onNavigate();
    }
};