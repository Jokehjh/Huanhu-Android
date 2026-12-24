import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { POPOVER_GUTTER, placePopover, type PopoverAlign, type PopoverPlace, type PopoverSide } from './popoverPlace';

// src/components/modal/settings/kit/Popover.tsx
// A layer that opens from a control: a menu, a grid of pictures, a colour picker. It is drawn in
// the window its anchor is in (the nearest ancestor with the class st-window, which must be
// positioned), so no card clips it and it has the kit's variables; it is placed under or over the
// anchor and kept inside that window. Where the window leaves less room than the layer needs, the
// layer scrolls inside itself; a child that can shrink (min-h-0) scrolls in its place.
//
// It closes on Escape, on a press outside it, when focus leaves it, when something its anchor is in
// scrolls, and when the window changes size. Opening moves focus into it; closing gives focus that
// is still inside it back to the anchor. The caller keeps `open`, and marks the anchor with
// aria-haspopup and aria-expanded. The children stay while the layer leaves: do not render them by
// `open`.
//
// Two limits. The anchor must be something that takes focus (a button). A control inside the layer
// that draws a list of its own outside it (the kit's Select) closes the layer when that list is
// pressed: do not put one in here.

/** What takes focus by Tab. */
const TABBABLE = ':is(button, [href], input, select, textarea, [tabindex]):not([tabindex="-1"], :disabled)';

/**
 * 视口级悬浮定位：不锚在触发控件所在的面板里，而是 fixed 到整个视口的指定一角。
 * 用于横屏把选择网格放到播放卡那一列（面板对面）、底部播放卡上方，避免压在窄面板内被裁。
 */
export type PopoverViewportPlacement = {
    /** 贴视口哪一侧水平排布（播放卡所在侧，即面板对面）。 */
    side: 'left' | 'right';
    /** 播放卡那一列预留的宽度（卡宽 + 缝）；弹层只落在这一列里，左缘贴面板右缘。 */
    reservedPx: number;
    /** 距视口底边 px，避开底部展开的播放卡。 */
    bottom: number;
    /** 距视口顶边 px，超出这个高度后弹层内部滚动。 */
    topGap?: number;
};

type PopoverProps = {
    /** The control the layer opens from. */
    anchorRef: React.RefObject<HTMLElement | null>;
    open: boolean;
    /** Asked for by everything that closes the layer; the caller sets `open` to false. */
    onClose: () => void;
    /** The side of the anchor to open on; the other one is taken where this one is too short. */
    side?: PopoverSide;
    /** The edge of the anchor the layer lines up with. */
    align?: PopoverAlign;
    /** As wide as the window, less a gutter at both sides. */
    fill?: boolean;
    /** 视口级悬浮定位；给出后弹层 portal 到 body 并 fixed 到视口指定一角，不再锚在触发控件所在面板。 */
    viewport?: PopoverViewportPlacement;
    /** What takes focus on opening; without it, the first part that Tab would reach. */
    focusRef?: React.RefObject<HTMLElement | null>;
    id?: string;
    role?: React.AriaRole;
    'aria-label'?: string;
    /** For the layer itself: its padding, a larger radius. */
    className?: string;
    /** 锁定纵向滚动：横向单行网格的浮层只左右滑，不出现纵向滚动条、不上下滚。 */
    lockY?: boolean;
    children: React.ReactNode;
};

