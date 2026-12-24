import React, { useId } from 'react';
import { motion } from 'framer-motion';
import { useReducedMotionFor } from '../../../../hooks/useReducedMotionFor';
import { pillChromeClassesFor as gridChromeClassesFor } from '../../../../components/shared/pillChrome';

// src/library/suites/grid/home/GridViewTabs.tsx
// The second level of the home header's view capsule: centred right under it, a smaller capsule
// holding the map of all cards and, where the grid has them, its collection types (folders /
// albums / artists / playlists). Every type stays on screen so the switch reads as a switch: the
// active one shows its label, the rest shrink to their icon. It used to collapse to the active
// type behind a small chevron, styled like the action buttons, and listeners never found the rest.

// 保留网格现有导出名；平台连接入口从共享配色模块读取，不反向 import suite。
export { pillChromeClassesFor as gridChromeClassesFor } from '../../../../components/shared/pillChrome';

export type GridViewTab = {
    id: string;
    label: React.ReactNode;
    /** Without an icon an option keeps its label even when inactive, or it would be blank. */
    icon?: React.ReactNode;
    active?: boolean;
    disabled?: boolean;
    /** Says why an option is disabled; otherwise an icon-only option's title is its label. */
    title?: string;
    onClick: () => void;
};

type GridViewTabsProps = {
    tabs: GridViewTab[];
    isDaylight: boolean;
    /** The map-of-all-cards entry, first in the capsule and set off from the types by a rule. */
    onOpenMap?: () => void;
    mapLabel?: string;
    mapIcon?: React.ReactNode;
    /** Marks the capsule for the Ponder hover lookup. */
    ponderId?: string;
    /** Names the group of options for a screen reader. */
    label?: string;
    /** 胶囊最右边再挂点东西（紧凑档的「新建 / 导入」两颗圆钮）：一条分隔线之后接上，跟页签同一只胶囊。 */
    trailing?: React.ReactNode;
};

const SPRING = { type: 'spring', stiffness: 460, damping: 36, mass: 0.9 } as const;

// 第 32 期「图案切换」(ag-motifs) 原版配色：与圆盘光丝同一套琥珀金（gold 调色板）。
const GOLD = {
    rgb: '255 134 43',
    accent: '#ffa964',
    light: '#ffd5a0',
} as const;

