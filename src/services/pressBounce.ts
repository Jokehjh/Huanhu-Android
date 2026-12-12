// src/services/pressBounce.ts
// 全应用的按压回弹：任何能点的东西按下时缩一下，松手时带一点过冲再落定，像按在果冻上。
//
// 为什么是命令式而不是纯 CSS：CSS 的 :active 只能表达「按下」，松手那一下的过冲要靠一条
// 带弹性的曲线回弹，而 :active 一旦消失就没法再挂动画。这里用 Web Animations 直接用
// `scale` 这个独立属性（不动组件自己的 transform），全程跑在合成器上，不触发重排。
//
// 覆盖范围按「能点」而不是按「标签」认：原生 button、role=button/tab/menuitem/option/switch、
// 链接、label、summary，以及任何祖先算出来 cursor:pointer 的自定义可点区域。滑块、输入框、
// 拖拽面、遮罩层不参与 —— 它们按下去不该抖。

import { readReducedMotion } from '../stores/useMotionSettingsStore';

/** 天生就是「按钮」的元素，按得重一点。 */
const ROLE_SELECTOR = [
    'button',
    '[role="button"]',
    '[role="tab"]',
    '[role="menuitem"]',
    '[role="menuitemcheckbox"]',
    '[role="menuitemradio"]',
    '[role="option"]',
    '[role="switch"]',
    '[role="checkbox"]',
    '[role="radio"]',
    'a[href]',
    'label[for]',
    'summary',
    '[data-jk-press]',
].join(',');

/** 这些自己处理手势，或者按下不该缩。 */
const SKIP_SELECTOR = [
    'input',
    'textarea',
    'select',
    '[contenteditable=""]',
    '[contenteditable="true"]',
    '[data-jk-press="none"]',
    '[data-jk-no-press]',
].join(',');

/** 大块可点区域（整张卡片、整行列表）缩得轻，不然像在抽搐。 */
const SOFT_SELECTOR = '[data-jk-press="soft"]';

const PRESS_MS = 110;
const RELEASE_MS = 520;
const DRAG_CANCEL_PX = 10;

const PRESS_EASE = 'cubic-bezier(0.2, 0.9, 0.3, 1)';
const RELEASE_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

type Slot = {
    pressAnim: Animation | null;
    releaseAnim: Animation | null;
    x: number;
    y: number;
    soft: boolean;
    dragged: boolean;
    keyed: boolean;
};

const slots = new WeakMap<HTMLElement, Slot>();
let active: HTMLElement | null = null;
let activePointer: number | null = null;
let installed = false;
let watchdog: number | null = null;

const reduced = (): boolean => {
    try {
        return readReducedMotion('uiMicroMotion');
    } catch {
        return false;
    }
};

/** 读元素当前真实的 scale，按下时从它接着缩，不会把组件自己的 transform 抹掉。 */
const currentScale = (el: HTMLElement): number => {
    const raw = getComputedStyle(el).scale;
    if (!raw || raw === 'none') return 1;
    const first = Number.parseFloat(raw);
    return Number.isFinite(first) ? first : 1;
};

const isDisabled = (el: HTMLElement): boolean => {
    if (el instanceof HTMLButtonElement && el.disabled) return true;
    if (el instanceof HTMLFieldSetElement && el.disabled) return true;
    if (el.getAttribute('aria-disabled') === 'true') return true;
    if (el.closest('[aria-disabled="true"]')) return true;
    if (el instanceof HTMLInputElement && el.disabled) return true;
    // 透明遮罩、隐藏占位之类不该有反馈。
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none') return true;
    if (Number.parseFloat(style.opacity || '1') === 0) return true;
    return false;
};

/**
 * 从事件目标往上找真正该按的那个东西。
 * 先看语义标签；再看 cursor:pointer 的自定义可点区域；最后兜底看 React 的 onClick ——
 * 有些卡片是用 div 铺的、既没有 role 也没写 cursor-pointer，但从源码上看它确实能点。
 */
