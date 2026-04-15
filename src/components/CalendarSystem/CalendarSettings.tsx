import React, { useState, useEffect } from 'react';
import { 
  Settings, 
  Save, 
  Check, 
  X, 
  Truck, 
  Gift, 
  Star, 
  Settings2,
  ChevronDown,
  ChevronUp,
  Palette
} from 'lucide-react';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { CalendarSettings } from './types';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../../lib/utils';

interface CalendarSettingsProps {
  uid: string;
  onSettingsChange?: (settings: CalendarSettings) => void;
}

export const CalendarSettingsPanel: React.FC<CalendarSettingsProps> = ({ uid, onSettingsChange }) => {
  const [settings, setSettings] = useState<CalendarSettings>({
    uid,
    displayFields: {
      shipments: Array(10).fill(true),
      gifts: Array(3).fill(true),
      specialProduct: true,
    },
    groupingRules: {
      groupByShipment: true,
      groupBySpecial: false,
      groupByGift: false,
    },
    colors: {
      shipment: '#3b82f6', // blue-500
      gift: '#10b981', // emerald-500
      special: '#f59e0b', // amber-500
    },
    updatedAt: serverTimestamp() as any,
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const settingsDoc = await getDoc(doc(db, 'calendarSettings', uid));
        if (settingsDoc.exists()) {
          setSettings(settingsDoc.data() as CalendarSettings);
        }
      } catch (error) {
        console.error('Error fetching calendar settings:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchSettings();
  }, [uid]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await setDoc(doc(db, 'calendarSettings', uid), {
        ...settings,
        updatedAt: serverTimestamp(),
      });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
      if (onSettingsChange) onSettingsChange(settings);
    } catch (error) {
      console.error('Error saving calendar settings:', error);
    } finally {
      setIsSaving(false);
    }
  };

  const toggleShipmentField = (index: number) => {
    const newShipments = [...settings.displayFields.shipments];
    newShipments[index] = !newShipments[index];
    setSettings({
      ...settings,
      displayFields: { ...settings.displayFields, shipments: newShipments },
    });
  };

  const toggleGiftField = (index: number) => {
    const newGifts = [...settings.displayFields.gifts];
    newGifts[index] = !newGifts[index];
    setSettings({
      ...settings,
      displayFields: { ...settings.displayFields, gifts: newGifts },
    });
  };

  if (isLoading) return <div className="p-4 text-center">Loading settings...</div>;

  return (
    <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden mb-6">
      <button 
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full px-6 py-4 flex items-center justify-between bg-gray-50/50 hover:bg-gray-50 transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className="p-2 bg-white rounded-lg shadow-inner">
            <Settings2 className="w-5 h-5 text-[#5A5A40]" />
          </div>
          <h3 className="font-bold text-[#5A5A40] tracking-tight">日曆顯示設定 (Calendar Settings)</h3>
        </div>
        {isExpanded ? <ChevronUp className="w-5 h-5 text-gray-400" /> : <ChevronDown className="w-5 h-5 text-gray-400" />}
      </button>

      <AnimatePresence>
        {isExpanded && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="p-6 space-y-8">
              {/* Display Fields Section */}
              <section className="space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-gray-500 uppercase tracking-wider">
                  <Truck className="w-4 h-4" />
                  <span>發貨日期顯示 (Shipment Dates)</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {settings.displayFields.shipments.map((enabled, i) => (
                    <button
                      key={`ship-field-${i}`}
                      onClick={() => toggleShipmentField(i)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                        enabled 
                          ? 'bg-blue-50 border-blue-200 text-blue-600' 
                          : 'bg-gray-50 border-gray-200 text-gray-400'
                      }`}
                    >
                      ShipDate {i + 1}
                    </button>
                  ))}
                </div>
              </section>

              <section className="space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-gray-500 uppercase tracking-wider">
                  <Gift className="w-4 h-4" />
                  <span>贈品狀態顯示 (Gift Status)</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {settings.displayFields.gifts.map((enabled, i) => (
                    <button
                      key={`gift-field-${i}`}
                      onClick={() => toggleGiftField(i)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                        enabled 
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-600' 
                          : 'bg-gray-50 border-gray-200 text-gray-400'
                      }`}
                    >
                      Gift Status {i + 1}
                    </button>
                  ))}
                </div>
              </section>

              <section className="space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-gray-500 uppercase tracking-wider">
                  <Star className="w-4 h-4" />
                  <span>特別款式標記 (Special Product)</span>
                </div>
                <button
                  onClick={() => setSettings({
                    ...settings,
                    displayFields: { ...settings.displayFields, specialProduct: !settings.displayFields.specialProduct }
                  })}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all border ${
                    settings.displayFields.specialProduct 
                      ? 'bg-amber-50 border-amber-200 text-amber-600' 
                      : 'bg-gray-50 border-gray-200 text-gray-400'
                  }`}
                >
                  顯示特別款式 (Show Special Product)
                </button>
              </section>

              {/* Grouping Rules Section */}
              <section className="space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-gray-500 uppercase tracking-wider">
                  <Settings className="w-4 h-4" />
                  <span>分組規則 (Grouping Rules)</span>
                </div>
                <div className="flex flex-wrap gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={settings.groupingRules.groupByShipment}
                      onChange={(e) => setSettings({
                        ...settings,
                        groupingRules: { ...settings.groupingRules, groupByShipment: e.target.checked }
                      })}
                      className="w-4 h-4 rounded border-gray-300 text-[#5A5A40] focus:ring-[#5A5A40]"
                    />
                    <span className="text-sm font-medium text-gray-700">按發貨階段分組</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={settings.groupingRules.groupBySpecial}
                      onChange={(e) => setSettings({
                        ...settings,
                        groupingRules: { ...settings.groupingRules, groupBySpecial: e.target.checked }
                      })}
                      className="w-4 h-4 rounded border-gray-300 text-[#5A5A40] focus:ring-[#5A5A40]"
                    />
                    <span className="text-sm font-medium text-gray-700">按特別款式分組</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={settings.groupingRules.groupByGift}
                      onChange={(e) => setSettings({
                        ...settings,
                        groupingRules: { ...settings.groupingRules, groupByGift: e.target.checked }
                      })}
                      className="w-4 h-4 rounded border-gray-300 text-[#5A5A40] focus:ring-[#5A5A40]"
                    />
                    <span className="text-sm font-medium text-gray-700">按贈品狀態分組</span>
                  </label>
                </div>
              </section>

              {/* Colors Section */}
              <section className="space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-gray-500 uppercase tracking-wider">
                  <Palette className="w-4 h-4" />
                  <span>顏色設定 (Colors)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-gray-400">發貨事件 (Shipment)</label>
                    <input 
                      type="color" 
                      value={settings.colors.shipment}
                      onChange={(e) => setSettings({
                        ...settings,
                        colors: { ...settings.colors, shipment: e.target.value }
                      })}
                      className="w-full h-10 rounded-lg cursor-pointer"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-gray-400">贈品事件 (Gift)</label>
                    <input 
                      type="color" 
                      value={settings.colors.gift}
                      onChange={(e) => setSettings({
                        ...settings,
                        colors: { ...settings.colors, gift: e.target.value }
                      })}
                      className="w-full h-10 rounded-lg cursor-pointer"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-gray-400">特別款式 (Special)</label>
                    <input 
                      type="color" 
                      value={settings.colors.special}
                      onChange={(e) => setSettings({
                        ...settings,
                        colors: { ...settings.colors, special: e.target.value }
                      })}
                      className="w-full h-10 rounded-lg cursor-pointer"
                    />
                  </div>
                </div>
              </section>

              <div className="pt-4 flex justify-end">
                <button
                  onClick={handleSave}
                  disabled={isSaving}
                  className={cn(
                    "flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold transition-all shadow-sm",
                    saveSuccess 
                      ? "bg-emerald-500 text-white" 
                      : "bg-[#5A5A40] text-white hover:bg-[#4A4A30] active:scale-95"
                  )}
                >
                  {isSaving ? (
                    <Settings className="w-4 h-4 animate-spin" />
                  ) : saveSuccess ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  {isSaving ? '儲存中...' : saveSuccess ? '已儲存' : '儲存設定'}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