export const GridViewTabs: React.FC<GridViewTabsProps> = ({ tabs, isDaylight, onOpenMap, mapLabel, mapIcon, ponderId, label: groupLabel, trailing }) => {
    // Scoped per instance so two grids never share one sliding highlight.
    const highlightId = useId();
    const calm = useReducedMotionFor('uiMicroMotion');
    const transition = calm ? { duration: 0 } : SPRING;

    // 浅色主题：浅磨砂胶囊 + 淡金发光片；深色主题：深黑底 + 琥珀光晕（照原版 ag-motifs）。
    const skin = isDaylight
        ? {
            pillBackground: `radial-gradient(ellipse 80% 100% at 50% 50%, rgb(${GOLD.rgb} / .16), transparent 72%), rgba(15,10,6,0.06)`,
            pillShadow: '0 1px 2px rgba(60, 30, 10, 0.08)',
            strongText: 'text-black/85',
            softText: 'text-black/55',
            mapText: 'text-black/55 hover:text-black',
            divider: 'bg-black/10',
            glowBackground: `linear-gradient(134deg,#ffffffb8,#ffffff70), radial-gradient(ellipse at 50% 100%, rgb(${GOLD.rgb} / .62), transparent 74%)`,
            glowShadow: 'inset 0 1px 1px #ffffffcc, 0 1px 3px rgba(60, 30, 10, 0.12)',
            flowBackground: `radial-gradient(ellipse 30% 80% at 50% 50%, rgb(255 213 160 / .5), transparent 70%), radial-gradient(ellipse 70% 95% at 50% 50%, rgb(${GOLD.rgb} / .62), transparent 70%)`,
        }
        : {
            pillBackground: `radial-gradient(ellipse 72% 88% at 77% 99%, rgb(${GOLD.rgb} / .76), transparent 77%), radial-gradient(ellipse at 92% 8%, rgb(${GOLD.rgb} / .15), transparent 52%), #09070b`,
            pillShadow: `inset 1px 1px 2px rgb(255 230 245 / .24), inset 0 0 20px #ffffff10, 0 8px 27px -12px rgb(${GOLD.rgb} / .6)`,
            strongText: 'text-white',
            softText: 'text-white/65',
            mapText: 'text-white/65 hover:text-white',
            divider: 'bg-white/15',
            glowBackground: `linear-gradient(134deg,#ffffff1e,#ffffff0b), radial-gradient(ellipse at 50% 100%, rgb(${GOLD.rgb} / .39), transparent 74%)`,
            glowShadow: 'inset 0 1px 1px #ffffff25, inset 0 0 1.5px #fff6, 0 2px 9px #09000833',
            flowBackground: `radial-gradient(ellipse 45% 95% at 50% 50%, rgb(${GOLD.rgb} / .5), transparent 70%)`,
        };

    return (
        <div
            data-folia-grid-tabs="true"
            className="pointer-events-auto relative flex h-7 items-center overflow-hidden rounded-full p-0.5 backdrop-blur-md"
            style={{
                background: skin.pillBackground,
                boxShadow: skin.pillShadow,
            }}
        >
            {!calm && (
                <span
                    aria-hidden="true"
                    className="folia-tabs-gold-flow pointer-events-none absolute inset-0 rounded-full"
                    style={{ background: skin.flowBackground }}
                />
            )}
            {onOpenMap && (
                <button
                    type="button"
                    onClick={(event) => {
                        event.currentTarget.blur();
                        onOpenMap();
                    }}
                    className={`flex h-6 items-center gap-1.5 rounded-full border-0 bg-transparent px-3 text-xs font-medium transition-colors ${skin.mapText}`}
                >
                    {mapIcon}
                    <span className="whitespace-nowrap">{mapLabel}</span>
                </button>
            )}
            {onOpenMap && tabs.length > 0 && <span aria-hidden="true" className={`mx-1 h-3.5 w-px ${skin.divider}`} />}
            {tabs.length > 0 && (
                <div role="tablist" aria-label={groupLabel} data-folia-grid-tab-list="true" data-ponder={ponderId} className="flex items-center">
                    {tabs.map(tab => {
                        const label = typeof tab.label === 'string' ? tab.label : undefined;
                        const showLabel = tab.active || !tab.icon;
                        return (
                            <motion.button
                                key={tab.id}
                                layout
                                transition={transition}
                                type="button"
                                role="tab"
                                aria-selected={Boolean(tab.active)}
                                aria-label={label}
                                // The icon-only options need their name somewhere a pointer can reach.
                                title={tab.title ?? (showLabel ? undefined : label)}
                                data-grid-view-tab={tab.id}
                                disabled={tab.disabled}
                                // 按下去整颗缩一下：切页签是这一排最常点的动作，没有回应就像没点着。
                                whileTap={calm ? undefined : { scale: 0.93 }}
                                onClick={() => {
                                    if (!tab.active) tab.onClick();
                                }}
                                className={`relative flex h-6 items-center gap-1.5 rounded-full border-0 bg-transparent text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
                                    showLabel ? 'px-3' : 'w-7 justify-center'
                                } ${tab.active ? skin.strongText : skin.softText}`}
                            >
                                {tab.active && (
                                    <motion.span
                                        layoutId={highlightId}
                                        transition={transition}
                                        aria-hidden="true"
                                        className="absolute inset-y-[15%] inset-x-[3%] rounded-full"
                                        style={{
                                            background: skin.glowBackground,
                                            boxShadow: skin.glowShadow,
                                        }}
                                    />
                                )}
                                {tab.icon && (
                                    <span
                                        className="relative flex shrink-0 items-center"
                                        style={tab.active ? { filter: `drop-shadow(0 0 6px ${GOLD.accent})` } : undefined}
                                    >
                                        {tab.icon}
                                    </span>
                                )}
                                {showLabel && (
                                    <motion.span
                                        initial={calm || !tab.active ? false : { opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        transition={{ duration: calm ? 0 : 0.18, delay: calm ? 0 : 0.06 }}
                                        className="relative whitespace-nowrap"
                                    >
                                        {tab.label}
                                    </motion.span>
                                )}
                            </motion.button>
                        );
                    })}
                </div>
            )}
            {trailing && <span aria-hidden="true" className={`mx-1 h-3.5 w-px ${skin.divider}`} />}
            {trailing}
        </div>
    );
};

export default GridViewTabs;