const resolveTarget = (node: EventTarget | null): HTMLElement | null => {
    if (!(node instanceof Element)) return null;
    if (node.closest(SKIP_SELECTOR)) return null;

    const semantic = node.closest(ROLE_SELECTOR) as HTMLElement | null;
    // 语义上就是按钮的东西一律给反馈，哪怕它铺满整屏：它自己是按钮，用户就在按这个按钮。
    // 整屏抖动的担心留给下面那种「算出来 cursor:pointer」的容器层。
    if (semantic) return semantic;

    let el: Element | null = node;
    for (let depth = 0; el && depth < 8; depth += 1, el = el.parentElement) {
        if (!(el instanceof HTMLElement)) continue;
        if (el.closest(SKIP_SELECTOR)) return null;
        if (getComputedStyle(el).cursor === 'pointer') return hugeOrNull(el);
    }

    el = node;
    for (let depth = 0; el && depth < 6; depth += 1, el = el.parentElement) {
        if (!(el instanceof HTMLElement)) continue;
        if (el.closest(SKIP_SELECTOR)) return null;
        if (hasReactClick(el)) return hugeOrNull(el);
    }
    return null;
};

/**
 * 整屏的「点哪儿都算」区域（播放器遮罩、弹层的关闭层）不能跟着缩：
 * 一个撑满屏幕的东西抖一下，等于整页在抖。
 */
const hugeOrNull = (el: HTMLElement): HTMLElement | null => {
    const rect = el.getBoundingClientRect();
    const viewport = window.innerWidth * window.innerHeight;
    if (viewport > 0 && rect.width * rect.height > viewport * 0.55) return null;
    return el;
};

/** 元素上挂着 React 的 onClick 吗。React 把 props 直接挂在 DOM 节点的内部键上。 */
const hasReactClick = (el: HTMLElement): boolean => {
    for (const key of Object.keys(el)) {
        if (!key.startsWith('__reactProps$')) continue;
        const props = (el as unknown as Record<string, { onClick?: unknown; onPointerUp?: unknown }>)[key];
        if (!props) continue;
        if (typeof props.onClick === 'function' || typeof props.onPointerUp === 'function') return true;
    }
    return false;
};

const isSoft = (el: HTMLElement): boolean => {
    if (el.matches(SOFT_SELECTOR)) return true;
    // 整行、整卡这类大面积目标：按下来缩太多会像画面在抖。
    const rect = el.getBoundingClientRect();
    return rect.height > 96 || rect.width > 420;
};

const stop = (anim: Animation | null): void => {
    if (!anim) return;
    try {
        anim.cancel();
    } catch {
        /* 已经销毁的动画，忽略 */
    }
};

/** 兜底：万一 pointerup / keyup 谁都没送到，1.5 秒后自己松手，别让按钮一直缩着。 */
const armWatchdog = (): void => {
    if (watchdog !== null) window.clearTimeout(watchdog);
    watchdog = window.setTimeout(() => {
        watchdog = null;
        if (!active) return;
        const el = active;
        active = null;
        activePointer = null;
        release(el, false);
    }, 1500);
};

const disarmWatchdog = (): void => {
    if (watchdog === null) return;
    window.clearTimeout(watchdog);
    watchdog = null;
};

const slotOf = (el: HTMLElement): Slot => {
    let slot = slots.get(el);
    if (!slot) {
        slot = { pressAnim: null, releaseAnim: null, x: 0, y: 0, soft: false, dragged: false, keyed: false };
        slots.set(el, slot);
    }
    return slot;
};

const pressDown = (el: HTMLElement, soft: boolean): void => {
    const slot = slotOf(el);
    stop(slot.releaseAnim);
    stop(slot.pressAnim);
    slot.releaseAnim = null;
    slot.soft = soft;

    if (reduced()) {
        slot.pressAnim = null;
        return;
    }

    const from = currentScale(el);
    const to = soft ? 0.988 : 0.938;
    slot.pressAnim = el.animate(
        [{ scale: String(from) }, { scale: String(to) }],
        { duration: PRESS_MS, easing: PRESS_EASE, fill: 'forwards' },
    );
};

