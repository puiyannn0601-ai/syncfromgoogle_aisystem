import React, { useContext } from 'react';
import { Upload, FileText, Loader2, Camera, Zap, Download, X, FileSpreadsheet, AlertCircle, Key, Database, Settings } from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';
interface Step1UploadProps {
  fileInputRef: React.RefObject<HTMLInputElement>;
  handleFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  processing: boolean;
  batchProgress: any;
  currentBatchSubStatus: string;
  elapsedTime: number;
  batchFileStatuses: Record<string, any>;
  lastUploadedRecords: any[];
  exportToExcel: (data: any[], fileName: string) => void;
  setLastUploadedRecords: (records: any[]) => void;
  setStatus: (status: { type: 'success' | 'error' | 'info', message: string } | null) => void;
  setShowChannelSelector: (val: any) => void;
  processBatchUpload: (files: File[], channel: 'website' | 'offline') => Promise<void>;
  startOfflineVerification: (file: File) => Promise<void>;
  handleMergerFileChange: (e: any, type: 'import' | 'export') => Promise<void>;
  mergerImportFile: File | null;
  mergerExportFile: File | null;
  startOrderMerge: () => void;
  isMerging: boolean;
  apiStatus?: 'checking' | 'ready' | 'invalid' | 'missing' | 'quota_exceeded' | 'error';
}

