import React from 'react';
import JellySwitchCanvas from './JellySwitchCanvas';

// src/components/modal/settings/kit/Toggle.tsx
// The on/off switch of a settings row. Named by the row it sits in, or by `labelledBy`.
// 当前接第 26 期 02 果冻弹跳开关（见 JellySwitchCanvas.tsx）；液态玻璃版保留在 GlassSwitchCanvas.tsx 备用。
// 每一行的开关都走这里，所以只改这一处，全应用一起换。

type ToggleProps = {
    checked: boolean;
    onChange: (checked: boolean) => void;
    disabled?: boolean;
    /** The id of what names it, where it sits outside a settings row. */
    labelledBy?: string;
};

export const Toggle: React.FC<ToggleProps> = ({ checked, onChange, disabled, labelledBy }) => (
    <JellySwitchCanvas checked={checked} onChange={onChange} disabled={disabled} labelledBy={labelledBy} />
);

export default Toggle;
