import React from 'react';
import { useTranslation } from 'react-i18next';
import SettingsSearchField from './SettingsSearchField';
import type { SettingsNavGroup, SettingsSectionId } from './settingsNavModel';
// src/components/modal/settings/navigation/SettingsSideList.tsx
// The settings' side list: a search field, then the categories as one plain column of names — no
// icons, no group names, the one in view on an accent wash (屿灵's settings window is laid out this
// way, and the six categories left after the trimming read fine as a flat list). It lists
// categories only; what a page holds is in that page. The compact window opens this same list from
// its menu button, without the search field - the top bar keeps that one, so the list there starts
// straight at the categories.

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
    query,
    onQueryChange,
    onSubmitQuery,
    showSearch = true,
}) => {
    const { t } = useTranslation();

    const renderItem = (id: SettingsSectionId, label: string) => (
        <button
            key={id}
            type="button"
            aria-current={activeId === id ? 'page' : undefined}
            onClick={() => onSelectSection(id)}
            className="st-nav-item"
        >
            <span className="truncate">{label}</span>
        </button>
    );

    return (
        <aside className={`flex h-full min-h-0 w-full shrink-0 flex-col bg-[var(--st-side)] px-2.5 pb-2.5 pt-3.5 ${showSearch ? 'border-r border-[var(--st-line)]' : ''}`}>
            {showSearch && (
                <SettingsSearchField
                    query={query}
                    onQueryChange={onQueryChange}
                    onSubmitQuery={onSubmitQuery}
                    className="shrink-0"
                />
            )}
            <nav className="mt-2 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overflow-x-hidden">
                {groups.flatMap(group => group.items).map(section => renderItem(section.id, section.label))}
            </nav>
        </aside>
    );
};

export default SettingsSideList;
