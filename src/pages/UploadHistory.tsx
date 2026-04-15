import React from 'react';
import { 
  History, 
  Search, 
  Download, 
  FileText,
  Calendar,
  User,
  ExternalLink,
  Upload,
  Zap
} from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '../lib/utils';

interface UploadHistoryProps {
  history: any[];
  onExport: (records: any[]) => void;
  onFixBatch: (uploadId: string) => void;
  onDownloadOriginal: (fileUrl: string, fileName: string) => void;
  onManualUpload: (file: File) => void;
  onFixHistory: () => void;
}

export default function UploadHistory({ 
  history, 
  onExport, 
  onFixBatch, 
  onDownloadOriginal, 
  onManualUpload,
  onFixHistory
}: UploadHistoryProps) {
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleManualUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onManualUpload(file);
    }
    if (e.target) e.target.value = '';
  };

  return (
    <div className="p-8 space-y-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-serif font-bold text-[#1A1A1A]">上載歷史 Upload History</h1>
          <p className="text-sm text-[#5A5A40] opacity-60 mt-1">查看過去的上載批次及處理結果。</p>
        </div>
        <div className="flex gap-3">
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileChange} 
            className="hidden" 
            accept=".xlsx,.xls,.csv"
          />
          <button 
            onClick={onFixHistory}
            className="flex items-center gap-2 px-6 py-3 bg-white border border-[#E5E5E0] text-[#5A5A40] rounded-2xl font-bold hover:bg-[#F5F5F0] transition-all"
          >
            <Zap className="w-5 h-5" />
            修復歷史數據
          </button>
          <button 
            onClick={handleManualUploadClick}
            className="flex items-center gap-2 px-6 py-3 bg-[#5A5A40] text-white rounded-2xl font-bold hover:bg-[#4A4A30] transition-all shadow-lg shadow-[#5A5A40]/20"
          >
            <Upload className="w-5 h-5" />
            📤 手動上載批次
          </button>
        </div>
      </header>

      <div className="bg-white rounded-[32px] border border-[#E5E5E0] shadow-sm overflow-hidden">
        <div className="p-6 border-b border-[#E5E5E0] flex items-center justify-between bg-[#FBFBFA]">
          <div className="relative w-96">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5A5A40] opacity-40" />
            <input 
              type="text" 
              placeholder="搜尋批次名稱或日期..."
              className="w-full pl-12 pr-4 py-3 bg-[#F5F5F0] rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#5A5A40]/10"
            />
          </div>
        </div>

        <div className="divide-y divide-[#E5E5E0]">
          {history.map((batch, bIdx) => (
            <div key={`batch-${batch.id || bIdx}-${bIdx}`} className="p-8 hover:bg-[#FBFBFA] transition-colors group">
              <div className="flex items-start justify-between">
                <div className="flex gap-6">
                  <div className="w-14 h-14 bg-[#F5F5F0] rounded-2xl flex items-center justify-center shrink-0">
                    <History className="w-7 h-7 text-[#5A5A40]" />
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center gap-3">
                      <h3 className="text-lg font-serif font-bold text-[#1A1A1A]">
                        {batch.batchName || `批次 #${history.length - bIdx}`}
                        {batch.fileName && <span className="text-sm font-sans font-normal text-[#5A5A40] opacity-60 ml-2">- {batch.fileName}</span>}
                      </h3>
                      <span className="px-3 py-1 bg-emerald-50 text-emerald-600 rounded-full text-[10px] font-bold uppercase tracking-widest">
                        成功上載
                      </span>
                    </div>
                    <div className="flex items-center gap-6">
                      <div className="flex items-center gap-2 text-xs text-[#5A5A40] font-medium">
                        <Calendar className="w-4 h-4 opacity-40" />
                        {batch.timestamp?.toDate ? batch.timestamp.toDate().toLocaleString() : (batch.timestamp || '2026-04-11')}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-[#5A5A40] font-medium">
                        <FileText className="w-4 h-4 opacity-40" />
                        {batch.successCount ?? batch.count ?? batch.fileCount ?? 0} 筆記錄
                      </div>
                      <div className="flex items-center gap-2 text-xs text-[#5A5A40] font-medium">
                        <User className="w-4 h-4 opacity-40" />
                        {batch.uploader || 'System'}
                      </div>
                    </div>
                    <div className="flex gap-2 pt-2">
                      <button 
                        onClick={() => onFixBatch(batch.uploadId || batch.id)}
                        className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 text-amber-700 rounded-lg text-[10px] font-bold hover:bg-amber-100 transition-all"
                      >
                        <Zap className="w-3 h-3" />
                        🔧 一鍵修復數據
                      </button>
                      {batch.fileUrl ? (
                        <button 
                          onClick={() => onDownloadOriginal(batch.fileUrl, batch.fileName || 'original_file.xlsx')}
                          className="flex items-center gap-2 px-3 py-1.5 bg-blue-50 text-blue-700 rounded-lg text-[10px] font-bold hover:bg-blue-100 transition-all"
                        >
                          <Download className="w-3 h-3" />
                          📥 下載原始檔案
                        </button>
                      ) : (
                        <span className="px-3 py-1.5 bg-gray-50 text-gray-400 rounded-lg text-[10px] font-bold">
                          檔案不存在
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <button 
                  onClick={() => onExport(batch.records || [])}
                  className="flex items-center gap-2 px-4 py-2 bg-white border border-[#E5E5E0] rounded-xl text-xs font-bold text-[#5A5A40] hover:bg-[#F5F5F0] transition-all opacity-0 group-hover:opacity-100"
                >
                  <Download className="w-4 h-4" />
                  導出此批次
                </button>
              </div>
            </div>
          ))}
          {history.length === 0 && (
            <div className="px-8 py-20 text-center">
              <div className="flex flex-col items-center gap-4 opacity-30">
                <History className="w-12 h-12" />
                <p className="font-serif text-xl">暫無上載歷史記錄</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
