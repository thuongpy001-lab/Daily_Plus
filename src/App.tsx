/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Header, ActiveTab } from './components/Header';
import { AllocateTab } from './components/AllocateTab';
import { HistoryTab } from './components/HistoryTab';
import { SettingsTab } from './components/SettingsTab';
import { AppSettings, AllocationRecord } from './types';
import { DEFAULT_SETTINGS, STORAGE_KEYS } from './constants';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('allocate');

  // Load settings from localStorage
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed.houseRent === 'number' && Array.isArray(parsed.funds)) {
          // Merge with default storageLocation if missing, and separate MoMo if both were 'MoMo'
          const mergedFunds = parsed.funds.map((f: any) => {
            const def = DEFAULT_SETTINGS.funds.find((df) => df.id === f.id);
            let storage = f.storageLocation || def?.storageLocation || 'Khác';
            if (f.id === 'parents' && storage === 'MoMo') {
              storage = 'MoMo (Bố mẹ)';
            }
            if (f.id === 'savings' && storage === 'MoMo') {
              storage = 'MoMo (Tích lũy)';
            }
            return {
              ...f,
              isQuickTransferTarget: false,
              storageLocation: storage,
            };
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

  // Load history from localStorage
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

  // Save settings on update
  const handleUpdateSettings = (newSettings: AppSettings) => {
    setSettings(newSettings);
    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(newSettings));
    } catch (e) {
      console.error('Error saving settings to localStorage', e);
    }
  };

  // Add new allocation record
  const handleSaveRecord = (newRecord: AllocationRecord) => {
    setRecords((prev) => {
      // Put newest record on top, prevent duplicate timestamps
      const updated = [newRecord, ...prev.filter((r) => r.id !== newRecord.id)];
      try {
        localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(updated));
      } catch (e) {
        console.error('Error saving history to localStorage', e);
      }
      return updated;
    });
  };

  // Delete single record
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

  // Clear all records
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
        onSelectTab={setActiveTab}
        historyCount={records.length}
      />

      {/* Main Content Area */}
      <main className="flex-1 px-3 sm:px-6 py-5 max-w-6xl w-full mx-auto">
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
                onNavigateToHistory={() => setActiveTab('history')}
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
                onNavigateToAllocate={() => setActiveTab('allocate')}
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
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* High Density Footer */}
      <footer className="border-t border-slate-200 bg-white py-3 text-xs text-slate-500">
        <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-1.5 font-medium text-[11px]">
          <span className="text-slate-600">Hệ Thống Quản Lý & Phân Bổ Tài Chính Cá Nhân</span>
          <span className="text-slate-400 font-mono">Lưu trữ ngoại tuyến an toàn trên LocalStorage</span>
        </div>
      </footer>
    </div>
  );
}
