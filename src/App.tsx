/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Header, ActiveTab } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { AllocateTab } from './components/AllocateTab';
import { HistoryTab } from './components/HistoryTab';
import { SettingsTab } from './components/SettingsTab';
import { PersonalHubTab } from './components/hub/PersonalHubTab';
import { AppSettings, AllocationRecord } from './types';
import { HubData } from './types/hub';
import { DEFAULT_SETTINGS, STORAGE_KEYS } from './constants';
import { loadHubData, saveHubData } from './utils/hubStorage';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('allocate');

  const handleSelectTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined' && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Load Finance settings from localStorage
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed.houseRent === 'number' && Array.isArray(parsed.funds)) {
          const hasIncidentals = parsed.funds.some((f: any) => f.id === 'incidentals');
          const mergedFunds: any[] = [];
          parsed.funds.forEach((f: any) => {
            const def = DEFAULT_SETTINGS.funds.find((df) => df.id === f.id);
            let storage = f.storageLocation || def?.storageLocation || 'Khác';
            if (f.id === 'parents' && storage === 'MoMo') {
              storage = 'MoMo (Bố mẹ)';
            }
            if (f.id === 'savings' && storage === 'MoMo') {
              storage = 'MoMo (Tích lũy)';
            }

            if (!hasIncidentals && f.id === 'entertainment') {
              const pct = Number(f.percentage) || 0;
              const firstHalf = Math.ceil(pct / 2);
              const secondHalf = pct - firstHalf;
              const incDef = DEFAULT_SETTINGS.funds.find((df) => df.id === 'incidentals')!;
              mergedFunds.push({
                ...f,
                name: f.name === 'Vui chơi / phát sinh' ? 'Vui chơi' : f.name,
                description: def?.description || f.description,
                percentage: firstHalf,
                isQuickTransferTarget: false,
                storageLocation: storage,
              });
              mergedFunds.push({
                ...incDef,
                percentage: secondHalf,
                storageLocation: storage,
                isQuickTransferTarget: false,
              });
            } else {
              mergedFunds.push({
                ...f,
                isQuickTransferTarget: false,
                storageLocation: storage,
              });
            }
          });
          return {
            ...parsed,
            houseRentStorage: parsed.houseRentStorage || DEFAULT_SETTINGS.houseRentStorage || 'SHB',
            funds: mergedFunds,
          };
        }
      }
    } catch {
      // Fallback
    }
    return DEFAULT_SETTINGS;
  });

  // Load Finance history from localStorage
  const [records, setRecords] = useState<AllocationRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.HISTORY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch {
      // Fallback
    }
    return [];
  });

  // Load Kho Cá Nhân data
  const [hubData, setHubData] = useState<HubData>(() => loadHubData());

  const updateHubData = (updater: (prev: HubData) => HubData) => {
    setHubData((prev) => {
      const next = updater(prev);
      saveHubData(next);
      return next;
    });
  };

  const handleUpdateSettings = (newSettings: AppSettings) => {
    setSettings(newSettings);
    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(newSettings));
    } catch (e) {
      console.error('Error saving settings to localStorage', e);
    }
  };

  const handleSaveRecord = (newRecord: AllocationRecord) => {
    setRecords((prev) => {
      const updated = [newRecord, ...prev.filter((r) => r.id !== newRecord.id)];
      try {
        localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(updated));
      } catch (e) {
        console.error('Error saving history to localStorage', e);
      }
      return updated;
    });
  };

  const handleDeleteRecord = (id: string) => {
    setRecords((prev) => {
      const updated = prev.filter((r) => r.id !== id);
      try {
        localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(updated));
      } catch (e) {
        console.error('Error deleting record from localStorage', e);
      }
      return updated;
    });
  };

  const handleClearAllRecords = () => {
    setRecords([]);
    try {
      localStorage.removeItem(STORAGE_KEYS.HISTORY);
    } catch (e) {
      console.error('Error clearing history in localStorage', e);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-slate-800 flex flex-col antialiased">
      {/* Top Navigation Header */}
      <Header
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        brand={hubData.brand}
      />

      {/* Main Content Area with bottom clearance for floating iPhone flybutton dock */}
      <main className="flex-1 px-3 sm:px-6 pt-3.5 sm:py-5 pb-24 max-w-6xl w-full mx-auto">
        <AnimatePresence mode="wait">
          {activeTab === 'allocate' && (
            <motion.div
              key="allocate"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
            >
              <AllocateTab
                settings={settings}
                onUpdateSettings={handleUpdateSettings}
                onSaveRecord={handleSaveRecord}
                onNavigateToHistory={() => handleSelectTab('history')}
              />
            </motion.div>
          )}

          {activeTab === 'history' && (
            <motion.div
              key="history"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
            >
              <HistoryTab
                records={records}
                onDeleteRecord={handleDeleteRecord}
                onClearAll={handleClearAllRecords}
                onNavigateToAllocate={() => handleSelectTab('allocate')}
              />
            </motion.div>
          )}

          {activeTab === 'hub' && (
            <motion.div
              key="hub"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
            >
              <PersonalHubTab
                hubData={hubData}
                onUpdateHubData={updateHubData}
              />
            </motion.div>
          )}

          {activeTab === 'settings' && (
            <motion.div
              key="settings"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
            >
              <SettingsTab
                settings={settings}
                onSaveSettings={handleUpdateSettings}
                hubData={hubData}
                onUpdateHubData={updateHubData}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* iPhone-style Floating Flybutton Dock */}
      <BottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        historyCount={records.length}
      />
    </div>
  );
}
