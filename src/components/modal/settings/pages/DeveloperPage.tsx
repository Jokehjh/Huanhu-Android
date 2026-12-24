import React from 'react';
import AdvancedExtras, { ADVANCED_EXTRAS_OPTIONS } from './AdvancedExtras';
import type { SettingsOptionDef } from '../kit';

// src/components/modal/settings/pages/DeveloperPage.tsx
// 高级分类下的附加开关页：安卓外壳（自适应分辨率、屏幕常亮）与舞台 / 透明背景（见 AdvancedExtras）。
// 原先的桌面内存监控调试组已按产品要求整体移除。

export const OPTIONS: SettingsOptionDef[] = ADVANCED_EXTRAS_OPTIONS;

const DeveloperPage: React.FC = () => <AdvancedExtras />;

export default DeveloperPage;
