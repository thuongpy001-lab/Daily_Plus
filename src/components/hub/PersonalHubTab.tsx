import React, { useState } from 'react';
import { CalendarDays, Music, BookOpen, FolderOpen } from 'lucide-react';
import { HubData, HubSection } from '../../types/hub';
import { NotesCalendarModule } from './NotesCalendarModule';
import { MusicVaultModule } from './MusicVaultModule';
import { QuizStudyModule } from './QuizStudyModule';
import { DocsVaultModule } from './DocsVaultModule';

interface PersonalHubTabProps {
  hubData: HubData;
  onUpdateHubData: (updater: (prev: HubData) => HubData) => void;
}

export const PersonalHubTab: React.FC<PersonalHubTabProps> = ({
  hubData,
  onUpdateHubData,
}) => {
  const [section, setSection] = useState<HubSection>('notes');

  const tabs: { id: HubSection; label: string; icon: React.ReactNode }[] = [
    { id: 'notes', label: 'Lịch & Note', icon: <CalendarDays className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'music', label: 'Kho Nhạc', icon: <Music className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'quiz', label: 'Ôn Thi', icon: <BookOpen className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'docs', label: 'Tài Liệu', icon: <FolderOpen className="w-3.5 h-3.5 shrink-0" /> },
  ];

  return (
    <div className="space-y-3.5 max-w-6xl mx-auto">
      {/* Compact 4-Section Switcher */}
      <div className="bg-white rounded-xl border border-slate-200 p-1.5 shadow-2xs grid grid-cols-4 gap-1">
        {tabs.map((t) => {
          const active = section === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className={`py-2 px-1.5 rounded-lg text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-gradient-to-r from-[#E85627] to-[#F79A2E] text-white shadow-xs'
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

      {section === 'music' && (
        <MusicVaultModule
          tracks={hubData.tracks}
          onUpdateTracks={(tracks) => onUpdateHubData((prev) => ({ ...prev, tracks }))}
        />
      )}

      {section === 'quiz' && (
        <QuizStudyModule
          decks={hubData.quizzes}
          onUpdateDecks={(quizzes) => onUpdateHubData((prev) => ({ ...prev, quizzes }))}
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
