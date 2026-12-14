import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { Disc } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatGridMapFolderTitle } from '../../../../utils/gridMapFolderPath';
import { getSizedCoverUrl } from '../../../../utils/coverUrl';
import vinylRecordArt from '../../../../assets/vinyl/record.webp';
import { useHomeLayoutSettingsStore } from '../../../../stores/useHomeLayoutSettingsStore';
import { useReducedMotionFor } from '../../../../hooks/useReducedMotionFor';
import { hasBlockingWindow } from '../../../../utils/keyboardTargets';
import { CARD_TITLE_ATTR, MORPH_FRAME_ATTR } from '../transitions/gridMorphContract';

// src/library/suites/grid/home/Grid3DSlider.tsx
// Controlled desktop Grid3D slider shared by Netease, local music, and Navidrome overview surfaces.

export interface Grid3DSliderItem {
    id: string | number;
    name: React.ReactNode;
    coverUrl?: string;
    description?: string;
    summary?: string;
    trackCount?: number;
    trackIds?: string[];
    type?: string;
    isVirtual?: boolean;
}

interface Grid3DSliderProps {
    items: Grid3DSliderItem[];
    focusedIndex: number;
    onFocusedIndexChange: (index: number) => void;
    onSelect: (item: Grid3DSliderItem, index: number) => void;
    isInteractive?: boolean;
    isLoading?: boolean;
    emptyMessage?: string;
    isDaylight: boolean;
    hasFloatingPlayer?: boolean;
    /** 卡与卡之间的空隙（px）；缺省 GRID3D_CARD_GAP。首页 Folia 的标签页签给得更宽（用户定，和歌单区分开）。 */
    cardGap?: number;
    /**
     * 3D 唱片书架模式（首页「歌单」页用）。
     * 静止时整排像书一样斜插着：rotateY(-50) rotateX(10) rotateZ(-5)、压暗、轻微虚化；
     * 点一张 → 它飞到正中展平放大（back.out 回弹），其余转得更侧、缩小、往后推；
     * 再点这张 = 打开（沿用原来的两次点击），点空白 / 滚轮 / 拖动 / Esc = 收回书架。
     */
    shelf3d?: boolean;
}

const compactDescription = (description?: string, maxLength = 72) => {
    if (!description) return '';
    const normalized = description.replace(/\s+/g, ' ').trim();
    return normalized.length > maxLength ? `${normalized.substring(0, maxLength)}...` : normalized;
};

type Grid3DSliderTextItem = Pick<Grid3DSliderItem, 'type' | 'description' | 'summary'>
    & Partial<Pick<Grid3DSliderItem, 'name' | 'isVirtual'>>;

// 文件夹卡片的第二行 / 信息行显示文件夹路径（= 名称）。虚拟的「全部歌曲」没有真实路径，但同一个位置照样
// 显示它的名称（「All Songs / 全部歌曲」），不退回描述「Folder / 本地」：这是一直以来的可见文字，
// test/ui 的 local-library 截图基线锁着它。isVirtual 只用于语义判断（批量删除不按文件夹删它）。
const getLocalFolderPath = (item: Grid3DSliderTextItem): string => (
    item.type === 'folder' && typeof item.name === 'string'
        ? item.name
        : ''
);

export const getGrid3DSliderDisplayName = (
    item: Pick<Grid3DSliderItem, 'name' | 'type' | 'isVirtual'>,
): React.ReactNode => {
    const folderPath = getLocalFolderPath(item);
    return folderPath ? formatGridMapFolderTitle(folderPath) : item.name;
};

export const getGrid3DSliderSecondaryText = (
    item: Grid3DSliderTextItem,
): string => (
    getLocalFolderPath(item)
        || (item.type === 'playlist'
        ? compactDescription(item.summary) || compactDescription(item.description)
        : compactDescription(item.description) || compactDescription(item.summary))
);

export const getGrid3DSliderSummaryText = (
    item: Pick<Grid3DSliderItem, 'type' | 'description' | 'summary'>,
): string => {
    const summary = compactDescription(item.summary);
    return summary && summary !== getGrid3DSliderSecondaryText(item) ? summary : '';
};

// 歌单卡画成一张黑胶唱片：在线歌单、Folia 歌单、本地歌单是 'playlist'，网易云那张「音乐云盘」是 'cloud'
// ——都是「一堆歌」的集合卡。专辑、歌手、文件夹、电台卡仍是一张封面。
// 唱片形态只跟着书架开关走：shelf3d 关掉时这一页就是方形封面卡（现在主人要的就是这个）。
// 想再切回唱片，在 Grid3D.tsx 的那处调用上把 shelf3d 打开即可，下面的唱片分支不用动。
const VINYL_SHELF_ONLY = true;
const VINYL_CARD_TYPES = new Set(['playlist', 'cloud']);
const isVinylCard = (item: Pick<Grid3DSliderItem, 'type'>): boolean => (
    typeof item.type === 'string' && VINYL_CARD_TYPES.has(item.type)
);

// 盘面：一张按参考实物做出来的黑胶纹理（细密同心纹 + 右上/左下两瓣缎面光泽 + 标签外的静音区 +
// 边缘细亮唇），比用 CSS 叠同心渐变干净，也不会有摩尔纹。阴影按“光从左上打下来”偏右下。
//
// 影子只往卡外伸十几个像素，不再用原来那套 30/44 的大漫射：这一排是横向滚动的容器画的
// （overflow-y: hidden），容器底边就是一条硬裁切线。横屏矮窗里这一排本来就顶满整条高度，
// 大影子一伸出去就被齐着一条直线切掉，看着就是背景上凭空出现一道横缝（粗看像「割裂」）。
// 切掉的本就是影子最外层最淡的一段，留着也认不出是影子；收进框内，圆的边就还是圆的。
const VINYL_SHADOW_ROOM = 14;
const VINYL_SHADOW_TIGHT = '2px 4px 8px rgba(0,0,0,0.26), 6px 8px 14px -8px rgba(0,0,0,0.34)';
const VINYL_SHADOW_LARGE = '2px 12px 20px rgba(0,0,0,0.30), 10px 30px 44px -14px rgba(0,0,0,0.42)';
const VINYL_DISC_STYLE: React.CSSProperties = {
    backgroundImage: `url(${vinylRecordArt})`,
    backgroundSize: '100% 100%',
    backgroundRepeat: 'no-repeat',
    boxShadow: VINYL_SHADOW_LARGE,
};

