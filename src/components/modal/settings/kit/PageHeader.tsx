import React from 'react';
import { X } from 'lucide-react';

// src/components/modal/settings/kit/PageHeader.tsx
// The head of a settings screen: the category's name and the close button, and under it, on a page
// of several groups, nothing else — the groups' own small headings carry the structure. (The strip
// of group tabs it used to draw is gone: 屿灵's settings draws no such row, and the merged screens
// would have made it a second navigation beside the side list.) A `summary` still takes the place of
// the second line, e.g. how many options a search found.

type PageHeaderProps = {
    title: string;
    /** Shown under the title, e.g. how many options a search found. */
    summary?: string;
    closeLabel: string;
    onClose: () => void;
    /**
     * 紧凑档的关闭按钮在顶上那条导航栏的右端（搜索框右边），这里就不再画一颗。
     * 默认画，宽屏照旧。
     */
    showClose?: boolean;
};

export const PageHeader: React.FC<PageHeaderProps> = ({ title, summary, closeLabel, onClose, showClose = true }) => (
    <header className="shrink-0">
        <div className="flex items-center justify-between gap-3 pl-4 pr-3 pt-4 md:pl-7 md:pr-4 md:pt-5">
            <h2 className="min-w-0 truncate text-[22px] font-semibold leading-8 tracking-[-0.01em] text-[color:var(--st-t1)]">{title}</h2>
            {showClose && (
                <button
                    type="button"
                    onClick={onClose}
                    aria-label={closeLabel}
                    className="st-t-fast grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[color:var(--st-t2)] transition-colors hover:bg-[var(--st-fill)] hover:text-[color:var(--st-t1)]"
                >
                    <X size={16} />
                </button>
            )}
        </div>
        {summary !== undefined
            ? <div className="truncate px-4 pb-2 pt-0.5 text-[13px] leading-5 text-[color:var(--st-t2)] md:px-7">{summary}</div>
            : <div className="h-2" />}
    </header>
);

export default PageHeader;