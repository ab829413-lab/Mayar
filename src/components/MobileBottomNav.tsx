import React from 'react';
import { FolderOpen, Home, ListChecks, User } from 'lucide-react';
import { ActiveTab } from '../types';

interface MobileBottomNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
}

const ITEMS: Array<{
  id: ActiveTab;
  label: string;
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  matches: ActiveTab[];
}> = [
  { id: ActiveTab.HOME, label: 'الرئيسية', Icon: Home, matches: [ActiveTab.HOME] },
  { id: ActiveTab.STANDARDS, label: 'المعايير', Icon: ListChecks, matches: [ActiveTab.STANDARDS] },
  {
    id: ActiveTab.EVIDENCES,
    label: 'شواهدي',
    Icon: FolderOpen,
    matches: [ActiveTab.EVIDENCES, ActiveTab.BANK],
  },
  {
    id: ActiveTab.PROFILE,
    label: 'ملفي',
    Icon: User,
    matches: [ActiveTab.PROFILE, ActiveTab.STATEMENT, ActiveTab.ONEDRIVE],
  },
];

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
}) => {
  return (
    <nav
      aria-label="التنقل السفلي"
      className="no-print pb-safe fixed right-0 bottom-0 left-0 z-40 border-t border-border-hairline bg-surface md:hidden"
    >
      <div className="grid grid-cols-4 items-stretch">
        {ITEMS.map(({ id, label, Icon, matches }) => {
          const isActive = matches.includes(activeTab);
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-[58px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-xs transition-colors cursor-pointer ${
                isActive ? 'font-bold text-accent' : 'font-medium text-ink-secondary hover:text-ink'
              }`}
            >
              {isActive ? (
                <span
                  aria-hidden="true"
                  className="absolute top-0 right-4 left-4 h-0.5 rounded-b bg-accent"
                />
              ) : null}
              <Icon className="h-5 w-5 shrink-0" aria-hidden={true} />
              <span className="truncate whitespace-nowrap leading-tight">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
