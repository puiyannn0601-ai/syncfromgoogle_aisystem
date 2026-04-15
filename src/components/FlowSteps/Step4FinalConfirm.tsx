import React from 'react';
import { CheckCircle2, AlertCircle, Loader2, Database, ArrowRight, Zap, List, Eye, BarChart3 } from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';
import { Monitor } from '../Monitor/Monitor';

interface Step4FinalConfirmProps {
  records: any[];
  user: any;
  profileMapping: any;
  onFinalConfirm: () => void;
  isSyncing: boolean;
}

export const Step4FinalConfirm: React.FC<Step4FinalConfirmProps> = ({
  records,
  user,
  profileMapping,
  onFinalConfirm,
  isSyncing
}) => {
  return (
    <div className="p-8 space-y-8">
      <div className="bg-white rounded-[32px] p-8 shadow-sm border border-[#E5E5E0]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-8">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            </div>
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-600 opacity-50 mb-1">Final Review</span>
              <h2 className="text-xl font-serif">Step 4: Monitor & Final Confirm</h2>
            </div>
          </div>

          <button 
            onClick={onFinalConfirm}
            disabled={isSyncing}
            className={cn(
              "flex items-center gap-2 px-8 py-4 bg-[#5A5A40] text-white rounded-2xl text-sm font-bold uppercase tracking-widest hover:bg-[#4A4A30] transition-all shadow-xl shadow-[#5A5A40]/30",
              isSyncing && "opacity-50 cursor-not-allowed"
            )}
          >
            {isSyncing ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
            Final Confirm & Complete Flow
          </button>
        </div>

        <div className="bg-[#F5F5F0]/50 rounded-2xl p-6 border border-[#E5E5E0] mb-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white p-4 rounded-xl border border-black/5 shadow-sm">
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-60 mb-1">Total Orders</p>
              <p className="text-2xl font-serif font-bold text-[#1A1A1A]">{records.length}</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-black/5 shadow-sm">
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-60 mb-1">Anomalies Detected</p>
              <p className="text-2xl font-serif font-bold text-amber-600">
                {records.filter(r => r.isDuplicate || !r.phone || !r.address || !r.name || !r.orderid).length}
              </p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-black/5 shadow-sm">
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-60 mb-1">Ready for Confirm</p>
              <p className="text-2xl font-serif font-bold text-emerald-600">
                {records.filter(r => !r.isDuplicate && r.phone && r.address && r.name && r.orderid).length}
              </p>
            </div>
          </div>
        </div>

        <div className="border-t border-[#E5E5E0] pt-8">
          <h3 className="text-sm font-bold uppercase tracking-widest text-[#5A5A40] mb-6 flex items-center gap-2">
            <BarChart3 className="w-4 h-4" />
            Detailed Monitor View
          </h3>
          <div className="bg-[#F5F5F0] rounded-[24px] overflow-hidden border border-[#E5E5E0]">
            <Monitor 
              records={records}
              userProfile={user}
              profileMapping={profileMapping}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
