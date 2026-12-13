// src/components/floating-player/playerHandoff.ts
// 点歌词进播放页的那一手「一镜到底」：卡片原地长满整屏（磨砂化掉、露出封面糊成的底色），
// 封面顺着同一条路飞到中间，page 在这层底下已经换好了，最后这层一化就没——看起来是一次连续的运动，
// 而不是「关卡片 + 跳页 + 弹页面」三段。
// 纯 DOM + Web Animations：卡片组件这时候已经被卸载（收起态），动画得自己活过这一段。

type HandoffInput = {
    /** 卡片当前的位置（getBoundingClientRect） */
    card: { left: number; top: number; width: number; height: number };
    /** 封面方块当前的位置，没有封面就传 null */
    cover: { left: number; top: number; width: number; height: number } | null;
    coverUrl?: string | null;
    radius?: number;
    /** 页面切换放在展开到一半之后，改在幕布底下完成 */
    onNavigate: () => void;
};

const EASE = 'cubic-bezier(0.34, 0.02, 0.16, 1)';
const GROW_MS = 460;
const COVER_MS = 560;
const FADE_MS = 260;
const FADE_AT = 500;

const canAnimate = () => typeof document !== 'undefined'
    && typeof Element !== 'undefined'
    && typeof (Element.prototype as unknown as { animate?: unknown }).animate === 'function';

export const playPlayerHandoff = ({ card, cover, coverUrl, radius = 24, onNavigate }: HandoffInput): void => {
    const reduce = typeof window !== 'undefined'
        && typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!canAnimate() || reduce) {
        onNavigate();
        return;
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const root = document.createElement('div');
    root.setAttribute('aria-hidden', 'true');
    root.style.cssText = 'position:fixed;inset:0;z-index:90;pointer-events:none;overflow:hidden;contain:layout paint;';

    // 底下那层：封面糊成一片，就是播放页的底色
    const backdrop = document.createElement('div');
    backdrop.style.cssText = `position:absolute;inset:0;background:#141014;${coverUrl
        ? `background-image:url("${coverUrl}");background-size:cover;background-position:center;filter:blur(42px) saturate(180%) brightness(0.86);transform:scale(1.4);`
        : ''}`;

    // 卡片那层磨砂：从卡片大小长满屏，最后化掉把底色交给播放页
    const frosted = document.createElement('div');
    frosted.style.cssText = `position:absolute;left:${card.left}px;top:${card.top}px;width:${card.width}px;height:${card.height}px;`
        + `border-radius:${radius}px;border:1px solid rgba(255,255,255,0.30);box-sizing:border-box;`
        + 'backdrop-filter:none;'
        + 'background:linear-gradient(150deg, rgba(255,255,255,0.60), rgba(255,255,255,0.26));'
        + 'box-shadow:0 24px 60px rgba(0,0,0,0.28);';

    root.appendChild(backdrop);
    root.appendChild(frosted);

    // 封面：从卡里那个小方块飞到大方块，飞的时候圆角跟着收一点
    let coverEl: HTMLImageElement | null = null;
    let coverTo = { left: (vw - Math.min(vw * 0.74, vh * 0.34)) / 2, top: vh * 0.30, size: Math.min(vw * 0.74, vh * 0.34) };
    if (cover && cover.width > 4) {
        coverEl = document.createElement('img');
        coverEl.src = coverUrl || '';
        coverEl.alt = '';
        coverEl.style.cssText = `position:absolute;left:${cover.left}px;top:${cover.top}px;`
            + `width:${cover.width}px;height:${cover.height}px;border-radius:${Math.round(cover.width * 0.16)}px;`
            + 'object-fit:cover;box-shadow:0 30px 70px rgba(0,0,0,0.35);';
        if (!coverUrl) coverEl.style.visibility = 'hidden';
        root.appendChild(coverEl);
    }

    document.body.appendChild(root);

    backdrop.animate([{ opacity: '0' }, { opacity: '1' }], { duration: GROW_MS, easing: EASE, fill: 'forwards' });

    frosted.animate([
        { left: `${card.left}px`, top: `${card.top}px`, width: `${card.width}px`, height: `${card.height}px`, borderRadius: `${radius}px` },
        { left: '0px', top: '0px', width: `${vw}px`, height: `${vh}px`, borderRadius: '0px' },
    ], { duration: GROW_MS, easing: EASE, fill: 'forwards' });

    if (coverEl) {
        coverEl.animate([
            { left: `${cover.left}px`, top: `${cover.top}px`, width: `${cover.width}px`, height: `${cover.height}px`, borderRadius: `${Math.round(cover.width * 0.16)}px` },
            { left: `${coverTo.left}px`, top: `${coverTo.top}px`, width: `${coverTo.size}px`, height: `${coverTo.size}px`, borderRadius: '18px' },
        ], { duration: COVER_MS, easing: EASE, fill: 'forwards' });
    }

    let navigated = false;
    const navigate = () => {
        if (navigated) return;
        navigated = true;
        onNavigate();
    };

    // 长到八九成时就换页：换的动作藏在磨砂底下，看不见
    window.setTimeout(navigate, GROW_MS - 30);

    window.setTimeout(() => {
        root.animate([{ opacity: '1' }, { opacity: '0' }], { duration: FADE_MS, easing: 'ease-out', fill: 'forwards' });
    }, FADE_AT);

    window.setTimeout(() => {
        navigate();
        root.remove();
    }, FADE_AT + FADE_MS + 40);
};