export const Step1Upload: React.FC<Step1UploadProps> = ({
  fileInputRef,
  handleFileUpload,
  processing,
  batchProgress,
  currentBatchSubStatus,
  elapsedTime,
  batchFileStatuses,
  lastUploadedRecords,
  exportToExcel,
  setLastUploadedRecords,
  setStatus,
  setShowChannelSelector,
  processBatchUpload,
  startOfflineVerification,
  handleMergerFileChange,
  mergerImportFile,
  mergerExportFile,
  startOrderMerge,
  isMerging,
  apiStatus
}) => {
  const isApiReady = apiStatus === 'ready';

  return (
    <div className="p-8 space-y-8">
      <div className="bg-white rounded-[32px] p-8 shadow-sm border border-[#E5E5E0]">
        <h2 className="text-xl font-serif mb-8 flex items-center gap-3">
          <div className="w-10 h-10 bg-[#F5F5F0] rounded-xl flex items-center justify-center">
            <Upload className="w-5 h-5 text-[#5A5A40]" />
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-[0.2em] text-[#5A5A40] opacity-50 mb-1">Step 1: Process Data</span>
            Option 1: Upload Invoice
          </div>
        </h2>

        <div className="grid grid-cols-1 gap-12">
          {!isApiReady && !processing && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center gap-3 text-amber-800">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <div className="text-sm">
                <p className="font-bold">n1n.ai API 未就緒</p>
                <p className="opacity-80">請至「系統設定」確認 API Key 狀態，否則 AI 識別功能將無法運作。</p>
              </div>
              <button 
                onClick={() => window.location.hash = '#/settings'}
                className="ml-auto px-4 py-2 bg-amber-100 hover:bg-amber-200 rounded-lg text-xs font-bold transition-colors flex items-center gap-2"
              >
                <Key className="w-3 h-3" />
                前往設定
              </button>
            </div>
          )}

          {processing ? (
            <div className="bg-gray-50 rounded-3xl p-12 text-center">
              <div className="flex flex-col items-center gap-6 w-full max-w-2xl mx-auto">
                <div className="relative">
                  <div className="w-20 h-20 border-4 border-[#5A5A40]/10 border-t-[#5A5A40] rounded-full animate-spin" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Loader2 className="w-8 h-8 text-[#5A5A40] animate-pulse" />
                  </div>
                </div>
                
                <div className="text-center space-y-2">
                  <h3 className="text-xl font-serif font-bold text-[#1A1A1A]">
                    {batchProgress 
                      ? `正在處理第 ${batchProgress.current} 份，共 ${batchProgress.total} 份...` 
                      : 'AI 正在讀取數據...'}
                  </h3>
                  {currentBatchSubStatus && (
                    <p className="text-sm text-blue-600 font-bold uppercase tracking-widest animate-pulse">
                      當前步驟: {currentBatchSubStatus}
                    </p>
                  )}
                  {batchProgress && (
                    <div className="flex items-center justify-center gap-6 pt-2">
                      <div className="text-center">
                        <p className="text-[10px] text-[#5A5A40] opacity-40 uppercase tracking-widest font-bold">已用時間</p>
                        <p className="text-sm font-mono font-bold">{Math.floor(elapsedTime / 60)}m {elapsedTime % 60}s</p>
                      </div>
                      <div className="w-px h-8 bg-[#E5E5E0]" />
                      <div className="text-center">
                        <p className="text-[10px] text-[#5A5A40] opacity-40 uppercase tracking-widest font-bold">預計剩餘</p>
                        <p className="text-sm font-mono font-bold">
                          ~{batchProgress.totalEstimatedSeconds !== undefined 
                            ? `${Math.max(0, Math.floor((batchProgress.totalEstimatedSeconds - elapsedTime) / 60))}m ${Math.max(0, (batchProgress.totalEstimatedSeconds - elapsedTime) % 60)}s`
                            : '--:--'}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {batchProgress && (
                  <div className="w-full space-y-6">
                    <div className="w-full bg-[#E5E5E0] h-3 rounded-full overflow-hidden shadow-inner">
                      <motion.div 
                        className="bg-[#5A5A40] h-full shadow-[0_0_10px_rgba(90,90,64,0.3)]"
                        initial={{ width: 0 }}
                        animate={{ width: `${(batchProgress.current / batchProgress.total) * 100}%` }}
                        transition={{ type: "spring", bounce: 0, duration: 0.5 }}
                      />
                    </div>
                    
                    <div className="bg-white rounded-2xl border border-[#E5E5E0] overflow-hidden">
                      <div className="max-h-48 overflow-y-auto p-4 custom-scrollbar">
                        <div className="grid grid-cols-1 gap-2">
                          {Object.entries(batchFileStatuses).map(([fileName, status], idx) => (
                            <div key={`${fileName}-${idx}`} className="flex items-center justify-between text-xs py-2 px-3 rounded-lg hover:bg-gray-50 transition-colors">
                              <div className="flex items-center gap-3 truncate flex-1">
                                <div className={cn(
                                  "w-2 h-2 rounded-full",
                                  status === 'success' ? "bg-emerald-500" :
                                  status === 'error' ? "bg-red-500" :
                                  status === 'duplicate' ? "bg-amber-500" :
                                  "bg-blue-500 animate-pulse"
                                )} />
                                <span className="truncate opacity-70 font-medium">{fileName}</span>
                              </div>
                              <span className={cn(
                                "font-bold uppercase text-[10px] tracking-widest px-2 py-1 rounded-md",
                                (status === 'processing' || status === 'Compressing...' || (status as string).includes('AI Extracting') || (status as string).includes('Uploading') || status === 'Mapping Data...' || status === 'Checking Duplicates...' || status === 'Saving...') && "bg-blue-50 text-blue-600",
                                status === 'success' && "bg-emerald-50 text-emerald-600",
                                status === 'error' && "bg-red-50 text-red-600",
                                status === 'duplicate' && "bg-amber-50 text-amber-600",
                                status === 'pending' && "bg-gray-50 text-gray-400"
                              )}>
                                {status}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Online Invoice */}
              <div 
                className={cn(
                  "group relative bg-white border-2 border-dashed border-[#E5E5E0] rounded-[32px] p-8 text-center cursor-pointer transition-all duration-300",
                  isApiReady ? "hover:border-blue-500 hover:bg-blue-50/30" : "opacity-50 cursor-not-allowed"
                )}
                onClick={() => isApiReady && document.getElementById('online-upload')?.click()}
              >
                <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center mx-auto mb-6 group-hover:scale-110 transition-transform duration-300">
                  <Camera className="w-8 h-8 text-blue-500" />
                </div>
                <h3 className="text-lg font-bold text-[#1A1A1A] mb-2">Online Invoice</h3>
                <p className="text-sm text-[#5A5A40] opacity-60">上載發票圖片或 PDF<br/>(AI 自動識別)</p>
                <input
                  id="online-upload"
                  type="file"
                  accept="image/*,application/pdf"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) {
                      const files = Array.from(e.target.files);
                      if (files.length > 100) {
                        setStatus({ type: 'error', message: 'Maximum 100 invoices can be uploaded at once.' });
                        return;
                      }
                      processBatchUpload(files, 'website');
                    }
                  }}
                />
              </div>

              {/* Offline Receipt */}
              <div 
                className={cn(
                  "group relative bg-white border-2 border-dashed border-[#E5E5E0] rounded-[32px] p-8 text-center cursor-pointer transition-all duration-300",
                  isApiReady ? "hover:border-emerald-500 hover:bg-emerald-50/30" : "opacity-50 cursor-not-allowed"
                )}
                onClick={() => isApiReady && document.getElementById('offline-upload')?.click()}
              >
                <div className="w-16 h-16 bg-emerald-50 rounded-2xl flex items-center justify-center mx-auto mb-6 group-hover:scale-110 transition-transform duration-300">
                  <Upload className="w-8 h-8 text-emerald-500" />
                </div>
                <h3 className="text-lg font-bold text-[#1A1A1A] mb-2">Offline Receipt</h3>
                <p className="text-sm text-[#5A5A40] opacity-60">門市收據圖片<br/>(快速核對)</p>
                <input
                  id="offline-upload"
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      startOfflineVerification(e.target.files[0]);
                    }
                  }}
                />
              </div>

              {/* Excel Merge */}
              <div className="md:col-span-3 bg-[#FBFBFA] border-2 border-dashed border-[#E5E5E0] rounded-[32px] p-8">
                <div className="flex items-center gap-4 mb-8">
                  <div className="w-12 h-12 bg-purple-50 rounded-2xl flex items-center justify-center">
                    <FileSpreadsheet className="w-6 h-6 text-purple-500" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-[#1A1A1A]">Excel Merge (批量合併訂單)</h3>
                    <p className="text-sm text-[#5A5A40] opacity-60">上載源數據及模板進行合併</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Import Excel */}
                  <div className="group relative">
                    <label className="block text-xs font-bold uppercase tracking-widest text-[#5A5A40] mb-3 flex items-center gap-2">
                      <Database className="w-3 h-3" />
                      📂 Import Excel (源數據)
                    </label>
                    <div 
                      className="relative bg-white border-2 border-dashed border-[#E5E5E0] rounded-2xl p-6 text-center cursor-pointer hover:border-purple-500 hover:bg-purple-50/30 transition-all group"
                      onClick={() => document.getElementById('merger-import-upload')?.click()}
                    >
                      <Upload className="w-8 h-8 text-purple-500 mx-auto mb-2 group-hover:scale-110 transition-transform" />
                      <p className="text-xs font-bold text-[#5A5A40] truncate px-4">
                        {mergerImportFile ? mergerImportFile.name : 'Select Source Data'}
                      </p>
                      <input
                        id="merger-import-upload"
                        type="file"
                        accept=".xlsx,.xls"
                        className="hidden"
                        onChange={(e) => handleMergerFileChange(e, 'import')}
                      />
                    </div>
                  </div>

                  {/* Export Template */}
                  <div className="group relative">
                    <label className="block text-xs font-bold uppercase tracking-widest text-[#5A5A40] mb-3 flex items-center gap-2">
                      <Settings className="w-3 h-3" />
                      📋 Upload Exported Excel (模板)
                    </label>
                    <div 
                      className="relative bg-white border-2 border-dashed border-[#E5E5E0] rounded-2xl p-6 text-center cursor-pointer hover:border-purple-500 hover:bg-purple-50/30 transition-all group"
                      onClick={() => document.getElementById('merger-export-upload')?.click()}
                    >
                      <FileSpreadsheet className="w-8 h-8 text-purple-500 mx-auto mb-2 group-hover:scale-110 transition-transform" />
                      <p className="text-xs font-bold text-[#5A5A40] truncate px-4">
                        {mergerExportFile ? mergerExportFile.name : 'Select Template File'}
                      </p>
                      <input
                        id="merger-export-upload"
                        type="file"
                        accept=".xlsx,.xls"
                        className="hidden"
                        onChange={(e) => handleMergerFileChange(e, 'export')}
                      />
                    </div>
                  </div>
                </div>

                {mergerImportFile && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mt-8 flex justify-center"
                  >
                    <button
                      onClick={startOrderMerge}
                      disabled={isMerging}
                      className={cn(
                        "flex items-center gap-2 px-8 py-4 bg-purple-600 text-white rounded-2xl font-bold uppercase tracking-widest hover:bg-purple-700 transition-all shadow-lg shadow-purple-600/20",
                        isMerging && "opacity-50 cursor-not-allowed"
                      )}
                    >
                      {isMerging ? <Loader2 className="w-5 h-5 animate-spin" /> : <Zap className="w-5 h-5" />}
                      {isMerging ? 'Merging Orders...' : 'Start Order Merge (開始合併)'}
                    </button>
                  </motion.div>
                )}
              </div>
            </div>
          )}
        </div>

            {lastUploadedRecords.length > 0 && (
              <motion.div 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="mt-8 pt-8 border-t border-[#E5E5E0]"
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-bold uppercase tracking-widest text-[#5A5A40]">Recently Uploaded ({lastUploadedRecords.length})</h3>
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={() => {
                        const step3 = document.getElementById('step-3-logistics');
                        if (step3) step3.scrollIntoView({ behavior: 'smooth' });
                        setStatus({ type: 'success', message: 'Data synced! You can now proceed to Auto Schedule.' });
                      }}
                      className="flex items-center gap-2 px-4 py-2 bg-[#5A5A40] text-white rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-[#4A4A30] transition-all"
                    >
                      <Zap className="w-3 h-3" />
                      Sync to Logistics (同步至物流)
                    </button>
                    <button 
                      onClick={() => exportToExcel(lastUploadedRecords, `Recent_Invoices_${new Date().getTime()}`)}
                      className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-emerald-700 transition-all"
                    >
                      <Download className="w-3 h-3" />
                      Extract to Excel
                    </button>
                    <button 
                      onClick={() => setLastUploadedRecords([])}
                      className="p-2 text-[#5A5A40] hover:bg-[#F5F5F0] rounded-xl transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </div>
        </div>
    );
};
