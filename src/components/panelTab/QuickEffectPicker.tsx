import React from 'react';
import { ChevronRight } from 'lucide-react';
import { PictureGrid, Popover, type PictureState, type PopoverViewportPlacement } from '../modal/settings/kit';

// src/components/panelTab/QuickEffectPicker.tsx
// The picker a row of the player panel opens: the options as pictures, three across and as wide as
// the panel, with a way on to the full settings at the bottom. It is the settings kit's popover
// around the kit's picture grid; the row gives the button it opens from and says when it is open.
// A choice is applied at once and the picker stays open, so several can be tried.

type QuickEffectPickerProps<Value extends string> = {
    /** The button of the row that opens the picker. */
    anchorRef: React.RefObject<HTMLElement | null>;
    open: boolean;
    onClose: () => void;
    value: Value;
    options: ReadonlyArray<{ value: Value; label: string }>;
    /** Draws an option's picture; the same function each time (PictureGrid). */
    picture: (value: Value, state: PictureState) => React.ReactNode;
    onChange: (value: Value) => void;
    /** What the picker chooses. */
    label: string;
    moreLabel: string;
    onOpenMore: () => void;
    /** 视口级悬浮定位（横屏把网格放到播放卡那一列）；不给则锚在触发控件所在面板。 */
    viewport?: PopoverViewportPlacement;
};

/** The way on to the full settings at the bottom of a panel picker; it closes the picker first. */
export const PickerMoreButton: React.FC<{ label: string; onClose: () => void; onOpenMore: () => void }> = ({ label, onClose, onOpenMore }) => (
    <button
        type="button"
        onClick={() => {
            onClose();
            onOpenMore();
        }}
        className="st-t-fast mx-1 mt-0.5 flex h-7 shrink-0 items-center justify-between gap-2 border-t border-[var(--st-line)] px-1 text-[12px] font-medium text-[color:var(--st-t1)] transition-colors hover:text-[color:var(--st-t1)]"
    >
        <span className="whitespace-nowrap">{label}</span>
        <ChevronRight size={14} />
    </button>
);

const QuickEffectPicker = <Value extends string>({
    anchorRef, open, onClose, value, options, picture, onChange, label, moreLabel, onOpenMore, viewport,
}: QuickEffectPickerProps<Value>) => (
    <Popover anchorRef={anchorRef} open={open} onClose={onClose} fill aria-label={label} viewport={viewport} lockY className="flex flex-col rounded-[12px] px-1.5 pb-0.5 pt-1">
        <PictureGrid value={value} options={options} picture={picture} columns={3} direction="horizontal" tileWidth={72} onChange={onChange} label={label} maxHeight={300} />
        <PickerMoreButton label={moreLabel} onClose={onClose} onOpenMore={onOpenMore} />
    </Popover>
);

export default QuickEffectPicker;
