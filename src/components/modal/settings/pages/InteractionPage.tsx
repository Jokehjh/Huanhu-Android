import React from 'react';
import { GlobalShortcutsGroup, GLOBAL_SHORTCUTS_OPTIONS } from './GlobalShortcutsGroup';
import type { SettingsOptionDef } from '../kit';
import { useSettingsPage } from './settingsPageContext';

// src/components/modal/settings/pages/InteractionPage.tsx
// The 快捷操作 page: only the desktop app's system-wide playback shortcuts remain. The command
// palette's pinned commands and custom shortcut, and the grid poster-wall slide behaviour, were
// removed from this build at the product owner's request.

export const OPTIONS: SettingsOptionDef[] = [...GLOBAL_SHORTCUTS_OPTIONS];

const InteractionPage: React.FC = () => {
    const { isElectron } = useSettingsPage();

    return <>{isElectron && <GlobalShortcutsGroup />}</>;
};

export default InteractionPage;