// ── 3D 书架四态 ─────────────────────────────────────────────────────────────
// 只写 transform 分量和滤镜，交给 GSAP 逐项补间：写死整串 matrix 的话，两条动画互相打断会跳变。
// rest：像书一样斜插在架上；hover：往正里掰一点、往前推 20px；active：飞到正中展平放大；
// pushed：被挤开的那些转得更侧、缩小、往后推 200px（translateZ 靠外层 perspective 才看得见）。
const SHELF_POSE = {
    // 静止：整排像书斜插，但不再虚化——模糊在手机上又卡又脏，只在角度和大小上做层次
    rest: { rotateX: 8, rotateY: -48, rotateZ: -4, z: 0, scale: 1, opacity: 0.92 },
    // 架子正中那张稍微站起来一点，一排里有个主角
    restFocus: { rotateX: 6, rotateY: -34, rotateZ: -3, z: 24, scale: 1.02, opacity: 1 },
    // 悬停：往正里掰、往前浮
    hover: { rotateX: 4, rotateY: -26, rotateZ: -2, z: 60, scale: 1.05, opacity: 1 },
    // 选中：完全展平、放大
    active: { rotateX: 0, rotateY: 0, rotateZ: 0, z: 40, scale: 1.18, opacity: 1 },
    // 被挤开的：转得更侧、往后沉。缩放别给太狠，外层还按距离缩一层
    pushed: { rotateX: 11, rotateY: -55, rotateZ: -6, z: -240, scale: 0.84, opacity: 0.8 },
} as const;
type ShelfPoseKey = keyof typeof SHELF_POSE;

const DISCRETE_WHEEL_PIXEL_THRESHOLD = 40;
const DISCRETE_WHEEL_DISTANCE_MULTIPLIER = 3;
const GRID3D_CARD_GAP = 48;
export const GRID3D_WINDOW_RADIUS = 18;
export const GRID3D_LEAP_CARDS = 4;
const PROGRAMMATIC_SCROLL_SETTLE_PX = 3;
const PROGRAMMATIC_SCROLL_TIMEOUT_MS = 600;
const PROGRAMMATIC_SCROLL_IDLE_TIMEOUT_MS = 250;
const WHEEL_SMOOTHING_SETTLE_DISTANCE = 0.5;
const WHEEL_SMOOTHING_MIN_PROGRESS = 0.01;
const WHEEL_SMOOTHING_MAX_DURATION_MS = 800;

export interface Grid3DWheelInput {
    delta: number;
    isDiscreteMouseWheel: boolean;
}

// Normalizes browser wheel units while keeping high-frequency trackpad input on the direct-scroll path.
export const resolveGrid3DWheelInput = (
    deltaX: number,
    deltaY: number,
    deltaMode: number,
    pageSize: number,
): Grid3DWheelInput => {
    const rawDelta = Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY;
    const unitScale = deltaMode === 1
        ? 32
        : deltaMode === 2
            ? Math.max(pageSize, 1)
            : 1;

    return {
        delta: rawDelta * unitScale,
        isDiscreteMouseWheel: deltaMode !== 0 || Math.abs(rawDelta) >= DISCRETE_WHEEL_PIXEL_THRESHOLD,
    };
};

/**
 * Serializes item IDs safely to prevent collision when IDs contain commas (e.g. folder paths).
 */
export const getGrid3DItemsSignature = (items: { id: string | number }[]): string =>
    JSON.stringify(items.map(item => String(item.id)));

/**
 * Calculates clamped target scrollLeft to center the card at the given index.
 */
export const getGrid3DTargetScrollLeft = (
    index: number,
    containerWidth: number,
    scrollWidth: number,
    cardPitch: number,
    coverSize: number,
    edgePadding: number,
): number => {
    const maxScrollLeft = Math.max(0, scrollWidth - containerWidth);
    const rawTarget = edgePadding + index * cardPitch + coverSize / 2 - containerWidth / 2;
    return Math.max(0, Math.min(maxScrollLeft, rawTarget));
};

/**
 * Identifies the layout the cached card centers were measured in. The card count alone is not
 * enough: `coverSize` and `edgePadding` move every card whenever a container breakpoint flips or
 * the floating player appears, and neither changes the count.
 */
export const getGrid3DCardGeometryKey = (
    cardCount: number,
    viewportWidth: number,
    firstCardWidth: number,
    firstCardOffsetLeft: number,
): string => `${cardCount}:${viewportWidth}:${firstCardWidth}:${firstCardOffsetLeft}`;

const clampFocusedIndex = (index: number, itemCount: number) => {
    if (itemCount <= 0 || !Number.isFinite(index)) {
        return 0;
    }

    return Math.min(Math.max(0, Math.trunc(index)), itemCount - 1);
};

export const getGrid3DWindowRange = (
    focusedIndex: number,
    itemCount: number,
    radius = GRID3D_WINDOW_RADIUS,
): { start: number; end: number } => {
    const safeIndex = clampFocusedIndex(focusedIndex, itemCount);
    return {
        start: Math.max(0, safeIndex - radius),
        end: Math.min(itemCount, safeIndex + radius + 1),
    };
};

export type Grid3DTransitionMode = 'none' | 'direct' | 'leap';

/**
 * Resolves the transition mode for external focus changes:
 * - 'none': Immediate jump (list change, same index, or reduced motion).
 * - 'direct': Continuous smooth scroll within the rendered window radius.
 * - 'leap': Distant jump that stages cards near the destination before smoothly gliding in.
 */
export const resolveGrid3DTransitionMode = ({
    isListChanged,
    prevIndex,
    nextIndex,
    reduceMicroMotion = false,
}: {
    isListChanged: boolean;
    prevIndex: number;
    nextIndex: number;
    reduceMicroMotion?: boolean;
}): Grid3DTransitionMode => {
    if (reduceMicroMotion || isListChanged || prevIndex === nextIndex) {
        return 'none';
    }
    if (Math.abs(nextIndex - prevIndex) <= GRID3D_WINDOW_RADIUS) {
        return 'direct';
    }
    return 'leap';
};

/**
 * Resolves staging index and scroll direction for leap transitions.
 */
export const resolveGrid3DLeapPlan = ({
    prevIndex,
    nextIndex,
    itemCount,
    leapCards = GRID3D_LEAP_CARDS,
}: {
    prevIndex: number;
    nextIndex: number;
    itemCount: number;
    leapCards?: number;
}): { direction: number; stagingIndex: number } => {
    const direction = Math.sign(nextIndex - prevIndex);
    const stagingIndex = clampFocusedIndex(nextIndex - direction * leapCards, itemCount);
    return { direction, stagingIndex };
};

