// src/components/floating-player/playerHandoff.ts
// 点歌词进播放页的那一手：不是「卡片变成一张大白板」，而是让封面自己把整屏吃掉。
//
// 走法：封面从卡片里那个小方块起跳，沿同一条曲线一边放大一边走到屏幕正中，直到铺满整屏；
// 同一张图在它下面同时铺一层糊开的（只动 opacity，模糊是静态滤镜，安卓也不掉帧），
// 所以铺满那一刻屏幕上就只剩「这张封面糊成的一片」。播放页的底色本来就是这张封面糊开的，
// 于是页在底下换好之后，这层退场几乎看不出接缝——一次连续的运动，没有第二段转场。
//
// 纯 DOM + Web Animations：卡片这时已经收起、组件可能被卸载，动画得自己走完这一段。

type Box = { left: number; top: number; width: number; height: number };

type HandoffInput = {
    /** 封面方块当前的位置；这一手的主角，没有它就不飞 */
    cover: Box | null;
    coverUrl?: string | null;
    onNavigate: () => void;
};

/** 放大那一段：起步利落、后段收得慢，像镜头推上去。 */
const ZOOM_EASE = 'cubic-bezier(0.22, 0.61, 0.16, 1)';
const ZOOM_MS = 470;
/** 糊开的那一层跟上来 */
const BLUR_MS = 340;
const BLUR_DELAY = 70;
/** 页在幕布底下换好的时刻：铺到八九成的时候，看不见 */
const NAVIGATE_AT = 330;
const FADE_AT = 470;
const FADE_MS = 300;

const canAnimate = () => typeof document !== 'undefined'
    && typeof Element !== 'undefined'
    && typeof (Element.prototype as unknown as { animate?: unknown }).animate === 'function';

const prefersReducedMotion = () => typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const playPlayerHandoff = ({ cover, coverUrl, onNavigate }: HandoffInput): void => {
    // 没有封面就没有这一手：直接换页，别硬做一个空转的动效
    if (!cover || !coverUrl || !canAnimate() || prefersReducedMotion()) {
        onNavigate();
        return;
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (cover.width < 4 || cover.height < 4) {
        onNavigate();
        return;
    }

    const root = document.createElement('div');
    root.setAttribute('aria-hidden', 'true');
    root.style.cssText = 'position:fixed;inset:0;z-index:90;pointer-events:none;overflow:hidden;background:#0b0a0c;';

    const makeArt = (blurred: boolean) => {
        const img = document.createElement('img');
        img.src = coverUrl;
        img.alt = '';
        img.decoding = 'async';
        img.draggable = false;
        img.style.cssText = blurred
            ? 'position:absolute;left:-8%;top:-8%;width:116%;height:116%;object-fit:cover;'
                + 'filter:blur(28px) saturate(150%) brightness(0.82);opacity:0;'
            : `position:absolute;left:${cover.left}px;top:${cover.top}px;width:${cover.width}px;height:${cover.height}px;`
                + `border-radius:${Math.round(cover.width * 0.16)}px;object-fit:cover;`
                + 'transform-origin:center center;will-change:transform,border-radius;';
        return img;
    };

    const sharp = makeArt(false);
    const blurred = makeArt(true);
    const scrim = document.createElement('div');
    scrim.style.cssText = 'position:absolute;inset:0;background:radial-gradient(120% 90% at 50% 40%, rgba(10,8,12,0) 0%, rgba(10,8,12,0.30) 70%, rgba(10,8,12,0.5) 100%);opacity:0;';

    root.appendChild(sharp);
    root.appendChild(blurred);
    root.appendChild(scrim);
    document.body.appendChild(root);

    // 铺满整屏要放多大：按「盖住」而不是「装下」算，再留一点点余量，边缘永远不露缝
    const scale = Math.max(vw / cover.width, vh / cover.height) * 1.04;
    const coverCx = cover.left + cover.width / 2;
    const coverCy = cover.top + cover.height / 2;
    const dx = vw / 2 - coverCx;
    const dy = vh / 2 - coverCy;
    const startRadius = Math.round(cover.width * 0.16);

    sharp.animate([
        { transform: 'translate3d(0px, 0px, 0) scale(1)', borderRadius: `${startRadius}px` },
        { transform: `translate3d(${dx * 0.55}px, ${dy * 0.55}px, 0) scale(${1 + (scale - 1) * 0.62})`, borderRadius: '10px', offset: 0.55 },
        { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${scale})`, borderRadius: '0px' },
    ], { duration: ZOOM_MS, easing: ZOOM_EASE, fill: 'forwards' });

    blurred.animate([{ opacity: '0' }, { opacity: '1' }], {
        duration: BLUR_MS, delay: BLUR_DELAY, easing: 'ease-out', fill: 'forwards',
    });
    scrim.animate([{ opacity: '0' }, { opacity: '1' }], { duration: ZOOM_MS, easing: 'ease-out', fill: 'forwards' });

    let navigated = false;
    const navigate = () => {
        if (navigated) return;
        navigated = true;
        onNavigate();
    };

    window.setTimeout(navigate, NAVIGATE_AT);

    window.setTimeout(() => {
        root.animate([{ opacity: '1' }, { opacity: '0' }], { duration: FADE_MS, easing: 'ease-out', fill: 'forwards' });
    }, FADE_AT);

    window.setTimeout(() => {
        navigate();
        root.remove();
    }, FADE_AT + FADE_MS + 40);

    // 图没下来（网络慢）就别让黑底干等：给 260ms，过了就直接换页
    window.setTimeout(() => {
        if (!sharp.complete) {
            navigate();
            root.remove();
        }
    }, 260);
};