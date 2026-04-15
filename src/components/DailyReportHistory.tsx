import React, { useState, useEffect } from 'react';
import { collection, query, orderBy, onSnapshot, Timestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { Download, Calendar, Clock, FileText, X, Loader2, Search } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';

interface DailyReportRecord {
  id: string;
  fileName: string;
  fileUrl: string;
  generatedAt: Timestamp;
  recordCount: number;
  generatedBy: string;
}

interface DailyReportHistoryProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DailyReportHistory: React.FC<DailyReportHistoryProps> = ({ isOpen, onClose }) => {
  const [reports, setReports] = useState<DailyReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (!isOpen) return;

    const q = query(collection(db, 'dailyReports'), orderBy('generatedAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as DailyReportRecord[];
      setReports(data);
      setLoading(false);
    }, (error) => {
      console.error("Error fetching daily reports:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [isOpen]);

  const filteredReports = reports.filter(report => 
    report.fileName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const formatDate = (timestamp: Timestamp) => {
    const date = timestamp.toDate();
    return date.toLocaleDateString('zh-HK', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="relative w-full max-w-4xl bg-white rounded-[32px] shadow-2xl overflow-hidden flex flex-col max-h-[85vh] border border-[#E5E5E0]"
          >
            {/* Header */}
            <div className="p-8 border-b border-[#E5E5E0] flex items-center justify-between bg-[#F5F5F0]/30">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-emerald-100 rounded-2xl flex items-center justify-center text-emerald-600">
                  <FileText className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-2xl font-serif font-bold text-[#5A5A40]">歷史報告存檔 (Daily Report History)</h2>
                  <p className="text-sm text-[#5A5A40] opacity-60">查看並下載過往生成的每日報告</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 hover:bg-white rounded-full transition-colors shadow-sm text-[#5A5A40]"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Search Bar */}
            <div className="px-8 py-4 border-b border-[#E5E5E0] bg-white">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5A5A40] opacity-40" />
                <input
                  type="text"
                  placeholder="搜尋檔名..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-[#F5F5F0] border-none rounded-xl text-sm focus:ring-2 focus:ring-emerald-500/20 transition-all"
                />
              </div>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-8 custom-scrollbar bg-white">
              {loading ? (
                <div className="flex flex-col items-center justify-center py-20 gap-4">
                  <Loader2 className="w-8 h-8 text-emerald-500 animate-spin" />
                  <p className="text-sm text-[#5A5A40] opacity-60 font-medium">載入中...</p>
                </div>
              ) : filteredReports.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
                  <div className="w-16 h-16 bg-[#F5F5F0] rounded-full flex items-center justify-center text-[#5A5A40] opacity-20">
                    <FileText className="w-8 h-8" />
                  </div>
                  <p className="text-sm text-[#5A5A40] opacity-60 font-medium">
                    {searchTerm ? '找不到符合條件的報告' : '目前尚無存檔記錄'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredReports.map((report) => (
                    <motion.div
                      key={report.id}
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="group p-5 bg-white border border-[#E5E5E0] rounded-2xl hover:border-emerald-200 hover:shadow-lg hover:shadow-emerald-500/5 transition-all"
                    >
                      <div className="flex items-start justify-between mb-4">
                        <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl group-hover:bg-emerald-100 transition-colors">
                          <FileText className="w-5 h-5" />
                        </div>
                        <a
                          href={report.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2 px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 transition-all shadow-sm"
                        >
                          <Download className="w-3.5 h-3.5" />
                          下載
                        </a>
                      </div>
                      
                      <h3 className="text-sm font-bold text-[#5A5A40] mb-3 line-clamp-1" title={report.fileName}>
                        {report.fileName}
                      </h3>
                      
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 text-[10px] text-[#5A5A40] opacity-60 font-medium">
                          <Calendar className="w-3 h-3" />
                          {formatDate(report.generatedAt)}
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-[#5A5A40] opacity-60 font-medium">
                          <Clock className="w-3 h-3" />
                          訂單數量: {report.recordCount}
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-6 border-t border-[#E5E5E0] bg-[#F5F5F0]/30 flex justify-end">
              <button
                onClick={onClose}
                className="px-6 py-2 bg-white text-[#5A5A40] border border-[#E5E5E0] rounded-xl text-sm font-bold hover:bg-[#F5F5F0] transition-all"
              >
                關閉
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
