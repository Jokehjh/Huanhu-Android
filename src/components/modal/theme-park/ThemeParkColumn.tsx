import React from 'react';
import { useSettingsKitTheme } from '../settings/kit';
import { settingsTokens } from '../settings/kit/kitTheme';
import { kitMotionTokens, useKitReducedMotion } from '../settings/kit/motion';
import ThemeParkColorPanel from './ThemeParkColorPanel';
import ThemeParkDetailsPanel from './ThemeParkDetailsPanel';
import type { ThemeParkEditor } from './useThemeParkDraft';

// src/components/modal/theme-park/ThemeParkColumn.tsx
// The editing column of Theme Park: the colours, and under them the theme's name and description
// (the two fields the save needs). One column and no tabs: the panes the tabs used to switch to
// are gone, so there is nothing to switch between. It fills the place it is put in and carries its
// own padding. It is a root of the settings kit (the kit's variables and the class st-window), so
// the kit's parts work in it and a layer one of them opens is drawn inside it.

type ThemeParkColumnProps = {
    /** The editing session: the drafts and everything that writes to them. */
    editor: ThemeParkEditor;
    recommendedColors: ReadonlyArray<string>;
};

const ThemeParkColumn: React.FC<ThemeParkColumnProps> = ({ editor, recommendedColors }) => {
    const { isDaylight, theme } = useSettingsKitTheme();
    const reduced = useKitReducedMotion();
    const { draft, updateModeField } = editor;

    return (
        <div
            className="st-window relative flex h-full min-h-0 flex-col text-[color:var(--st-t1)]"
            style={{ ...settingsTokens(isDaylight, theme), ...kitMotionTokens(reduced) }}
        >
            <div className="st-scroll min-h-0 flex-1 overflow-y-scroll pb-10 pl-6 pr-3 pt-5">
                <ThemeParkColorPanel editor={editor} recommendedColors={recommendedColors} />
                <ThemeParkDetailsPanel
                    draft={draft}
                    onFieldChange={(fieldMode, patch) => updateModeField(patch, fieldMode)}
                />
            </div>
        </div>
    );
};

export default ThemeParkColumn;