export const Grid3DSlider: React.FC<Grid3DSliderProps> = ({
    items,
    focusedIndex,
    onFocusedIndexChange,
    onSelect,
    isInteractive = true,
    isLoading = false,
    emptyMessage,
    isDaylight,
    hasFloatingPlayer = false,
    cardGap = GRID3D_CARD_GAP,
    shelf3d = false,
}) => {
    const { t } = useTranslation();
    const grid3dCardStyle = useHomeLayoutSettingsStore(state => state.grid3dCardStyle);
    const reduceMicroMotion = useReducedMotionFor('uiMicroMotion');

    const scrollContainerRef = useRef<HTMLDivElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const onFocusedIndexChangeRef = useRef(onFocusedIndexChange);
    const focusedIndexRef = useRef(focusedIndex);
    const lastInternalFocusRef = useRef<number | null>(null);
    const prevItemsSignatureRef = useRef<string | null>(null);
    const prevFocusedIndexRef = useRef(focusedIndex);
    const isProgrammaticScrollRef = useRef(false);
    const programmaticTargetLeftRef = useRef<number | null>(null);
    const programmaticScrollTimeoutRef = useRef<any>(null);
    const lastKeyboardNavTimeRef = useRef(0);
    const wheelIdleTimerRef = useRef<any>(null);
    const momentumVelocityRef = useRef(0);
    const momentumRafRef = useRef<number | null>(null);
    const wheelSmoothingRafRef = useRef<number | null>(null);
    const wheelSmoothingTargetRef = useRef<number | null>(null);
    const wheelSmoothingLastTimeRef = useRef(0);
    const wheelSmoothingStartedAtRef = useRef(0);
    const isDraggingRef = useRef(false);
    const startXRef = useRef(0);
    const scrollLeftRef = useRef(0);
    const dragDistanceRef = useRef(0);
    const lastDragScrollRef = useRef(0);
    const lastDragTimeRef = useRef(0);

    // 书架展开的是哪一张（null = 合上）。用「点中的索引」而不是「当前居中索引」：
    // 点击后滚动还在路上，被点的那张就已经开始飞了，观感才连贯。
    const [shelfActiveIndex, setShelfActiveIndex] = useState<number | null>(null);
    const shelfOpen = shelfActiveIndex !== null;

    const [containerSize, setContainerSize] = useState(() => {
        if (typeof window === 'undefined') {
            return { width: 0, height: 0 };
        }
        return { width: window.innerWidth, height: window.innerHeight };
    });

    focusedIndexRef.current = focusedIndex;

    useEffect(() => {
        onFocusedIndexChangeRef.current = onFocusedIndexChange;
    }, [onFocusedIndexChange]);

    useEffect(() => {
        const element = containerRef.current;
        if (!element) return;

        const updateContainerSize = () => {
            const nextWidth = element.clientWidth;
            const nextHeight = element.clientHeight;

            setContainerSize((prev) => (
                prev.width === nextWidth && prev.height === nextHeight
                    ? prev
                    : { width: nextWidth, height: nextHeight }
            ));
        };

        updateContainerSize();

        if (typeof ResizeObserver === 'undefined') {
            window.addEventListener('resize', updateContainerSize);
            return () => window.removeEventListener('resize', updateContainerSize);
        }

        const observer = new ResizeObserver(updateContainerSize);
        observer.observe(element);

        return () => observer.disconnect();
    }, []);

    const isDesktopWidth = containerSize.width >= 768;
    const isNarrowLayout = containerSize.width > 0 && containerSize.width < 768;
    const isShortLayout = containerSize.height > 0 && containerSize.height < (hasFloatingPlayer ? 420 : 380);
    const useCompactMetrics = isNarrowLayout || isShortLayout;
    const isLargeDesktop = !useCompactMetrics
        && isDesktopWidth
        && containerSize.width >= 1440
        && containerSize.height >= (hasFloatingPlayer ? 660 : 600);
    const isUltraDesktop = !useCompactMetrics
        && isDesktopWidth
        && containerSize.width >= 2000
        && containerSize.height >= (hasFloatingPlayer ? 780 : 720);

    // 横屏矮窗（手机横过来）：原来按 218 走，420 高的屏上封面几乎顶到上下两头，还压到顶部那排页签上。
    // 这一档改成按框高反算：卡片要按聚焦那张的最大缩放、再加上影子，整块落在横向滚动容器的框内
    // （容器底边是硬裁切线），并且预先留下「整排往下让」的那点余量，不然下移多少就在下面切一条直线。
    const isLandscapeShort = containerSize.height > 0
        && containerSize.height <= 560
        && containerSize.width > containerSize.height;
    const cardPeakScale = grid3dCardStyle === 'image' ? 1.25 : 1.2;
    const fitBoxHeight = containerSize.height;
    const vinylDropWanted = Math.round(fitBoxHeight * 0.05);
    const baseCoverSize = isLandscapeShort
        ? Math.round(Math.min(
            196,
            Math.max(118, (fitBoxHeight - 2 * (vinylDropWanted + VINYL_SHADOW_ROOM)) / cardPeakScale),
        ))
        : useCompactMetrics
            ? (isDesktopWidth ? 208 : 192)
            : (isDesktopWidth ? (isUltraDesktop ? 360 : isLargeDesktop ? 312 : 218) : 224);
    // 书架模式下唱片整体要更大一档：盘面是斜插的，横向被透视吃掉一大截，按正放的尺寸看就是小一号。
    // 这里用框高反算「展平后还留一点边」的上限，再和基础档取大——只放大，任何情况下不缩小。
    // 展平时唱片最高 = coverSize × 外层距离缩放(1.2) × 姿态 scale(1.02)，再留一点上下余量。
    const shelfFitBox = fitBoxHeight;
    // 实测：展平那张的外框 ≈ coverSize × 1.31（外层距离缩放 1.2 × 姿态 1.02 × 透视投影），
    // 除这个系数就得到「不被上下边切到」的上限。
    const shelfFitSize = shelfFitBox > 0
        ? Math.floor((shelfFitBox - 2 * 6) / 1.31)
        : baseCoverSize;
    const coverSize = shelf3d
        ? (shelfFitSize > 0
            ? Math.round(Math.max(96, Math.min(Math.round(baseCoverSize * 1.16), shelfFitSize)))
            : baseCoverSize)
        : baseCoverSize;
    const edgePadding = Math.max(0, (containerSize.width - coverSize) / 2);
    // 两片之间的缝：架子是斜插的，原来的 48 摊开在视觉上像隔了一米，书架模式收窄一半。
    const effectiveCardGap = shelf3d ? Math.max(16, Math.round(cardGap * 0.55)) : cardGap;
    // 整排往下让一点：横屏矮窗里框就那么高，靠 padding 下移会在框底切一刀，
    // 所以整块（含它的裁切线）一起往下挪，下面还有一大片空地，够让。
    const shelfShiftY = shelf3d && isLandscapeShort && shelfFitBox > 0
        ? Math.round(Math.min(28, shelfFitBox * 0.12))
        : 0;

    // 横屏时这一排唱片比正中稍低一点更好看（原来贴着上面那排页签，下面空出一大截）。
    // 具体让多少由「框里还剩多少空」定：卡片按最大缩放 + 影子全部塞进框内之后，剩下的才是可用的下移量。
    const vinylRoom = isLandscapeShort
        ? (containerSize.height - coverSize * cardPeakScale) / 2
        : 0;
    const vinylDrop = isLandscapeShort
        ? Math.max(0, Math.min(vinylDropWanted, Math.floor(vinylRoom - VINYL_SHADOW_ROOM)))
        : 0;
    // 框里空得开就用原来那层大漫射（落地感强），框很紧就换薄影：容器底边会裁切，
    // 大影子伸出去照样被切出一道线，这时薄影反而是干净的。
    const useLargeCardShadow = !isLandscapeShort || vinylRoom >= 80;

    const safeFocusedIndex = clampFocusedIndex(focusedIndex, items.length);
    const itemsSignature = useMemo(() => getGrid3DItemsSignature(items), [items]);

    // ── 3D 书架：GSAP 只动内层「姿态层」，外层 index 盒子的滚动位移/缩放还在原逻辑里，两边不抢 transform ──
    const applyShelfPose = useCallback((node: HTMLElement, pose: ShelfPoseKey, immediate: boolean) => {
        const p = SHELF_POSE[pose];
        const props = {
            rotateX: p.rotateX,
            rotateY: p.rotateY,
            rotateZ: p.rotateZ,
            z: p.z,
            scale: p.scale,
            opacity: p.opacity,
            transformOrigin: '50% 50%',
        };
        // 立即态必须同步落样式：首帧（比如从歌曲页返回歌单页）要是先按原样画一帧再补间，
        // 看到的就是「先一张圆封面，卡一下再把唱片套上去」。gsap.set 不发 tween，直接写。
        if (immediate) {
            gsap.killTweensOf(node);
            gsap.set(node, props);
            return;
        }
        gsap.to(node, {
            ...props,
            // 不再补间 filter：模糊/亮度每帧重建图层，手机上就是那一卡一卡的来源。
            // 远近层次改用大小衰减、明暗和透视表现。
            duration: pose === 'active' ? 0.8 : 0.6,
            // 只有飞出来那张给回弹，背景那些用平滑减速，否则整片一起弹会显得廉价
            ease: pose === 'active' ? 'back.out(1.5)' : 'power2.out',
            overwrite: 'auto', // hover / 展开 / 收回 的 tween 会互相打断，不设这个会抖出残影
            force3D: true,
        });
    }, []);

    // 展开态变化时重排：中间那张 active，其余 pushed；收起时全部回书架。
    // 用 layout effect：首帧（尤其是从歌曲页返回）就要是「已经斜插好的架子」，
    // 不能先按原样画一帧再补间，否则看到的就是圆封面卡一下再套唱片。
    const poseSettledRef = useRef(false);
    const posedSignatureRef = useRef('');
    useLayoutEffect(() => {
        if (!shelf3d) {
            poseSettledRef.current = false;
            posedSignatureRef.current = '';
            return;
        }
        const container = scrollContainerRef.current;
        if (!container) return;
        const nodes = container.querySelectorAll<HTMLElement>('[data-shelf-pose]');
        // 首次落位、换数据源（切页签/返回）都直接落位；只有用户在架子上操作才补间
        const snap = reduceMicroMotion
            || !poseSettledRef.current
            || posedSignatureRef.current !== itemsSignature;
        nodes.forEach(node => {
            const index = Number(node.dataset.shelfPose);
            const pose: ShelfPoseKey = shelfActiveIndex !== null
                ? index === shelfActiveIndex ? 'active' : 'pushed'
                : index === safeFocusedIndex ? 'restFocus' : 'rest';
            applyShelfPose(node, pose, snap);
        });
        poseSettledRef.current = true;
        posedSignatureRef.current = itemsSignature;
    }, [shelf3d, shelfActiveIndex, safeFocusedIndex, applyShelfPose, reduceMicroMotion, itemsSignature]);

    // 换数据源、切页签、收起书架模式时，状态归位（layout effect：别让上一页的展开态画出一帧）
    useLayoutEffect(() => {
        setShelfActiveIndex(null);
    }, [itemsSignature, shelf3d]);

    // 点空白收书架：target 必须是容器/空轨本身，点到卡片上（target 是卡）不算
    const handleShelfBlankClick = (event: React.MouseEvent) => {
        if (!shelf3d) return;
        if (event.target === event.currentTarget) setShelfActiveIndex(null);
    };

    // 悬停：只有书架静止时才响应，避免和展开动画抢同一批属性
    const handleShelfHover = useCallback((index: number, entering: boolean) => {
        if (!shelf3d || shelfOpen || dragDistanceRef.current >= 8) return;
        const node = scrollContainerRef.current?.querySelector<HTMLElement>(`[data-shelf-pose="${index}"]`);
        if (!node) return;
        const back: ShelfPoseKey = index === safeFocusedIndex ? 'restFocus' : 'rest';
        applyShelfPose(node, entering ? 'hover' : back, false);
    }, [shelf3d, shelfOpen, safeFocusedIndex, applyShelfPose]);

    const loadedIndices = useMemo(() => {
        const indexes = new Set<number>();
        const start = Math.max(0, safeFocusedIndex - 12);
        const end = Math.min(items.length - 1, safeFocusedIndex + 12);
        for (let index = start; index <= end; index += 1) indexes.add(index);
        return indexes;
    }, [items.length, safeFocusedIndex]);

    const { start: windowStart, end: windowEnd } = getGrid3DWindowRange(safeFocusedIndex, items.length);
    const windowedItems = items.slice(windowStart, windowEnd);
    const cardPitch = coverSize + effectiveCardGap;
    const leadingSpacerWidth = windowStart * cardPitch;
    const remainingItemCount = items.length - windowEnd;
    const trailingSpacerWidth = remainingItemCount > 0
        ? remainingItemCount * coverSize + Math.max(0, remainingItemCount - 1) * effectiveCardGap
        : 0;

    const updateCardTransforms = useCallback(() => {
        const container = scrollContainerRef.current;
        if (!container) return undefined;
        const maxDist = 600;
        const isImage = grid3dCardStyle === 'image';
        const peakScale = isImage ? 1.25 : 1.2;
        // 书架模式：远的收得没那么狠（透视那层还会再缩一次），近的保持撑住
        const minScale = shelf3d ? 0.62 : 0.5;
        const cards = container.querySelectorAll<HTMLElement>('[data-grid3d-index]');
        const viewportWidth = container.clientWidth;
        const containerCenter = container.scrollLeft + viewportWidth / 2;
        const closestIndex = clampFocusedIndex(
            Math.round((containerCenter - edgePadding - coverSize / 2) / cardPitch),
            items.length,
        );
        for (let i = 0; i < cards.length; i++) {
            const el = cards[i];
            const itemIndex = Number(el.dataset.grid3dIndex);
            const cardCenter = edgePadding + itemIndex * cardPitch + coverSize / 2;
            const pixelDist = Math.abs(cardCenter - containerCenter);
            const tValue = Math.min(pixelDist / maxDist, 1);

            const scale = peakScale - (peakScale - minScale) * tValue;
            const opacity = Math.max(0.15, 1.0 - 0.85 * tValue);
            const y = -6 * (1 - tValue);
            const z = Math.max(1, Math.round(10 - 9 * tValue));

            el.style.transform = `scale(${scale}) translateY(${y}px)`;
            // 书架模式：明暗主要由里层姿态层按状态给（rest/hover/active/pushed），
            // 这里只补一层很轻的「越远越淡」——这就是取消模糊之后剩下的景深线索，
            // 给太重远处那几张会淡到看不见，架子就散了。
            el.style.opacity = shelf3d ? String(0.6 + 0.4 * (1 - tValue)) : String(opacity);
            el.style.zIndex = String(z);
        }

        return closestIndex;
    }, [cardPitch, coverSize, edgePadding, grid3dCardStyle, items.length, shelf3d]);

    const reportFocusedIndex = useCallback((index: number) => {
        const nextIndex = clampFocusedIndex(index, items.length);
        if (nextIndex === focusedIndexRef.current) {
            return;
        }

        lastInternalFocusRef.current = nextIndex;
        onFocusedIndexChangeRef.current(nextIndex);
    }, [items.length]);

    const stopMomentum = useCallback(() => {
        if (momentumRafRef.current !== null) {
            cancelAnimationFrame(momentumRafRef.current);
            momentumRafRef.current = null;
        }
        momentumVelocityRef.current = 0;
    }, []);

    const stopWheelSmoothing = useCallback(() => {
        if (wheelSmoothingRafRef.current !== null) {
            cancelAnimationFrame(wheelSmoothingRafRef.current);
            wheelSmoothingRafRef.current = null;
        }
        wheelSmoothingTargetRef.current = null;
        wheelSmoothingLastTimeRef.current = 0;
        wheelSmoothingStartedAtRef.current = 0;
    }, []);

    // Coalesces low-frequency mouse-wheel notches into one compositor-friendly scroll update per frame.
    const smoothDiscreteWheelBy = useCallback((delta: number) => {
        const container = scrollContainerRef.current;
        if (!container) return;

        const maxScrollLeft = Math.max(0, container.scrollWidth - container.clientWidth);
        const currentTarget = wheelSmoothingTargetRef.current ?? container.scrollLeft;
        wheelSmoothingTargetRef.current = Math.max(
            0,
            Math.min(maxScrollLeft, currentTarget + delta * DISCRETE_WHEEL_DISTANCE_MULTIPLIER),
        );
        wheelSmoothingStartedAtRef.current = performance.now();

        if (wheelSmoothingRafRef.current !== null) return;

        const tick = (now: number) => {
            const activeContainer = scrollContainerRef.current;
            const target = wheelSmoothingTargetRef.current;
            if (!activeContainer || target === null) {
                stopWheelSmoothing();
                return;
            }

            const elapsed = wheelSmoothingLastTimeRef.current === 0
                ? 16.67
                : Math.min(now - wheelSmoothingLastTimeRef.current, 32);
            wheelSmoothingLastTimeRef.current = now;
            const progress = 1 - Math.pow(0.78, elapsed / 16.67);
            const liveMaxScrollLeft = Math.max(
                0,
                activeContainer.scrollWidth - activeContainer.clientWidth,
            );
            const boundedTarget = Math.max(0, Math.min(liveMaxScrollLeft, target));
            wheelSmoothingTargetRef.current = boundedTarget;
            const beforeScrollLeft = activeContainer.scrollLeft;
            const remaining = boundedTarget - beforeScrollLeft;
            const totalElapsed = wheelSmoothingStartedAtRef.current > 0
                ? now - wheelSmoothingStartedAtRef.current
                : 0;

            if (
                Math.abs(remaining) <= WHEEL_SMOOTHING_SETTLE_DISTANCE
                || totalElapsed >= WHEEL_SMOOTHING_MAX_DURATION_MS
            ) {
                activeContainer.scrollLeft = boundedTarget;
                stopWheelSmoothing();
                return;
            }

            activeContainer.scrollLeft += remaining * progress;
            const actualProgress = Math.abs(activeContainer.scrollLeft - beforeScrollLeft);
            if (actualProgress < WHEEL_SMOOTHING_MIN_PROGRESS) {
                activeContainer.scrollLeft = boundedTarget;
                stopWheelSmoothing();
                return;
            }

            wheelSmoothingRafRef.current = requestAnimationFrame(tick);
        };

        wheelSmoothingRafRef.current = requestAnimationFrame(tick);
    }, [stopWheelSmoothing]);

    const startMomentum = useCallback(() => {
        const container = scrollContainerRef.current;
        if (!container || Math.abs(momentumVelocityRef.current) < 0.5) return;

        let lastTime = performance.now();
        const friction = 0.80;

        const tick = (now: number) => {
            const elapsed = now - lastTime;
            lastTime = now;
            const frames = elapsed / 16.67;
            momentumVelocityRef.current *= Math.pow(friction, frames);

            if (Math.abs(momentumVelocityRef.current) < 0.5) {
                momentumVelocityRef.current = 0;
                momentumRafRef.current = null;
                return;
            }

            container.scrollLeft += momentumVelocityRef.current;
            momentumRafRef.current = requestAnimationFrame(tick);
        };

        momentumRafRef.current = requestAnimationFrame(tick);
    }, []);

    const clearProgrammaticScrollState = useCallback(() => {
        isProgrammaticScrollRef.current = false;
        programmaticTargetLeftRef.current = null;
        if (programmaticScrollTimeoutRef.current) {
            clearTimeout(programmaticScrollTimeoutRef.current);
            programmaticScrollTimeoutRef.current = null;
        }
    }, []);

    const armProgrammaticScrollTimeout = useCallback((timeoutMs: number) => {
        if (programmaticScrollTimeoutRef.current) {
            clearTimeout(programmaticScrollTimeoutRef.current);
        }
        programmaticScrollTimeoutRef.current = setTimeout(() => {
            clearProgrammaticScrollState();
        }, timeoutMs);
    }, [clearProgrammaticScrollState]);

    const stopKineticScroll = useCallback(() => {
        if (wheelIdleTimerRef.current) {
            clearTimeout(wheelIdleTimerRef.current);
            wheelIdleTimerRef.current = null;
        }
        stopWheelSmoothing();
        stopMomentum();
    }, [stopMomentum, stopWheelSmoothing]);

    const centerIndex = useCallback((index: number, behavior: ScrollBehavior = 'smooth') => {
        if (index < 0 || index >= items.length) return;
        const container = scrollContainerRef.current;
        if (!container) return;

        const targetScrollLeft = getGrid3DTargetScrollLeft(
            index,
            container.clientWidth,
            container.scrollWidth,
            cardPitch,
            coverSize,
            edgePadding,
        );

        isProgrammaticScrollRef.current = true;
        programmaticTargetLeftRef.current = targetScrollLeft;
        armProgrammaticScrollTimeout(PROGRAMMATIC_SCROLL_TIMEOUT_MS);

        container.scrollTo({
            left: targetScrollLeft,
            behavior,
        });
    }, [armProgrammaticScrollTimeout, cardPitch, coverSize, edgePadding, items.length]);

    const scrollToIndex = useCallback((index: number) => {
        if (!isInteractive) return;
        stopKineticScroll();
        reportFocusedIndex(index);
        centerIndex(index, 'smooth');
    }, [centerIndex, isInteractive, reportFocusedIndex, stopKineticScroll]);

    useEffect(() => {
        if (isLoading || items.length === 0) return;
        const nextIndex = clampFocusedIndex(focusedIndex, items.length);

        if (nextIndex !== focusedIndex) {
            onFocusedIndexChangeRef.current(nextIndex);
            return;
        }

        const isListChanged = prevItemsSignatureRef.current !== itemsSignature;
        const prevIndex = prevFocusedIndexRef.current;

        prevItemsSignatureRef.current = itemsSignature;
        prevFocusedIndexRef.current = nextIndex;

        if (lastInternalFocusRef.current === nextIndex) {
            lastInternalFocusRef.current = null;
            const frameId = requestAnimationFrame(() => updateCardTransforms());
            return () => cancelAnimationFrame(frameId);
        }

        const transitionMode = resolveGrid3DTransitionMode({
            isListChanged,
            prevIndex,
            nextIndex,
            reduceMicroMotion,
        });

        const frameId = requestAnimationFrame(() => {
            if (transitionMode === 'leap') {
                const { stagingIndex } = resolveGrid3DLeapPlan({
                    prevIndex,
                    nextIndex,
                    itemCount: items.length,
                });
                centerIndex(stagingIndex, 'auto');
                updateCardTransforms();
                centerIndex(nextIndex, 'smooth');
            } else {
                centerIndex(nextIndex, transitionMode === 'direct' ? 'smooth' : 'auto');
                updateCardTransforms();
            }
        });
        return () => cancelAnimationFrame(frameId);
    }, [centerIndex, focusedIndex, isLoading, items.length, itemsSignature, reduceMicroMotion, updateCardTransforms]);

    const handleScroll = useCallback(() => {
        if (!isInteractive) {
            updateCardTransforms();
            return;
        }

        const container = scrollContainerRef.current;
        if (!container) return;

        const closestIndex = updateCardTransforms();

        if (isProgrammaticScrollRef.current) {
            if (programmaticTargetLeftRef.current !== null) {
                const diff = Math.abs(container.scrollLeft - programmaticTargetLeftRef.current);
                if (diff < PROGRAMMATIC_SCROLL_SETTLE_PX) {
                    clearProgrammaticScrollState();
                } else {
                    // 原生平滑滚动仍在活跃推进中：通过空闲看门狗续期抑制窗口，防止远距离平滑滚动超过初始超时而提前上报中间焦点。
                    // 只要浏览器仍在触发 scroll 事件朝目标推进就持续抑制；若滚动停止或卡死，将在空闲超时后兜底恢复。
                    armProgrammaticScrollTimeout(PROGRAMMATIC_SCROLL_IDLE_TIMEOUT_MS);
                }
            } else {
                clearProgrammaticScrollState();
            }
            return;
        }

        if (closestIndex !== undefined) {
            reportFocusedIndex(closestIndex);
        }

    }, [armProgrammaticScrollTimeout, clearProgrammaticScrollState, isInteractive, reportFocusedIndex, updateCardTransforms]);

    const handleMouseDown = (event: React.MouseEvent) => {
        if (!isInteractive || !scrollContainerRef.current || event.button !== 0) return;

        // 用户主动拖拽接管滚动，解除程序化滚动的抑制并恢复焦点实时上报，避免拖拽打断期间焦点被卡住。
        clearProgrammaticScrollState();
        stopKineticScroll();
        isDraggingRef.current = true;
        startXRef.current = event.pageX - scrollContainerRef.current.offsetLeft;
        scrollLeftRef.current = scrollContainerRef.current.scrollLeft;
        dragDistanceRef.current = 0;
        lastDragScrollRef.current = scrollContainerRef.current.scrollLeft;
        lastDragTimeRef.current = performance.now();
    };

    const handleMouseMove = (event: React.MouseEvent) => {
        if (!isInteractive || !isDraggingRef.current || !scrollContainerRef.current) return;

        event.preventDefault();
        const x = event.pageX - scrollContainerRef.current.offsetLeft;
        const walk = (x - startXRef.current) * 1.5;
        dragDistanceRef.current = Math.abs(walk);
        // 拖起来了就说明是在翻架子，不是在点卡：把展开状态收掉
        if (shelf3d && dragDistanceRef.current >= 8) setShelfActiveIndex(null);

        scrollContainerRef.current.scrollLeft = scrollLeftRef.current - walk;
        const nowScroll = scrollContainerRef.current.scrollLeft;

        const now = performance.now();
        const dt = now - lastDragTimeRef.current;
        if (dt > 0) {
            momentumVelocityRef.current = (nowScroll - lastDragScrollRef.current) / dt * 16;
        }
        lastDragScrollRef.current = nowScroll;
        lastDragTimeRef.current = now;
    };

    const handleMouseUpOrLeave = () => {
        if (!isInteractive || !isDraggingRef.current) return;
        isDraggingRef.current = false;
        startMomentum();
    };

    useEffect(() => {
        if (!isInteractive) return;

        const handleKeyDown = (event: KeyboardEvent) => {
            // A window or a dialog over the page has the keyboard.
            if (hasBlockingWindow()) return;
            const target = event.target;
            if (
                target instanceof HTMLElement
                && (target.isContentEditable || Boolean(target.closest('button, input, select, textarea, a[href]')))
            ) {
                return;
            }

            if (event.key === 'Escape' && shelf3d) {
                setShelfActiveIndex(null);
                return;
            }

            if (event.key === 'Enter') {
                if (event.repeat || items.length === 0) return;
                event.preventDefault();
                const focusedItem = items[safeFocusedIndex];
                if (focusedItem) onSelect(focusedItem, safeFocusedIndex);
                return;
            }

            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
                return;
            }

            event.preventDefault();
            const now = performance.now();
            if (now - lastKeyboardNavTimeRef.current < 200) return;
            lastKeyboardNavTimeRef.current = now;
            scrollToIndex(event.key === 'ArrowLeft' ? safeFocusedIndex - 1 : safeFocusedIndex + 1);
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isInteractive, items, onSelect, safeFocusedIndex, scrollToIndex, shelf3d]);

    useEffect(() => {
        const container = scrollContainerRef.current;
        if (!container || !isInteractive) return;

        const handleWheelEvent = (event: WheelEvent) => {
            event.preventDefault();

            // 滚轮 = 用户要翻架子，先把展开的那张收回去
            if (shelf3d) setShelfActiveIndex(null);

            // 用户滚轮主动接管滚动，解除程序化抑制并打断惯性滚动。
            clearProgrammaticScrollState();
            stopMomentum();
            const wheelInput = resolveGrid3DWheelInput(
                event.deltaX,
                event.deltaY,
                event.deltaMode,
                container.clientWidth,
            );

            if (wheelInput.isDiscreteMouseWheel) {
                if (wheelIdleTimerRef.current) {
                    clearTimeout(wheelIdleTimerRef.current);
                    wheelIdleTimerRef.current = null;
                }
                smoothDiscreteWheelBy(wheelInput.delta);
                return;
            }

            stopWheelSmoothing();
            const scaled = wheelInput.delta * 0.6;
            container.scrollLeft += scaled;
            momentumVelocityRef.current = scaled;

            if (wheelIdleTimerRef.current) clearTimeout(wheelIdleTimerRef.current);
            wheelIdleTimerRef.current = setTimeout(() => {
                startMomentum();
            }, 80);
        };

        container.addEventListener('wheel', handleWheelEvent, { passive: false });
        return () => {
            container.removeEventListener('wheel', handleWheelEvent);
            if (wheelIdleTimerRef.current) clearTimeout(wheelIdleTimerRef.current);
        };
    }, [clearProgrammaticScrollState, isInteractive, smoothDiscreteWheelBy, startMomentum, stopMomentum, stopWheelSmoothing]);

    // Repaints the fixed card window after layout or focus changes.
    useEffect(() => {
        const frameId = requestAnimationFrame(() => updateCardTransforms());
        return () => cancelAnimationFrame(frameId);
    }, [containerSize, coverSize, edgePadding, isLoading, itemsSignature, windowStart, windowedItems.length, updateCardTransforms]);

    useEffect(() => {
        return () => {
            clearProgrammaticScrollState();
            stopKineticScroll();
        };
    }, [clearProgrammaticScrollState, stopKineticScroll]);

    return (
        <div
            ref={containerRef}
            className="w-full flex-1 flex flex-col justify-center relative min-h-0 select-none"
            style={shelfShiftY > 0 ? { transform: `translateY(${shelfShiftY}px)` } : undefined}
        >
            <div
                ref={scrollContainerRef}
                data-grid3d-slider
                tabIndex={-1}
                onScroll={handleScroll}
                onClick={handleShelfBlankClick}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUpOrLeave}
                onMouseLeave={handleMouseUpOrLeave}
                className={`w-full flex items-center overflow-x-auto overflow-y-hidden py-24 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden focus:outline-none ${
                    isInteractive ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
                }`}
                style={{
                    scrollbarWidth: 'none',
                    // 上下这层留白是给「斜插/放大后溢出行盒」的唱片留的，去掉了就会被 overflow 切掉；
                    // 书架模式只把上边的留白加大一点，整排视觉上压低。
                    ...(shelf3d
                        ? { paddingTop: 'calc(6rem + 24px)', paddingBottom: '6rem' }
                        : (vinylDrop > 0 ? { paddingTop: `calc(6rem + ${vinylDrop * 2}px)` } : null)),
                }}
            >
                <div
                    className="flex"
                    style={{ paddingInline: edgePadding }}
                    onClick={handleShelfBlankClick}
                >
                    {isLoading ? (
                        Array.from({ length: 5 }).map((_, index) => (
                            <div key={`skeleton-${index}`} className="shrink-0 pointer-events-none select-none">
                                {grid3dCardStyle === 'image' ? (
                                    <div
                                        className="aspect-square rounded-2xl animate-pulse bg-zinc-200/20 dark:bg-zinc-800/20 border border-white/5 shadow-inner"
                                        style={{ width: coverSize, height: coverSize }}
                                    />
                                ) : (
                                    <div
                                        className="rounded-xl border border-white/5 p-4 flex flex-col items-center backdrop-blur-md shadow-lg"
                                        style={{ width: coverSize }}
                                    >
                                        <div className="w-full aspect-square rounded-lg animate-pulse bg-zinc-200/20 dark:bg-zinc-800/20 mb-4" />
                                        <div className="w-full text-left pt-2 space-y-2">
                                            <div className="h-4 w-3/4 animate-pulse bg-zinc-200/20 dark:bg-zinc-800/20 rounded-md" />
                                            <div className="h-3 w-1/2 animate-pulse bg-zinc-200/20 dark:bg-zinc-800/20 rounded-md" />
                                        </div>
                                    </div>
                                )}
                            </div>
                        ))
                    ) : items.length === 0 ? (
                        <div className="opacity-40 text-sm font-sans flex items-center justify-center w-[20vw] shrink-0 text-center">
                            {emptyMessage || t('ui.noItemsFound')}
                        </div>
                    ) : (
                        <>
                        {leadingSpacerWidth > 0 && (
                            <div aria-hidden="true" className="shrink-0" style={{ width: leadingSpacerWidth }} />
                        )}
                        {windowedItems.map((item, localIndex) => {
                            const index = windowStart + localIndex;
                            const isFocused = index === safeFocusedIndex;
                            const folderPath = getLocalFolderPath(item);
                            const displayName = getGrid3DSliderDisplayName(item);
                            const secondaryText = getGrid3DSliderSecondaryText(item);
                            const summaryText = getGrid3DSliderSummaryText(item);
                            // 圆标里的字随卡大小走：小卡不至于挤成一团，大卡也不至于小得看不清。
                            const labelTitleSize = Math.round(Math.min(14, Math.max(10, coverSize * 0.058)));
                            const labelSubSize = Math.round(Math.min(11, Math.max(8, coverSize * 0.044)));

                            return (
                                <div
                                    key={item.id}
                                    data-grid3d-index={index}
                                    className="shrink-0 cursor-pointer pointer-events-auto select-none"
                                    style={{
                                        marginRight: index < items.length - 1 ? effectiveCardGap : 0,
                                        // 书架模式下每张卡自带透视：盘面 translateZ 才有纵深，且各卡灭点一致
                                        ...(shelf3d ? { perspective: '1200px' } : null),
                                    }}
                                    onPointerEnter={() => handleShelfHover(index, true)}
                                    onPointerLeave={() => handleShelfHover(index, false)}
                                    onClick={() => {
                                        if (!isInteractive || dragDistanceRef.current >= 8) return;
                                        if (!shelf3d) {
                                            if (isFocused) {
                                                onSelect(item, index);
                                            } else {
                                                scrollToIndex(index);
                                            }
                                            return;
                                        }
                                        // 书架：点一张 = 它飞到正中展开；已经在正中且展开时再点 = 打开歌单
                                        // （沿用这个页面原来的两次点击：先聚焦、再进入）
                                        if (shelfActiveIndex === index) {
                                            // 进歌单之前先把「展开」这档收掉：不然后面返回时这一帧还是展平的大圆，
                                            // 看着就像先给一张圆封面，再卡一下把唱片套上去。
                                            setShelfActiveIndex(null);
                                            onSelect(item, index);
                                        } else {
                                            if (!isFocused) scrollToIndex(index);
                                            setShelfActiveIndex(index);
                                        }
                                    }}
                                	>
                                    {/* 姿态层：GSAP 只动这个盒子（rotateX/Y/Z + scale + z + 滤镜），
                                        外层 index 盒子的滚动位移/缩放仍归滚动逻辑，两边不抢 transform。 */}
                                    <div
                                        data-shelf-pose={shelf3d ? index : undefined}
                                        style={{
                                            width: coverSize,
                                            height: coverSize,
                                            transformStyle: 'preserve-3d',
                                            willChange: shelf3d ? 'transform, opacity' : undefined,
                                        }}
                                    >
                                    {grid3dCardStyle === 'image' ? (
                                        <div
                                            className={`aspect-square rounded-2xl overflow-hidden relative border border-white/10 ${
                                                isFocused ? 'ring-2 ring-white/30' : ''
                                            } ${useLargeCardShadow ? 'shadow-2xl' : ''}`}
                                            style={{
                                                width: coverSize,
                                                height: coverSize,
                                                // 横屏矮窗里方卡也只给一层薄影：容器的底边是硬裁切线，
                                                // shadow-2xl 那种往下一伸六十多的影子照样会被切出一道直线。
                                                ...(useLargeCardShadow ? null : { boxShadow: '0 4px 10px rgba(0,0,0,0.28)' }),
                                            }}
                                        >
                                            {item.coverUrl && loadedIndices.has(index) ? (
                                                <img src={getSizedCoverUrl(item.coverUrl, coverSize)} alt={typeof displayName === 'string' ? displayName : ''} loading="lazy" decoding="async" className="w-full h-full object-cover pointer-events-none select-none" />
                                            ) : (
                                                <div className="w-full h-full bg-zinc-800/20 flex items-center justify-center">
                                                    <Disc size={64} className="opacity-20" />
                                                </div>
                                            )}
                                            <div className="absolute inset-0 bg-gradient-to-tr from-white/10 to-transparent opacity-0 hover:opacity-100 transition-opacity" />
                                        </div>
                                    ) : isVinylCard(item) && (!VINYL_SHELF_ONLY || shelf3d) ? (
                                        // 整张卡就是那张圆唱片：没有方框、没有底板，盘面直接落在页面背景上，
                                        // 圆的边缘带一圈亮边和一层淡影。封面缩进中心圆标，歌单名和副标浮在封面上
                                        // （压在圆标里，不占到盘面上）。这一块**不挂**「卡框」标记：按转场契约，
                                        // 只有真有一块带底色/描边的框才算 frame，唱片是张裸图，挂了转场会按方框飞。
                                        <div
                                            className="relative aspect-square"
                                            style={{ width: coverSize, height: coverSize }}
                                        >
                                            <div
                                                className="pointer-events-none absolute inset-0 rounded-full"
                                                style={{ ...VINYL_DISC_STYLE, boxShadow: useLargeCardShadow ? VINYL_SHADOW_LARGE : VINYL_SHADOW_TIGHT }}
                                            />
                                            {/* 中心圆标：封面裁成圆，压在盘心；名字与副标浮在这块封面上。 */}
                                            <div
                                                className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full"
                                                style={{ width: '46%', height: '46%', boxShadow: '0 0 0 1px rgba(0,0,0,0.55), 0 4px 10px rgba(0,0,0,0.5)' }}
                                            >
                                                {item.coverUrl && loadedIndices.has(index) ? (
                                                    <img
                                                        src={getSizedCoverUrl(item.coverUrl, Math.max(96, Math.round(coverSize * 0.46)))}
                                                        alt={typeof displayName === 'string' ? displayName : ''}
                                                        loading="lazy"
                                                        decoding="async"
                                                        className="absolute inset-0 h-full w-full object-cover pointer-events-none select-none"
                                                    />
                                                ) : (
                                                    <div className="absolute inset-0 flex items-center justify-center bg-zinc-800/60">
                                                        <Disc size={20} className="opacity-40" />
                                                    </div>
                                                )}
                                                <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/72 via-black/32 to-transparent" />
                                                <div className="absolute inset-x-0 bottom-0 flex min-w-0 flex-col items-center gap-[1px] px-[9%] pb-[8%] text-center">
                                                    <h3
                                                        {...{ [CARD_TITLE_ATTR]: '' }}
                                                        className="max-w-full truncate font-bold tracking-tight text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.85)]"
                                                        style={{ fontSize: `${labelTitleSize}px`, lineHeight: 1.2 }}
                                                    >
                                                        {displayName}
                                                    </h3>
                                                    {secondaryText && (
                                                        <p
                                                            className="max-w-full truncate font-medium text-white/80 [text-shadow:0_1px_2px_rgba(0,0,0,0.85)]"
                                                            style={{ fontSize: `${labelSubSize}px`, lineHeight: 1.2 }}
                                                            title={folderPath || undefined}
                                                        >
                                                            {secondaryText}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    ) : (
                                        // 一张就是那一块封面，外面那圈白卡（内边距 + 白底 + 描边）去掉了：
                                        // 名字和副标压在这块封面的左下角，底下一道浅渐变把字托住。
                                        <div
                                            {...{ [MORPH_FRAME_ATTR]: '' }}
                                            className="relative aspect-square overflow-hidden rounded-2xl shadow-lg hover:shadow-2xl"
                                            style={{ width: coverSize, height: coverSize }}
                                        >
                                            {item.coverUrl && loadedIndices.has(index) ? (
                                                <img src={getSizedCoverUrl(item.coverUrl, coverSize)} alt={typeof displayName === 'string' ? displayName : ''} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover pointer-events-none select-none" />
                                            ) : (
                                                <div className="absolute inset-0 flex items-center justify-center bg-zinc-800/20">
                                                    <Disc size={64} className="opacity-20" />
                                                </div>
                                            )}
                                            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex min-w-0 flex-col gap-0.5 bg-gradient-to-t from-black/70 via-black/35 to-transparent px-3 pb-2.5 pt-10">
                                                <h3 {...{ [CARD_TITLE_ATTR]: '' }} className="max-w-full truncate text-sm font-bold tracking-tight text-white">
                                                    {displayName}
                                                </h3>
                                                {secondaryText && (
                                                    <p
                                                        className={`max-w-full text-[11px] font-medium text-white/75 ${folderPath ? 'line-clamp-2 break-words' : 'truncate'}`}
                                                        title={folderPath || undefined}
                                                    >
                                                        {secondaryText}
                                                    </p>
                                                )}
                                                {summaryText && (
                                                    <p className="line-clamp-2 text-[10px] leading-snug text-white/55">
                                                        {summaryText}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                    </div>
                                </div>
                            );
                        })}
                        {trailingSpacerWidth > 0 && (
                            <div aria-hidden="true" className="shrink-0" style={{ width: trailingSpacerWidth }} />
                        )}
                        </>
                    )}
                </div>
            </div>

        </div>
    );
};
