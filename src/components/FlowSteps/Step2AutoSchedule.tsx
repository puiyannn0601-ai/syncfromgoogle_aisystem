import React from 'react';
import { Calendar, Plus, Download, Edit3, Check, X, Settings, Zap, Loader2, AlertCircle } from 'lucide-react';
import { cn } from '../../lib/utils';
import { getFirstShipmentDate } from '../../utils/shipmentDate';

interface Step2AutoScheduleProps {
  records: any[];
  deliveryQuotaRules: Record<string, number>;
  autoScheduleFirstDate: string;
  setAutoScheduleFirstDate: (date: string) => void;
  handleAutoSchedule: () => void;
  isAutoScheduling: boolean;
  setShowQuotaManager: (val: boolean) => void;
  setConfirmAction: (val: any) => void;
  handleCreateNewOrder: () => void;
  exportToExcel: (data: any[], fileName: string) => void;
}

export const Step2AutoSchedule: React.FC<Step2AutoScheduleProps> = ({
  records,
  deliveryQuotaRules,
  autoScheduleFirstDate,
  setAutoScheduleFirstDate,
  handleAutoSchedule,
  isAutoScheduling,
  setShowQuotaManager,
  setConfirmAction,
  handleCreateNewOrder,
  exportToExcel
}) => {
  const getQuotaForDate = (dateStr: string) => {
    if (!dateStr) return 40;
    const date = new Date(dateStr);
    const dayOfWeek = date.getDay();
    const dayMap: Record<number, string> = {
      0: 'sunday', 1: 'monday', 2: 'tuesday', 3: 'wednesday', 4: 'thursday', 5: 'friday', 6: 'saturday'
    };
    const dayName = dayMap[dayOfWeek];
    if (deliveryQuotaRules[dayName] !== undefined) return deliveryQuotaRules[dayName];
    
    // Fallback defaults
    if (dayName === 'sunday') return 0;
    if (dayName === 'saturday') return 30;
    return 40;
  };

  const currentQuota = getQuotaForDate(autoScheduleFirstDate);

  return (
    <div className="p-8 space-y-8">
      <div id="step-3-logistics" className="bg-white rounded-[32px] p-8 shadow-sm border border-[#E5E5E0]">
        <div className="space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center">
                <Calendar className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-[0.2em] text-blue-600 opacity-50 mb-1">Logistics</span>
                <h2 className="text-xl font-serif">Step 2: Auto Schedule Logistics</h2>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button 
                onClick={handleCreateNewOrder}
                className="flex items-center gap-2 px-4 py-2 bg-[#5A5A40] text-white rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-[#4A4A30] transition-all shadow-lg shadow-[#5A5A40]/20"
              >
                <Plus className="w-3 h-3" />
                Add New Order
              </button>
              <button 
                onClick={() => exportToExcel(records, `Logistics_Export_${new Date().getTime()}`)}
                className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-600/20"
              >
                <Download className="w-3 h-3" />
                Download Results
              </button>
              <button 
                onClick={() => setShowQuotaManager(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-600 rounded-lg text-[10px] font-bold uppercase tracking-widest hover:bg-blue-100 transition-colors"
              >
                <Settings className="w-3 h-3" />
                Manage Daily Quotas
              </button>
            </div>
          </div>

          <div className="bg-[#F5F5F0]/50 rounded-2xl p-6 border border-[#E5E5E0]">
            <div className="flex flex-col space-y-4 mb-6">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-60">📅 每日配送配額規則 (與監控中心同步)</p>
                <button 
                  onClick={() => setShowQuotaManager(true)}
                  className="text-[10px] font-bold text-blue-600 hover:underline uppercase tracking-widest"
                >
                  編輯規則
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map(day => (
                  <div key={day} className="px-3 py-1.5 bg-white border border-[#E5E5E0] rounded-lg shadow-sm">
                    <span className="text-[10px] font-bold uppercase text-[#5A5A40] opacity-40 mr-2">
                      {day.substring(0, 3)}
                    </span>
                    <span className={cn(
                      "text-xs font-bold",
                      (deliveryQuotaRules[day] ?? (day === 'sunday' ? 0 : (day === 'saturday' ? 30 : 40))) === 0 ? "text-red-500" : "text-[#1A1A1A]"
                    )}>
                      {deliveryQuotaRules[day] ?? (day === 'sunday' ? 0 : (day === 'saturday' ? 30 : 40))}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-6 items-end">
              <div className="flex-1 min-w-[280px] space-y-2">
                <div className="flex items-center justify-between px-1">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-60">First Delivery Date</p>
                  {autoScheduleFirstDate && (
                    <p className={cn(
                      "text-[10px] font-bold uppercase tracking-widest",
                      (currentQuota - records.filter(r => {
                        const firstDate = getFirstShipmentDate(r);
                        if (firstDate === autoScheduleFirstDate) return true;
                        // Also check other stages
                        for (let i = 2; i <= 10; i++) {
                          const d = r[`shipDate${i}`] || r[`shipdate${i}`] || r[`ShipDate${i}`];
                          if (d === autoScheduleFirstDate) return true;
                        }
                        return false;
                      }).length) <= 5 ? "text-red-500" : "text-blue-600"
                    )}>
                      Quota Left: {currentQuota - records.filter(r => {
                        const firstDate = getFirstShipmentDate(r);
                        if (firstDate === autoScheduleFirstDate) return true;
                        for (let i = 2; i <= 10; i++) {
                          const d = r[`shipDate${i}`] || r[`shipdate${i}`] || r[`ShipDate${i}`];
                          if (d === autoScheduleFirstDate) return true;
                        }
                        return false;
                      }).length}/{currentQuota}
                    </p>
                  )}
                </div>
                <div className="relative">
                  <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5A5A40] opacity-40" />
                  <input 
                    type="date"
                    value={autoScheduleFirstDate}
                    onChange={(e) => setAutoScheduleFirstDate(e.target.value)}
                    className="w-full bg-white border border-[#E5E5E0] rounded-xl pl-12 pr-4 py-3 text-sm focus:ring-2 focus:ring-[#5A5A40]/20 transition-all"
                  />
                </div>
              </div>
              
              <button 
                onClick={() => {
                  if (!autoScheduleFirstDate) {
                    alert('Please select a first delivery date.');
                    return;
                  }
                  setConfirmAction({
                    title: "Auto Schedule",
                    message: `Are you sure you want to auto-schedule these orders starting from ${autoScheduleFirstDate}?`,
                    onConfirm: () => {
                      handleAutoSchedule();
                      setConfirmAction(null);
                    }
                  });
                }}
                disabled={isAutoScheduling}
                className={cn(
                  "flex-1 md:flex-none px-10 py-3.5 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-600/20 flex items-center justify-center gap-2",
                  isAutoScheduling && "opacity-50 cursor-not-allowed"
                )}
              >
                {isAutoScheduling ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Scheduling...
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4" />
                    Auto Schedule
                  </>
                )}
              </button>
            </div>
            
            <div className="mt-4 flex items-start gap-2 text-[10px] text-[#5A5A40] opacity-60 italic">
              <AlertCircle className="w-3 h-3 mt-0.5 flex-shrink-0" />
              <p>This will filter SF & Store pickup orders and schedule them according to the daily quota rules starting from the selected date. Quota is shared across all ship dates.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
