import React from 'react';
import { Plus, Settings2 } from 'lucide-react';
import { ActiveTab } from '../types';

interface TopBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenAddEvidence: () => void;
  onOpenSettings: () => void;
}

const DESKTOP_NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  matches: ActiveTab[];
}> = [
  { id: ActiveTab.HOME, label: 'الرئيسية', matches: [ActiveTab.HOME] },
  { id: ActiveTab.STANDARDS, label: 'المعايير', matches: [ActiveTab.STANDARDS] },
  {
    id: ActiveTab.EVIDENCES,
    label: 'شواهدي',
    matches: [ActiveTab.EVIDENCES, ActiveTab.BANK],
  },
  {
    id: ActiveTab.STATEMENT,
    label: 'البيان الختامي',
    matches: [ActiveTab.STATEMENT],
  },
  {
    id: ActiveTab.PROFILE,
    label: 'ملفي',
    matches: [ActiveTab.PROFILE, ActiveTab.ONEDRIVE],
  },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  onOpenAddEvidence,
  onOpenSettings,
}) => {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-border-hairline bg-surface">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8">
        {/* Zone 1: Single wordmark element */}
        <button
          type="button"
          onClick={() => onSelectTab(ActiveTab.HOME)}
          className="flex min-h-[44px] shrink-0 items-center whitespace-nowrap text-xl font-bold tracking-tight text-accent transition-opacity hover:opacity-80 cursor-pointer"
        >
          معيار
        </button>

        {/* Zone 2: 5 concise single-line text nav links (desktop only) */}
        <nav
          aria-label="التنقل الرئيسي"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
        >
          {DESKTOP_NAV_ITEMS.map((item) => {
            const isActive = item.matches.includes(activeTab);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`shrink-0 whitespace-nowrap border-b-2 py-2 transition-colors cursor-pointer ${
                  isActive
                    ? 'border-accent font-semibold text-accent'
                    : 'border-transparent text-ink-secondary hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Compact action */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="الإعدادات"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-subtle hover:text-ink md:hidden cursor-pointer"
          >
            <Settings2 className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onOpenAddEvidence}
            className="hidden md:inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>أضف شاهداً جديداً</span>
          </button>
        </div>
      </div>
    </header>
  );
};
