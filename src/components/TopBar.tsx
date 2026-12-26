import React from 'react';
import { Plus } from 'lucide-react';
import { ActiveTab } from '../types';

interface TopBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenAddEvidence: () => void;
}

const NAV_ITEMS: Array<{ id: ActiveTab; label: string }> = [
  { id: ActiveTab.STANDARDS, label: 'خريطة المعايير' },
  { id: ActiveTab.BANK, label: 'بنك الأدلة' },
  { id: ActiveTab.STATEMENT, label: 'البيان الختامي' },
  { id: ActiveTab.ONEDRIVE, label: 'منظم الملفات' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  onOpenAddEvidence,
}) => {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-border-hairline bg-surface/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:gap-8">
        {/* Zone 1: Single wordmark element */}
        <button
          type="button"
          onClick={() => onSelectTab(ActiveTab.STANDARDS)}
          className="shrink-0 whitespace-nowrap text-xl font-bold tracking-tight text-accent transition-opacity hover:opacity-80 cursor-pointer"
        >
          معيار
        </button>

        {/* Zone 2: 4 concise single-line text nav links (desktop) */}
        <nav
          aria-label="التنقل الرئيسي"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`shrink-0 whitespace-nowrap border-b-2 py-1.5 transition-colors cursor-pointer ${
                  isActive
                    ? 'border-accent text-accent font-semibold'
                    : 'border-transparent text-ink-secondary hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onOpenAddEvidence}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>إضافة دليل</span>
          </button>
        </div>
      </div>

      {/* Compact mobile nav bar */}
      <nav
        aria-label="التنقل على الهاتف"
        className="flex md:hidden items-center justify-between border-t border-border-hairline px-2 py-1 overflow-x-auto"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`shrink-0 whitespace-nowrap rounded-md px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'bg-accent-soft text-accent font-semibold'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
