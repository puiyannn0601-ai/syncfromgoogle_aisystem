import React, { useState, useEffect } from 'react';
import { 
  Rocket, 
  Upload, 
  Settings2, 
  Eye, 
  CheckCircle2, 
  ChevronRight, 
  ChevronLeft,
  Loader2,
  AlertCircle,
  Save,
  Trash2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { getFirstShipmentDate } from '../utils/shipmentDate';

interface FirstOrderFlowProps {
  currentStep: number;
  setCurrentStep: (step: number) => void;
  // Step 1 props
  onUpload?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  isProcessing?: boolean;
  batchProgress?: any;
  // Step 2 props
  onAutoSchedule?: () => void;
  // Step 3 props
  mergedData?: any[];
  editedMergedData?: any[];
  onConfirmStep3?: () => void;
  // Step 4 props
  onFinalConfirm?: () => void;
  // Flow state management
  saveState: () => void;
  restoreState: () => void;
  abandonState: () => void;
  hasSavedState: boolean;
  // Renderers for each step (passed from App.tsx to keep logic centralized)
  renderStep1: () => React.ReactNode;
  renderStep2: () => React.ReactNode;
  renderStep3: () => React.ReactNode;
  renderStep4: () => React.ReactNode;
  onComplete?: (fn: (show: boolean) => void) => void;
  onReset?: () => void;
  apiStatus?: 'checking' | 'ready' | 'invalid' | 'missing' | 'quota_exceeded' | 'error';
  setStatus?: (status: { type: 'success' | 'error' | 'info', message: string } | null) => void;
}

export default function FirstOrderFlow({
  currentStep,
  setCurrentStep,
  saveState,
  restoreState,
  abandonState,
  hasSavedState,
  renderStep1,
  renderStep2,
  renderStep3,
  renderStep4,
  onComplete,
  onReset,
  apiStatus,
  isProcessing,
  mergedData,
  editedMergedData,
  setStatus
}: FirstOrderFlowProps) {
  const [showSuccess, setShowSuccess] = useState(false);

  useEffect(() => {
    if (onComplete) {
      onComplete(setShowSuccess);
    }
  }, [onComplete]);

  const steps = [
    { id: 1, label: '數據處理', icon: Upload, description: '上載並解析原始數據' },
    { id: 2, label: '自動排程', icon: Settings2, description: '智能分配配送時段' },
    { id: 3, label: '數據微調', icon: Eye, description: '人工核對與細節調整' },
    { id: 4, label: '最終確認', icon: CheckCircle2, description: '監控異常並完成上載' },
  ];

  if (apiStatus && apiStatus !== 'ready') {
    return (
      <div className="p-12 max-w-2xl mx-auto text-center space-y-6 bg-white rounded-[32px] border border-[#E5E5E0] shadow-sm mt-20">
        <div className="w-20 h-20 bg-amber-100 rounded-full flex items-center justify-center mx-auto">
          <AlertCircle className="w-10 h-10 text-amber-600" />
        </div>
        <div>
          <h2 className="text-2xl font-serif font-bold text-[#1A1A1A]">API Key 未就緒</h2>
          <p className="text-[#5A5A40] opacity-60 mt-2">
            需要有效的 n1n.ai API Key 才能進行發票識別與數據處理。
          </p>
        </div>
        <div className="p-4 bg-amber-50 rounded-2xl border border-amber-100 text-sm text-amber-700">
          目前狀態：{
            apiStatus === 'checking' ? '驗證中...' :
            apiStatus === 'missing' ? '未設定 API Key' :
            apiStatus === 'invalid' ? 'API Key 無效' :
            apiStatus === 'quota_exceeded' ? 'API 配額已用盡' : '未知錯誤'
          }
        </div>
        <button 
          onClick={() => window.location.hash = '/settings'}
          className="px-8 py-3 bg-[#5A5A40] text-white rounded-xl font-bold hover:bg-[#4A4A30] transition-all"
        >
          前往系統設定
        </button>
      </div>
    );
  }

  // Validation for moving from Step 2 to Step 3
  const handleStepChange = (newStep: number) => {
    if (isProcessing) return;
    
    if (currentStep === 2 && newStep === 3) {
      const stepData = editedMergedData && editedMergedData.length > 0 ? editedMergedData : (mergedData || []);
      const hasScheduled = stepData.some(r => getFirstShipmentDate(r));
      
      if (!hasScheduled) {
        if (setStatus) {
          setStatus({ type: 'error', message: '請先執行自動排程或確保訂單已有配送日期，才能進入下一步。' });
        }
        return;
      }
    }

    setCurrentStep(newStep);
    // Auto-save state when moving to next steps to ensure persistence
    if (newStep > currentStep) {
      saveState();
    }
  };

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-serif font-bold text-[#1A1A1A]">首次約單流程 First Order Flow</h1>
          <p className="text-sm text-[#5A5A40] opacity-60 mt-1">按照步驟完成新訂單的處理與入庫。</p>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={saveState}
            className="flex items-center gap-2 px-4 py-2 bg-white border border-[#E5E5E0] rounded-xl text-xs font-bold text-[#5A5A40] hover:bg-[#F5F5F0] transition-all"
          >
            <Save className="w-4 h-4" />
            保存進度
          </button>
          <button 
            onClick={abandonState}
            className="flex items-center gap-2 px-4 py-2 bg-white border border-red-100 rounded-xl text-xs font-bold text-red-500 hover:bg-red-50 transition-all"
          >
            <Trash2 className="w-4 h-4" />
            放棄流程
          </button>
        </div>
      </header>

      {/* Step Indicator */}
      <div className="bg-white p-8 rounded-[32px] border border-[#E5E5E0] shadow-sm">
        <div className="flex items-center justify-between relative">
          {/* Progress Line */}
          <div className="absolute top-1/2 left-0 w-full h-0.5 bg-[#F5F5F0] -translate-y-1/2 z-0"></div>
          <motion.div 
            className="absolute top-1/2 left-0 h-0.5 bg-[#5A5A40] -translate-y-1/2 z-0"
            initial={{ width: '0%' }}
            animate={{ width: `${((currentStep - 1) / (steps.length - 1)) * 100}%` }}
          ></motion.div>

          {steps.map((step, i) => (
            <div key={step.id} className="relative z-10 flex flex-col items-center gap-3">
              <button
                onClick={() => i + 1 < currentStep && handleStepChange(i + 1)}
                disabled={i + 1 > currentStep || isProcessing}
                className={cn(
                  "w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-300",
                  currentStep === step.id ? "bg-[#5A5A40] text-white shadow-lg shadow-[#5A5A40]/20 scale-110" :
                  currentStep > step.id ? "bg-emerald-500 text-white" :
                  "bg-white border-2 border-[#F5F5F0] text-[#5A5A40] opacity-40"
                )}
              >
                {currentStep > step.id ? <CheckCircle2 className="w-6 h-6" /> : <step.icon className="w-6 h-6" />}
              </button>
              <div className="text-center">
                <p className={cn(
                  "text-[10px] font-bold uppercase tracking-widest",
                  currentStep === step.id ? "text-[#1A1A1A]" : "text-[#5A5A40] opacity-40"
                )}>
                  Step {step.id}
                </p>
                <p className={cn(
                  "text-xs font-bold",
                  currentStep === step.id ? "text-[#1A1A1A]" : "text-[#5A5A40] opacity-40"
                )}>
                  {step.label}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Step Content */}
      <div className="min-h-[500px]">
        <AnimatePresence mode="wait">
          {showSuccess ? (
            <motion.div
              key="success"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-white rounded-[32px] border border-[#E5E5E0] shadow-sm p-12 text-center space-y-6"
            >
              <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-10 h-10 text-emerald-600" />
              </div>
              <div>
                <h2 className="text-3xl font-serif font-bold text-[#1A1A1A]">流程已完成！</h2>
                <p className="text-[#5A5A40] opacity-60 mt-2">所有訂單已成功同步至數據庫並完成排程。</p>
              </div>
              <button 
                onClick={() => {
                  setShowSuccess(false);
                  if (onReset) onReset();
                  setCurrentStep(1);
                }}
                className="px-10 py-4 bg-[#5A5A40] text-white rounded-2xl font-bold hover:bg-[#4A4A30] transition-all shadow-lg shadow-[#5A5A40]/20"
              >
                開始新流程
              </button>
            </motion.div>
          ) : (
            <motion.div
              key={currentStep}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="bg-white rounded-[32px] border border-[#E5E5E0] shadow-sm overflow-hidden"
            >
              {currentStep === 1 && renderStep1()}
              {currentStep === 2 && renderStep2()}
              {currentStep === 3 && renderStep3()}
              {currentStep === 4 && renderStep4()}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Navigation Footer */}
      <div className="flex items-center justify-between pt-4">
        <button
          onClick={() => handleStepChange(Math.max(1, currentStep - 1))}
          disabled={currentStep === 1 || isProcessing}
          className="flex items-center gap-2 px-6 py-3 bg-white border border-[#E5E5E0] rounded-2xl font-bold text-[#5A5A40] hover:bg-[#F5F5F0] transition-all disabled:opacity-30"
        >
          <ChevronLeft className="w-5 h-5" />
          上一步
        </button>
        
        {currentStep < 4 ? (
          <button
            onClick={() => handleStepChange(Math.min(4, currentStep + 1))}
            disabled={isProcessing}
            className={cn(
              "flex items-center gap-2 px-8 py-3 bg-[#5A5A40] text-white rounded-2xl font-bold hover:bg-[#4A4A30] transition-all shadow-lg shadow-[#5A5A40]/20",
              isProcessing && "opacity-50 cursor-not-allowed"
            )}
          >
            {isProcessing ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
            下一步
            <ChevronRight className="w-5 h-5" />
          </button>
        ) : (
          <div className="flex items-center gap-4">
            <p className="text-xs text-[#5A5A40] opacity-60 font-medium italic">
              請在上方完成最終確認以結束流程
            </p>
          </div>
        )}
      </div>

      {/* Restore Prompt Overlay */}
      {hasSavedState && currentStep === 1 && (
        <div className="fixed inset-0 bg-black/20 backdrop-blur-sm z-50 flex items-center justify-center p-6">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white rounded-[32px] p-8 max-w-md w-full shadow-2xl border border-[#E5E5E0]"
          >
            <div className="w-16 h-16 bg-amber-100 rounded-2xl flex items-center justify-center mb-6 mx-auto">
              <AlertCircle className="w-8 h-8 text-amber-600" />
            </div>
            <h3 className="text-2xl font-serif font-bold text-center mb-2">發現未完成的流程</h3>
            <p className="text-[#5A5A40] text-center mb-8">
              系統檢測到您上次有未完成的約單流程，是否要繼續？
            </p>
            <div className="grid grid-cols-2 gap-4">
              <button 
                onClick={abandonState}
                className="py-4 bg-[#F5F5F0] text-[#5A5A40] rounded-2xl font-bold hover:bg-[#E5E5E0] transition-all"
              >
                放棄並重新開始
              </button>
              <button 
                onClick={restoreState}
                className="py-4 bg-[#5A5A40] text-white rounded-2xl font-bold hover:bg-[#4A4A30] transition-all shadow-lg shadow-[#5A5A40]/20"
              >
                繼續流程
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
