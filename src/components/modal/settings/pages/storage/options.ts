import { isLocalLibraryAutoScanSupported } from '../../../../../services/localLibraryAutoScan';
import { option, type SettingsGroupDef } from '../../kit';

// src/components/modal/settings/pages/storage/options.ts
// The folder watch group (drawn on the 通用 page since the 存储与备份 page was removed): its group and
// its one option.

export const WATCH: SettingsGroupDef = { id: 'localLibraryWatch', titleKey: 'options.localLibraryWatch', available: isLocalLibraryAutoScanSupported };

export const O = {
    autoScan: option(WATCH, 'localLibraryAutoScan', 'options.localLibraryAutoScan'),
};
