/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Header, ActiveTab } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { AllocateTab } from './components/AllocateTab';
import { HistoryTab } from './components/HistoryTab';
import { SettingsTab } from './components/SettingsTab';
import { PersonalHubTab } from './components/hub/PersonalHubTab';
import { QuickDropModal } from './components/hub/QuickDropModal';
import { NotificationModal } from './components/hub/NotificationModal';
import { AppSettings, AllocationRecord } from './types';
import { HubData, AppNotification } from './types/hub';
import { DEFAULT_SETTINGS, STORAGE_KEYS } from './constants';
import { loadHubData, saveHubData, playIphoneTing } from './utils/hubStorage';
import { toIsoDate, getHolidaysForDate, getDayDiffFromToday } from './utils/lunarHolidays';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('allocate');
  const [showQuickDrop, setShowQuickDrop] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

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

  // Daily reminder check for today's & tomorrow's holidays, events, and deadlines
  useEffect(() => {
    const todayIso = toIsoDate(new Date());
    const dailyKey = `notif_checked_${todayIso}`;
    if (localStorage.getItem(dailyKey)) return;

    const newNotifs: AppNotification[] = [];
    const todayHolidays = getHolidaysForDate(todayIso);
    if (todayHolidays.length > 0) {
      newNotifs.push({
        id: `hol_${todayIso}`,
        title: `📌 Hôm nay: ${todayHolidays.map((h) => `${h.icon} ${h.name}`).join(', ')}`,
        createdAt: new Date().toISOString(),
        read: false,
      });
    }

    hubData.deadlines
      .filter((d) => !d.deletedAt && !d.completed)
      .forEach((dl) => {
        const diff = getDayDiffFromToday(dl.dueDate.slice(0, 10));
        if (diff === 0 || diff === 1) {
          newNotifs.push({
            id: `dl_${dl.id}_${todayIso}`,
            title: diff === 0 ? `⏰ Hạn hôm nay: ${dl.title}` : `🔔 Ngày mai tới hạn: ${dl.title}`,
            body: dl.subject ? `Môn: ${dl.subject}` : undefined,
            createdAt: new Date().toISOString(),
            read: false,
          });
        }
      });

    hubData.events
      .filter((ev) => !ev.deletedAt)
      .forEach((ev) => {
        const diff = getDayDiffFromToday(ev.date, ev.repeatYearly);
        if (diff === 0 || diff === 1) {
          newNotifs.push({
            id: `ev_${ev.id}_${todayIso}`,
            title:
              diff === 0
                ? `🎉 Sự kiện hôm nay: ${ev.icon || ''} ${ev.title}`
                : `🔔 Sự kiện ngày mai: ${ev.icon || ''} ${ev.title}`,
            createdAt: new Date().toISOString(),
            read: false,
          });
        }
      });

    localStorage.setItem(dailyKey, '1');
    if (newNotifs.length > 0) {
      updateHubData((prev) => ({
        ...prev,
        notifications: [...newNotifs, ...prev.notifications].slice(0, 30),
      }));
      if (hubData.soundEnabled) {
        playIphoneTing();
      }
    }
  }, []);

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

  const handleImportFullBackup = (payload: {
    settings?: AppSettings;
    records?: AllocationRecord[];
    hubData?: HubData;
  }) => {
    if (payload.settings) {
      handleUpdateSettings(payload.settings);
    }
    if (Array.isArray(payload.records)) {
      setRecords(payload.records);
      localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(payload.records));
    }
    if (payload.hubData) {
      updateHubData(() => payload.hubData!);
    }
  };

  const unreadNotifCount = hubData.notifications.filter((n) => !n.read).length;

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-slate-800 flex flex-col antialiased">
      {/* Top Navigation Header */}
      <Header
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        brand={hubData.brand}
        unreadNotifCount={unreadNotifCount}
        quickDropCount={hubData.quickDrops.length}
        onOpenQuickDrop={() => setShowQuickDrop(true)}
        onOpenNotifications={() => setShowNotifications(true)}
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
                records={records}
                hubData={hubData}
                onUpdateHubData={updateHubData}
                onImportFullBackup={handleImportFullBackup}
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

      {/* QuickDrop Modal */}
      {showQuickDrop && (
        <QuickDropModal
          items={hubData.quickDrops}
          onUpdateItems={(quickDrops) =>
            updateHubData((prev) => ({ ...prev, quickDrops }))
          }
          onClose={() => setShowQuickDrop(false)}
        />
      )}

      {/* Notification Inbox Modal */}
      {showNotifications && (
        <NotificationModal
          notifications={hubData.notifications}
          soundEnabled={hubData.soundEnabled}
          onToggleSound={() =>
            updateHubData((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
          }
          onMarkAllRead={() =>
            updateHubData((prev) => ({
              ...prev,
              notifications: prev.notifications.map((n) => ({ ...n, read: true })),
            }))
          }
          onDeleteOne={(id) =>
            updateHubData((prev) => ({
              ...prev,
              notifications: prev.notifications.filter((n) => n.id !== id),
            }))
          }
          onClearAll={() =>
            updateHubData((prev) => ({ ...prev, notifications: [] }))
          }
          onClose={() => setShowNotifications(false)}
        />
      )}
    </div>
  );
}
