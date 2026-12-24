import React from 'react';
import { useTranslation } from 'react-i18next';
import { navGroupOf, type SettingsNavGroup, type SettingsSectionId } from './settingsNavModel';
// src/components/modal/settings/navigation/SettingsSideList.tsx
// 左侧分类栏：每个分组只列一个代表条目（界面 / 播放 / 歌词 / 高级 / 模组 / 关于），
// 点条目切到该代表分类；并入同组的页面在代表分类的内容页里自上而下排开。

type SettingsSideListProps = {
    groups: SettingsNavGroup[];
    /** The category on screen, or null while search results are shown. */
    activeId: SettingsSectionId | null;
    onSelectSection: (sectionId: SettingsSectionId) => void;
    query: string;
    onQueryChange: (query: string) => void;
    /** Enter in the search field. */
    onSubmitQuery: () => void;
    /** 紧凑档的抽屉里不画搜索框：那一个在顶栏上（所以上面三个搜索参数仍要传，只是不被画出）。 */
    showSearch?: boolean;
};

export const SettingsSideList: React.FC<SettingsSideListProps> = ({
    groups,
    activeId,
    onSelectSection,
    showSearch = true,
}) => {
    const { t } = useTranslation();

    return (
        <aside className={`flex h-full min-h-0 w-full shrink-0 flex-col bg-[var(--st-side)] px-2.5 pb-2.5 pt-3.5 ${showSearch ? 'border-r border-[var(--st-line)]' : ''}`}>
            <nav className="mt-2 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overflow-x-hidden">
                {groups.map(group => {
                    const representative = group.items[0];
                    if (!representative) return null;
                    const active = group.id === navGroupOf(activeId);
                    const Icon = representative.icon;
                    return (
                        <button
                            key={group.id}
                            type="button"
                            aria-current={active ? 'page' : undefined}
                            onClick={() => onSelectSection(representative.id)}
                            className="st-nav-item"
                        >
                            <Icon size={16} className="mr-2 shrink-0 text-[color:var(--st-t2)]" />
                            <span className="truncate">{group.label}</span>
                        </button>
                    );
                })}
            </nav>
        </aside>
    );
};

export default SettingsSideList;