/** 松手：缩到底 → 冲过头一点 → 回弹一小下 → 落定。这一串才是「Q」。 */
const release = (el: HTMLElement, bounced: boolean): void => {
    const slot = slots.get(el);
    if (!slot) return;

    const soft = slot.soft;
    const from = currentScale(el);
    stop(slot.pressAnim);
    slot.pressAnim = null;

    if (reduced() || !bounced) {
        // 不是一次真正的点击（拖去滚动了、或者被取消），直接回到原位，不演。
        return;
    }

    stop(slot.releaseAnim);
    const over = soft ? 1.014 : 1.062;
    const under = soft ? 0.998 : 0.982;
    const over2 = soft ? 1.004 : 1.012;

    const anim = el.animate(
        [
            { scale: String(from) },
            { scale: String(over), offset: 0.36 },
            { scale: String(under), offset: 0.64 },
            { scale: String(over2), offset: 0.83 },
            { scale: '1' },
        ],
        { duration: RELEASE_MS, easing: RELEASE_EASE },
    );
    slot.releaseAnim = anim;
    anim.finished
        .then(() => {
            if (slot.releaseAnim === anim) slot.releaseAnim = null;
            try {
                anim.cancel();
            } catch {
                /* 已取消 */
            }
        })
        .catch(() => {});
};

const onPointerDown = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    // 上一次的 pointerup 可能压根没送到（按下去就把这个按钮换掉了、页面切走了）。
    // 与其一直卡着不放后来的按压，不如在这里认账：节点已经不在文档里就直接作废。
    if (active && !active.isConnected) {
        active = null;
        activePointer = null;
    }
    if (activePointer !== null) return;

    const el = resolveTarget(event.target);
    if (!el || isDisabled(el)) return;

    active = el;
    activePointer = event.pointerId;

    const slot = slotOf(el);
    slot.x = event.clientX;
    slot.y = event.clientY;
    slot.dragged = false;
    slot.keyed = false;

    pressDown(el, isSoft(el));
    armWatchdog();
};

const onPointerMove = (event: PointerEvent): void => {
    if (!active || event.pointerId !== activePointer) return;
    const slot = slots.get(active);
    if (!slot || slot.dragged) return;
    if (Math.abs(event.clientX - slot.x) > DRAG_CANCEL_PX || Math.abs(event.clientY - slot.y) > DRAG_CANCEL_PX) {
        // 手指在滑动页面，不是要按这个键：立刻收手，别跟着一路缩。
        slot.dragged = true;
        release(active, false);
        active = null;
        activePointer = null;
        disarmWatchdog();
    }
};

const finish = (event: PointerEvent, bounced: boolean): void => {
    if (!active || (event.pointerId !== activePointer && event.type !== 'pointercancel')) return;
    const el = active;
    const slot = slots.get(el);
    const shouldBounce = bounced && !!slot && !slot.dragged;
    active = null;
    activePointer = null;
    disarmWatchdog();
    release(el, shouldBounce);
};

/** 键盘操作也要有同样的手感：回车 / 空格按下即弹一下。 */
const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') return;
    if (event.repeat) return;
    const el = resolveTarget(event.target);
    if (!el || isDisabled(el)) return;
    const slot = slotOf(el);
    slot.soft = isSoft(el);
    slot.dragged = false;
    pressDown(el, slot.soft);
    slot.keyed = true;
    active = el;
    armWatchdog();
};

const onKeyUp = (event: KeyboardEvent): void => {
    if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') return;
    const el = resolveTarget(event.target);
    if (!el) return;
    const slot = slots.get(el);
    if (!slot || !slot.keyed) return;
    slot.keyed = false;
    if (active === el) {
        active = null;
        activePointer = null;
    }
    disarmWatchdog();
    release(el, true);
};

export const installPressBounce = (): void => {
    if (installed || typeof window === 'undefined') return;
    installed = true;

    const opts: AddEventListenerOptions = { capture: true, passive: true };
    window.addEventListener('pointerdown', onPointerDown, opts);
    window.addEventListener('pointermove', onPointerMove, opts);
    window.addEventListener('pointerup', (event) => finish(event, true), opts);
    window.addEventListener('pointercancel', (event) => finish(event, false), opts);
    // 指针在窗口外抬起时浏览器不会再发 pointerup，靠这个收尾，避免键卡在缩着的状态。
    window.addEventListener('blur', () => {
        if (!active) return;
        const el = active;
        active = null;
        activePointer = null;
        release(el, false);
    });
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
};

/** 给测试和调试用：走一遍和生产完全相同的判定，回答「这个元素按下去会不会弹」。 */
export const resolvePressTarget = (node: EventTarget | null): HTMLElement | null => resolveTarget(node);