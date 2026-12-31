import React, { useEffect, useState } from 'react';
import { CalendarDays, BellRing, FolderOpen } from 'lucide-react';
import { HubData, HubSection } from '../../types/hub';
import { NotesCalendarModule } from './NotesCalendarModule';
import { RemindersModule } from './RemindersModule';
import { DocsVaultModule } from './DocsVaultModule';

export interface HubNavigationRequest {
  section: HubSection;
  reminderId?: string;
  nonce: number;
}

interface PersonalHubTabProps {
  hubData: HubData;
  onUpdateHubData: (updater: (prev: HubData) => HubData) => void;
  navigationRequest?: HubNavigationRequest | null;
  onOpenMonthlyPresetSettings?: () => void;
}

export const PersonalHubTab: React.FC<PersonalHubTabProps> = ({
  hubData,
  onUpdateHubData,
  navigationRequest,
  onOpenMonthlyPresetSettings,
}) => {
  const [section, setSection] = useState<HubSection>(navigationRequest?.section || 'notes');
  const [focusReminder, setFocusReminder] = useState<{ id: string; nonce: number } | null>(
    navigationRequest?.section === 'reminders' && navigationRequest.reminderId
      ? { id: navigationRequest.reminderId, nonce: navigationRequest.nonce }
      : null
  );

  useEffect(() => {
    if (!navigationRequest) return;
    setSection(navigationRequest.section);
    if (navigationRequest.section === 'reminders' && navigationRequest.reminderId) {
      setFocusReminder({ id: navigationRequest.reminderId, nonce: navigationRequest.nonce });
    }
  }, [navigationRequest]);

  const tabs: { id: HubSection; label: string; icon: React.ReactNode }[] = [
    { id: 'notes', label: 'Lịch & Note', icon: <CalendarDays className="w-4 h-4 shrink-0" /> },
    { id: 'reminders', label: 'Nhắc Nhở', icon: <BellRing className="w-4 h-4 shrink-0" /> },
    { id: 'docs', label: 'Tài Liệu', icon: <FolderOpen className="w-4 h-4 shrink-0" /> },
  ];

  return (
    <div className="space-y-3.5 max-w-6xl mx-auto">
      {/* Balanced 3-Section Switcher */}
      <div className="bg-white rounded-xl border border-slate-200 p-1.5 shadow-2xs grid grid-cols-3 gap-1.5">
        {tabs.map((t) => {
          const active = section === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className={`py-2.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-gradient-to-r from-brand-primary to-brand-secondary text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {section === 'notes' && (
        <NotesCalendarModule
          notes={hubData.notes}
          deadlines={hubData.deadlines}
          events={hubData.events}
          pinHash={hubData.pinHash}
          onSetPin={(pin) => onUpdateHubData((prev) => ({ ...prev, pinHash: pin }))}
          onUpdateNotes={(notes) => onUpdateHubData((prev) => ({ ...prev, notes }))}
          onUpdateDeadlines={(deadlines) => onUpdateHubData((prev) => ({ ...prev, deadlines }))}
          onUpdateEvents={(events) => onUpdateHubData((prev) => ({ ...prev, events }))}
        />
      )}

      {section === 'reminders' && (
        <RemindersModule
          reminders={hubData.reminders}
          onUpdateReminders={(reminders) => onUpdateHubData((prev) => ({ ...prev, reminders }))}
          focusReminder={focusReminder}
          onOpenMonthlyPresetSettings={onOpenMonthlyPresetSettings}
        />
      )}

      {section === 'docs' && (
        <DocsVaultModule
          docs={hubData.docs}
          onUpdateDocs={(docs) => onUpdateHubData((prev) => ({ ...prev, docs }))}
        />
      )}
    </div>
  );
};
