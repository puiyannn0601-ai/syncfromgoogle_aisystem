import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AlertTriangle, Check, X } from 'lucide-react';

interface RepairConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  repairs: {
    field: string;
    label: string;
    oldValue: any;
    newValue: any;
  }[];
  onConfirm: () => void;
  isProcessing?: boolean;
}

export const RepairConfirmModal: React.FC<RepairConfirmModalProps> = ({
  isOpen,
  onClose,
  title = "確認智能修復",
  repairs,
  onConfirm,
  isProcessing = false
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="bg-white rounded-[32px] w-full max-w-lg overflow-hidden shadow-2xl border border-[#E5E5E0]"
      >
        {/* Header */}
        <div className="px-8 py-6 border-b border-[#F5F5F0] flex items-center justify-between bg-[#FBFBFA]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
            </div>
            <h3 className="text-lg font-serif font-bold text-[#1A1A1A]">{title}</h3>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-[#F5F5F0] rounded-lg transition-colors text-gray-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-8 max-h-[60vh] overflow-y-auto space-y-6">
          <p className="text-sm text-[#5A5A40] opacity-70 leading-relaxed">
            系統檢測到以下欄位包含 Excel 序列號日期，建議將其修復為標準格式。請確認修復前後的差異：
          </p>

          <div className="space-y-4">
            {repairs.map((repair, idx) => (
              <div key={`repair-${repair.field}-${idx}`} className="bg-[#FBFBFA] border border-[#E5E5E0] rounded-2xl overflow-hidden">
                <div className="px-4 py-2 bg-[#F5F5F0] border-b border-[#E5E5E0]">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-60">
                    欄位：{repair.label} ({repair.field})
                  </span>
                </div>
                <div className="p-4 grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold text-red-400 uppercase tracking-tighter">修復前 (原始值)</p>
                    <p className="text-sm font-mono font-bold text-red-600 bg-red-50 px-2 py-1 rounded-lg border border-red-100">
                      {repair.oldValue}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold text-emerald-400 uppercase tracking-tighter">修復後 (建議值)</p>
                    <p className="text-sm font-mono font-bold text-emerald-600 bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-100">
                      {repair.newValue}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="px-8 py-6 border-t border-[#F5F5F0] flex justify-end gap-3 bg-[#FBFBFA]">
          <button 
            onClick={onClose}
            className="px-6 py-2.5 bg-white border border-[#E5E5E0] text-[#5A5A40] rounded-xl font-bold hover:bg-[#F5F5F0] transition-all text-sm"
          >
            取消
          </button>
          <button 
            onClick={onConfirm}
            disabled={isProcessing}
            className="flex items-center gap-2 px-6 py-2.5 bg-amber-500 text-white rounded-xl font-bold hover:bg-amber-600 transition-all shadow-lg shadow-amber-500/20 disabled:opacity-50 text-sm"
          >
            {isProcessing ? (
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <Check className="w-4 h-4" />
            )}
            確認並儲存修復
          </button>
        </div>
      </motion.div>
    </div>
  );
};
