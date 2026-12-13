// src/components/floating-player/playerHandoff.ts
// 点歌词进播放页的那一手：不做花活，就是一次干净的对暗（对亮）淡入。
//
// 走法：先在当前画面上压一层和播放页同族的底色（深色主题压近黑、浅色主题压暖白），170ms 压满，
// 卡片在这一下里收起；页面在底下换好，然后这层用 340ms 慢慢化开，播放页就从它自己的底色里长出来。
// 全程只动 opacity，没有放大、没有封面飞行，安卓 WebView 上也稳在 60fps。
//
// 纯 DOM + Web Animations：卡片这时已经收起、组件可能被卸载，动画得自己走完这一段。

type FadeInput = {
    /** 浅色主题压暖白，深色主题压近黑——和播放页自己的底色同族，化开时看不出接缝 */
    isDaylight: boolean;
    onNavigate: () => void;
};

const DIP_MS = 150;
const DIP_EASE = 'cubic-bezier(0.4, 0, 0.2, 1)';
const NAVIGATE_AT = 140;
const RISE_AT = 175;
const RISE_MS = 320;

const canAnimate = () => typeof document !== 'undefined'
    && typeof Element !== 'undefined'
    && typeof (Element.prototype as unknown as { animate?: unknown }).animate === 'function';

export const playPlayerHandoff = ({ isDaylight, onNavigate }: FadeInput): void => {
    if (!canAnimate()) {
        onNavigate();
        return;
    }

    const root = document.createElement('div');
    root.setAttribute('aria-hidden', 'true');
    root.style.cssText = `position:fixed;inset:0;z-index:90;pointer-events:none;opacity:0;`
        + `background:${isDaylight ? '#f6f2ec' : '#0b0a0c'};`;
    document.body.appendChild(root);

    root.animate([{ opacity: '0' }, { opacity: '1' }], { duration: DIP_MS, easing: DIP_EASE, fill: 'forwards' });

    let navigated = false;
    const navigate = () => {
        if (navigated) return;
        navigated = true;
        onNavigate();
    };

    // 压满之前一点点就换页，换的动作藏在这层底下
    window.setTimeout(navigate, NAVIGATE_AT);

    // 页面换好了再化开：播放页是从自己的底色里淡入的，不是「啪」地弹出来
    window.setTimeout(() => {
        root.animate([{ opacity: '1' }, { opacity: '0' }], { duration: RISE_MS, easing: 'ease-out', fill: 'forwards' });
    }, RISE_AT);

    window.setTimeout(() => {
        navigate();
        root.remove();
    }, RISE_AT + RISE_MS + 40);
};