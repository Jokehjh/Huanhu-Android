import React from 'react';
import { useTranslation } from 'react-i18next';
import { navGroupOf, type SettingsNavGroup, type SettingsSectionId } from './settingsNavModel';

// src/components/modal/settings/navigation/SettingsTopTabs.tsx
// 设置页顶部的一排横向分类标签：界面 / 播放 / 歌词 / 高级 / 模组 / 关于。
// 每个分组挂一个代表 section（页面由它在 pages/index.tsx 里合并整组内容）；点标签就切到该代表 section。

type SettingsTopTabsProps = {
    groups: SettingsNavGroup[];
    /** 当前在屏幕上的分类（可能是并进去的某个 section id）。 */
    activeId: SettingsSectionId | null;
    onSelectSection: (sectionId: SettingsSectionId) => void;
};

export const SettingsTopTabs: React.FC<SettingsTopTabsProps> = ({
    groups,
    activeId,
    onSelectSection,
}) => {
    const { t } = useTranslation();

    return (
        <nav
            className="flex shrink-0 items-center gap-2 overflow-x-auto px-4 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:px-7"
            aria-label={t('options.settingsWindowName')}
        >
            {groups.map(group => {
                const representative = group.items[0];
                if (!representative) return null;
                const active = group.id === navGroupOf(activeId);
                const Icon = representative.icon;
                // 高级分类按要求不显示前缀图标，只保留文字。
                const showIcon = group.id !== 'advanced';
                return (
                    <button
                        key={group.id}
                        type="button"
                        aria-current={active ? 'page' : undefined}
                        onClick={() => onSelectSection(representative.id)}
                        className="st-top-tab"
                        data-active={active || undefined}
                    >
                        {showIcon && <Icon size={14} />}
                        <span className="truncate">{group.label}</span>
                    </button>
                );
            })}
        </nav>
    );
};

export default SettingsTopTabs;
