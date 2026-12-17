/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Header, ActiveTab } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { AllocateTab } from './components/AllocateTab';
import { HistoryTab } from './components/HistoryTab';
import { BudgetTab } from './components/BudgetTab';
import { SettingsTab } from './components/SettingsTab';
import { PersonalHubTab } from './components/hub/PersonalHubTab';
import { AppSettings, AllocationRecord } from './types';
import { HubData } from './types/hub';
import { DEFAULT_SETTINGS, STORAGE_KEYS } from './constants';
import { loadHubData, saveHubData } from './utils/hubStorage';
import {
  REPEAT_LABELS,
  advanceRemindAt,
  formatReminderDisplay,
  getScheduledTimestamp,
  getTriggerTimestamp,
  sendLockScreenNotification,
} from './utils/reminders';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('allocate');
  const [isHistoryExpandedView, setIsHistoryExpandedView] = useState(false);

  const handleSelectTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    setIsHistoryExpandedView(false);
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

  const remindersRef = useRef(hubData.reminders);
  remindersRef.current = hubData.reminders;

  // Global reminder scheduler: fires lock-screen notification near target time & advances repeats
  useEffect(() => {
    const checkReminders = () => {
      const now = Date.now();
      const current = remindersRef.current;
      if (!current || current.length === 0) return;

      let changed = false;
      const updated = current.map((rem) => {
        if (rem.deletedAt || !rem.enabled) return rem;

        let nextItem = rem;
        const triggerAt = getTriggerTimestamp(rem.remindAt, rem.leadMinutes);
        const scheduledAt = getScheduledTimestamp(rem.remindAt);

        // Push lock-screen notification when within trigger window [triggerAt, scheduledAt + 15m]
        if (
          !isNaN(triggerAt) &&
          !isNaN(scheduledAt) &&
          now >= triggerAt &&
          now <= scheduledAt + 15 * 60_000 &&
          rem.lastNotifiedFor !== rem.remindAt
        ) {
          const title =
            rem.leadMinutes > 0
              ? `⏰ Sắp đến giờ (${rem.leadMinutes}p nữa): ${rem.title}`
              : `⏰ Nhắc nhở: ${rem.title}`;
          const repeatSuffix = rem.repeat !== 'none' ? ` · ${REPEAT_LABELS[rem.repeat]}` : '';
          const noteSuffix = rem.note ? ` — ${rem.note}` : '';
          const body = `${formatReminderDisplay(rem.remindAt)}${repeatSuffix}${noteSuffix}`;

          void sendLockScreenNotification(title, body, `rem_${rem.id}_${rem.remindAt}`);
          nextItem = { ...nextItem, lastNotifiedFor: rem.remindAt };
          changed = true;
        }

        // Advance repeating reminder once scheduled time has passed
        if (nextItem.repeat !== 'none' && !isNaN(scheduledAt) && now > scheduledAt) {
          let candidate = nextItem.remindAt;
          let guard = 0;
          while (getScheduledTimestamp(candidate) <= now && guard < 120) {
            candidate = advanceRemindAt(candidate, nextItem.repeat);
            guard += 1;
          }
          if (candidate !== nextItem.remindAt) {
            nextItem = { ...nextItem, remindAt: candidate, lastNotifiedFor: undefined };
            changed = true;
          }
        }

        return nextItem;
      });

      if (changed) {
        updateHubData((prev) => ({ ...prev, reminders: updated }));
      }
    };

    checkReminders();

    // Exact timeout for nearest upcoming reminder within 24h
    const now = Date.now();
    let nearestDelay = Infinity;
    for (const rem of hubData.reminders) {
      if (rem.deletedAt || !rem.enabled) continue;
      const t = getTriggerTimestamp(rem.remindAt, rem.leadMinutes);
      if (!isNaN(t) && t > now && t - now < nearestDelay) {
        nearestDelay = t - now;
      }
    }

    const exactTimer =
      nearestDelay < 24 * 60 * 60_000
        ? window.setTimeout(checkReminders, nearestDelay + 250)
        : null;
    const intervalId = window.setInterval(checkReminders, 15_000);
    const onWake = () => {
      if (document.visibilityState === 'visible') {
        checkReminders();
      }
    };

    window.addEventListener('focus', checkReminders);
    document.addEventListener('visibilitychange', onWake);

    return () => {
      if (exactTimer !== null) window.clearTimeout(exactTimer);
      window.clearInterval(intervalId);
      window.removeEventListener('focus', checkReminders);
      document.removeEventListener('visibilitychange', onWake);
    };
  }, [hubData.reminders]);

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
          {activeTab === 'allocate' && !isHistoryExpandedView && (
            <motion.div
              key="allocate"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
              className="space-y-5"
            >
              <AllocateTab
                settings={settings}
                onUpdateSettings={handleUpdateSettings}
                onSaveRecord={handleSaveRecord}
                onNavigateToHistory={() =>
                  document
                    .getElementById('allocation-history')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
              />

              <div id="allocation-history" className="scroll-mt-16">
                <HistoryTab
                  mode="preview"
                  records={records}
                  onDeleteRecord={handleDeleteRecord}
                  onClearAll={handleClearAllRecords}
                  onOpenAll={() => {
                    setIsHistoryExpandedView(true);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  onNavigateToAllocate={() => {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                    document.getElementById('income-input')?.focus();
                  }}
                />
              </div>
            </motion.div>
          )}

          {activeTab === 'allocate' && isHistoryExpandedView && (
            <motion.div
              key="allocate-history-full"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 12 }}
              transition={{ duration: 0.16 }}
            >
              <HistoryTab
                mode="full"
                records={records}
                onDeleteRecord={handleDeleteRecord}
                onClearAll={handleClearAllRecords}
                onBack={() => {
                  setIsHistoryExpandedView(false);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onNavigateToAllocate={() => {
                  setIsHistoryExpandedView(false);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            </motion.div>
          )}

          {activeTab === 'budget' && (
            <motion.div
              key="budget"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
            >
              <BudgetTab />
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
      />
    </div>
  );
}
