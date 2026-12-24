import React from 'react';
import { useRowAria } from './Row';

// src/components/modal/settings/kit/Segmented.tsx
// A choice between two to four short options, all of them in view. The chosen one is raised
// with a surface background. It is as wide as its options need, or, asked to fill, as wide as
// the place it is in (each option an equal share).

type SegmentedProps<T extends string> = {
    /** The chosen value; none is marked when it is not among the options. */
    value: T;
    /** `icon`: a small picture before the option's label. */
    options: ReadonlyArray<{ value: T; label: string; disabled?: boolean; icon?: React.ReactNode }>;
    /** Called for a new choice, not for a click on the one already chosen. */
    onChange: (value: T) => void;
    /** As wide as the place it is in, each option an equal share of it. */
    fill?: boolean;
    /** Leave a small gap between options instead of setting them flush against each other. */
    gap?: boolean;
    /** Keep every option on one line instead of wrapping when the row runs out of width. */
    nowrap?: boolean;
    /** The whole choice is dimmed and out of reach; one option alone has its own `disabled`. */
    disabled?: boolean;
};

export const Segmented = <T extends string>({ value, options, onChange, fill, gap, nowrap, disabled }: SegmentedProps<T>): React.ReactElement => {
    return (
        <div
            role="group"
            {...useRowAria()}
            aria-disabled={disabled || undefined}
            data-st-segmented="true"
            className={`${fill ? 'flex w-full' : nowrap ? 'inline-flex max-w-full flex-nowrap' : 'inline-flex max-w-full flex-wrap'} ${gap ? 'gap-1' : 'gap-0'} min-h-8 rounded-lg bg-[var(--st-fill)] p-0.5${disabled ? ' pointer-events-none opacity-40' : ''}`}
        >
            {options.map(option => {
                const selected = option.value === value;
                return (
                    <button
                        key={option.value}
                        type="button"
                        aria-pressed={selected}
                        disabled={disabled || option.disabled}
                        onClick={() => {
                            if (!selected) onChange(option.value);
                        }}
                        className={`st-t-fast relative h-7 whitespace-nowrap transition-colors disabled:cursor-not-allowed ${fill ? 'min-w-0 flex-1 flex justify-center rounded-full px-1 text-[12px]' : 'shrink-0 rounded-md px-2.5 text-[13px]'}${option.disabled ? ' opacity-40' : ''} ${selected ? 'bg-[var(--st-raise)] font-semibold text-[color:var(--st-t1)] shadow-[0_1px_3px_rgba(0,0,0,0.12)]' : 'text-[color:var(--st-t2)] enabled:hover:text-[color:var(--st-t1)]'}`}
                    >
                        {option.icon
                            ? <span className="relative inline-flex min-w-0 items-center gap-1.5">{option.icon}<span className="truncate">{option.label}</span></span>
                            : <span className="relative block">{option.label}</span>}
                    </button>
                );
            })}
        </div>
    );
};

export default Segmented;
