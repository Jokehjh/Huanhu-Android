import { startTransition, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
    areIndexListsEqual,
    pixelToCubeCenter,
    resizeHexGridCoords,
    resolveVisibleHexIndexes,
    toCubeKey,
} from './hexViewport';
import type { HexGridCoord } from './hexViewport';

// Shared React viewport state for Folia's hex-grid card surfaces.
export interface UseFoliaHexViewportOptions {
    itemCount: number;
    spacingX: number;
    spacingY: number;
    renderRadius: number;
    renderRing: number;
    fallbackIndexRef?: RefObject<number>;
    coords?: HexGridCoord[];
}

export const useFoliaHexViewport = ({
    itemCount,
    spacingX,
    spacingY,
    renderRadius,
    renderRing,
    fallbackIndexRef,
    coords: customCoords,
}: UseFoliaHexViewportOptions) => {
    const generatedCoordsRef = useRef<HexGridCoord[]>([]);
    const generatedSpacingRef = useRef({ x: spacingX, y: spacingY });
    const coords = useMemo<HexGridCoord[]>(() => {
        if (customCoords) return customCoords;
        if (generatedSpacingRef.current.x !== spacingX || generatedSpacingRef.current.y !== spacingY) {
            generatedCoordsRef.current = [];
            generatedSpacingRef.current = { x: spacingX, y: spacingY };
        }
        generatedCoordsRef.current = resizeHexGridCoords(
            generatedCoordsRef.current,
            itemCount,
            spacingX,
            spacingY
        );
        return generatedCoordsRef.current;
    }, [customCoords, itemCount, spacingX, spacingY]);

    const coordIndexRef = useRef<{ coords: HexGridCoord[]; map: Map<string, number>; }>({
        coords: [],
        map: new Map(),
    });
    const coordByKey = useMemo(() => {
        const previous = coordIndexRef.current;
        const extendsStablePrefix = coords.length >= previous.coords.length
            && previous.coords.every((coord, index) => toCubeKey(coord.cube) === toCubeKey(coords[index].cube));

        if (extendsStablePrefix) {
            for (let index = previous.coords.length; index < coords.length; index++) {
                previous.map.set(toCubeKey(coords[index].cube), coords[index].index);
            }
            coordIndexRef.current = { coords, map: previous.map };
            return previous.map;
        }

        const map = new Map(coords.map((coord) => [toCubeKey(coord.cube), coord.index]));
        coordIndexRef.current = { coords, map };
        return map;
    }, [coords]);

    const [renderedIndexes, setRenderedIndexes] = useState<number[]>([]);
    const renderedIndexesRef = useRef<number[]>([]);
    const lastVisibleCenterKeyRef = useRef('');
    // The list the cards for that centre were taken from. A list that has changed since (an
    // artist's albums come after the songs) has cards that centre was never asked about.
    const lastVisibleCoordsRef = useRef<HexGridCoord[] | null>(null);

    useEffect(() => {
        renderedIndexesRef.current = renderedIndexes;
    }, [renderedIndexes]);

    const updateRenderedIndexesForViewport = useCallback((dx: number, dy: number, force = false) => {
        if (coords.length === 0) {
            if (renderedIndexesRef.current.length > 0) {
                renderedIndexesRef.current = [];
                setRenderedIndexes([]);
            }
            return;
        }

        const worldX = -dx;
        const worldY = -dy;
        const centerCube = pixelToCubeCenter(worldX, worldY, spacingX, spacingY);
        const centerKey = toCubeKey(centerCube);
        // 一个空的可见列表从来不算「已经算对了」：上一轮可能是在容器还没量出尺寸时算的，
        // 也可能是一次被更近的 transition 顶掉的更新。碰上就重算，别让画面停在空白上。
        const hadNothing = renderedIndexesRef.current.length === 0;
        if (!force && !hadNothing && centerKey === lastVisibleCenterKeyRef.current && coords === lastVisibleCoordsRef.current) return;
        lastVisibleCoordsRef.current = coords;

        const nextIndexes = resolveVisibleHexIndexes(
            centerCube,
            renderRing,
            coordByKey,
            coords,
            worldX,
            worldY,
            renderRadius
        );

        const fallbackIndex = fallbackIndexRef?.current ?? 0;
        if (nextIndexes.length === 0 && fallbackIndex >= 0 && fallbackIndex < coords.length) {
            nextIndexes.push(fallbackIndex);
        }

        if (areIndexListsEqual(renderedIndexesRef.current, nextIndexes)) {
            lastVisibleCenterKeyRef.current = centerKey;
            return;
        }

        lastVisibleCenterKeyRef.current = centerKey;
        renderedIndexesRef.current = nextIndexes;
        if (hadNothing) {
            // 从空白里出来的这一笔要立刻落地：放进 transition 里，一次返回动画就能把它顶掉。
            setRenderedIndexes(nextIndexes);
            return;
        }
        startTransition(() => {
            setRenderedIndexes(nextIndexes);
        });
    }, [coordByKey, coords, fallbackIndexRef, renderRadius, renderRing, spacingX, spacingY]);

    return {
        coords,
        renderedIndexes,
        renderedIndexesRef,
        updateRenderedIndexesForViewport,
    };
};
