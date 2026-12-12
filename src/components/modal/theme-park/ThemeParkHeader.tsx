import React from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../settings/kit';

// src/components/modal/theme-park/ThemeParkHeader.tsx
// What Theme Park puts into its window's title bar, beside the back button and the title the
// window shell draws: the session reset and the save action. The edit target switch is gone (the
// AI theme can no longer be edited here), so what is saved is always the custom theme.

type ThemeParkHeaderActionsProps = {
    canSave: boolean;
    onReset: () => void;
    onSave: () => void;
};

/** At the bar's end: reset and save. */
export const ThemeParkHeaderActions: React.FC<ThemeParkHeaderActionsProps> = ({ canSave, onReset, onSave }) => {
    const { t } = useTranslation();

    return (
        <>
            <Button onClick={onReset}>{t('ui.resetToDefaultTheme')}</Button>
            <Button variant="primary" onClick={onSave} disabled={!canSave}>
                {t('options.saveAndApplyCustomTheme')}
            </Button>
        </>
    );
};