export const Popover: React.FC<PopoverProps> = ({
    anchorRef, open, onClose, side = 'under', align = 'start', fill = false, viewport, focusRef, className = '', lockY = false, children, ...naming
}) => {
    const layerRef = useRef<HTMLDivElement>(null);
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;
    // The window the anchor is in: the layer is drawn in it and placed against it.
    const [host, setHost] = useState<HTMLElement | null>(null);
    const [place, setPlace] = useState<PopoverPlace | null>(null);
    // A closed layer stays for as long as it takes to leave.
    const [present, setPresent] = useState(open);
    if (open && !present) {
        setPresent(true);
    }

    useLayoutEffect(() => {
        // 视口级悬浮直接挂 body，脱离面板的裁剪与定位；否则挂在锚点所在的面板窗口里。
        setHost(viewport ? document.body : (anchorRef.current?.closest<HTMLElement>('.st-window') ?? null));
    }, [anchorRef, open, viewport]);

    // Opening: the layer is in the window by now and has its own size. Before the paint it is
    // placed, takes focus, and starts to listen for what closes it.
    useLayoutEffect(() => {
        const anchor = anchorRef.current;
        const layer = layerRef.current;
        if (!open || !host || !layer) {
            return undefined;
        }
        if (viewport) {
            // 视口一角：贴播放卡那一侧，宽度收在播放卡那一列里，底边让开展开的播放卡。
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const topGap = viewport.topGap ?? 56;
            const reserved = viewport.reservedPx;
            const sideRight = viewport.side === 'right';
            setPlace({
                side: 'under',
                ...(sideRight ? { right: POPOVER_GUTTER } : { left: POPOVER_GUTTER }),
                bottom: viewport.bottom,
                maxHeight: Math.max(0, vh - viewport.bottom - topGap),
                // 弹层只占播放卡那一列；对侧（面板）宽 = vw - reserved，左缘贴面板右缘。
                width: Math.max(280, reserved - POPOVER_GUTTER),
            });
        } else {
            if (!anchor) return undefined;
            const frame = host.getBoundingClientRect();
            setPlace(placePopover(
                anchor.getBoundingClientRect(),
                { width: layer.offsetWidth, height: layer.scrollHeight },
                {
                    left: frame.left + host.clientLeft,
                    top: frame.top + host.clientTop,
                    width: host.clientWidth,
                    height: host.clientHeight,
                    // The control panel's surface scrolls when the app's window is short.
                    scrollLeft: host.scrollLeft,
                    scrollTop: host.scrollTop,
                },
                { side, align, fill },
            ));
        }
        // A part that cannot take focus (a disabled entry) is passed over.
        const asked = focusRef?.current?.matches(':disabled') ? null : focusRef?.current;
        (asked ?? layer.querySelector<HTMLElement>(TABBABLE) ?? layer).focus({ preventScroll: true });

        const close = () => onCloseRef.current();
        const anchorHit = (node: Node | null | undefined) => Boolean(anchor && node && anchor.contains(node));
        // 点到页面固定的返回钮（左上角那颗）时，不算点到浮层外面：这一下是要走返回阶梯，
        // 浮层应先被返回阶梯按层级收起，而不是失焦/外部点击先把它关掉、连带外层面板一起退掉。
        const hitsBackButton = (node: Node | null | undefined) => Boolean(
            node && (node as Element).closest?.('[data-folia-back-button="true"]'),
        );
        const closeOnPress = (event: PointerEvent) => {
            const target = event.target as Node;
            if (!layer.contains(target) && !anchorHit(target) && !hitsBackButton(target)) close();
        };
        const closeWhenFocusLeaves = (event: FocusEvent) => {
            const next = event.relatedTarget as Node | null;
            if (!layer.contains(next) && !anchorHit(next) && !hitsBackButton(next)) close();
        };
        // The layer does not follow its anchor: a scroll that moves the anchor takes it down.
        const closeOnScroll = (event: Event) => {
            if (event.target instanceof Node && anchor && event.target.contains(anchor)) close();
        };
        document.addEventListener('pointerdown', closeOnPress, true);
        layer.addEventListener('focusout', closeWhenFocusLeaves);
        anchor?.addEventListener('focusout', closeWhenFocusLeaves);
        window.addEventListener('scroll', closeOnScroll, true);
        window.addEventListener('resize', close);
        return () => {
            document.removeEventListener('pointerdown', closeOnPress, true);
            layer.removeEventListener('focusout', closeWhenFocusLeaves);
            anchor?.removeEventListener('focusout', closeWhenFocusLeaves);
            window.removeEventListener('scroll', closeOnScroll, true);
            window.removeEventListener('resize', close);
            // Focus that is still in the layer goes back to the anchor.
            if (anchor && layer.contains(document.activeElement)) anchor.focus({ preventScroll: true });
        };
    }, [open, host, anchorRef, focusRef, side, align, fill, viewport]);

    if (!host || !present) {
        return null;
    }

    const placed = place?.side ?? side;
    const isViewport = Boolean(viewport);
    const origin = isViewport
        ? (viewport!.side === 'right' ? 'right' : 'left')
        : fill || align === 'center' ? 'center' : align === 'end' ? 'right' : 'left';
    // Until it is placed it only has to have its own size.
    const edges = place
        ? { left: place.left, right: place.right, top: place.top, bottom: place.bottom, maxHeight: place.maxHeight, width: place.width }
        : fill ? { left: POPOVER_GUTTER, right: POPOVER_GUTTER, top: 0 } : { left: 0, top: 0 };

    return createPortal(
        <div
            ref={layerRef}
            {...naming}
            // A press on what takes no focus inside the layer lands here, so the layer stays open.
            tabIndex={-1}
            // Leaving, it is in nothing's way and nothing reaches it.
            inert={!open}
            data-leaving={open ? undefined : ''}
            onKeyDown={(event) => {
                // Escape is the layer's: the window behind does not close on the same key.
                if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    event.stopPropagation();
                    onClose();
                }
            }}
            onAnimationEnd={(event) => {
                if (!open && event.target === event.currentTarget) {
                    setPresent(false);
                    setPlace(null);
                }
            }}
            style={{
                ...edges,
                // It grows out of the corner at its anchor.
                transformOrigin: `${origin} ${placed === 'over' ? 'bottom' : 'top'}`,
                ...({ '--st-pop-shift': placed === 'over' ? '4px' : '-4px' } as React.CSSProperties),
                // It holds focus without a mark of its own.
                outline: 'none',
            }}
            className={`st-pop st-scroll ${isViewport ? 'fixed z-[90]' : 'absolute z-30'} flex flex-col ${lockY ? 'overflow-y-hidden' : 'overflow-y-auto'} overscroll-contain rounded-[10px] bg-[var(--st-menu)] text-[color:var(--st-t1)] shadow-[0_14px_36px_rgba(0,0,0,0.34),0_0_0_1px_var(--st-line2)] ${isViewport ? '' : fill ? '' : 'w-max max-w-[calc(100%-16px)] '}${className}`}
        >
            {children}
        </div>,
        host,
    );
};

export default Popover;
