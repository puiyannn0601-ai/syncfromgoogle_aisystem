import React from 'react';
import { 
  AlertCircle, 
  Search, 
  Filter, 
  Clock,
  CheckCircle2,
  XCircle,
  MessageSquare
} from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '../lib/utils';

interface KnownIssuesProps {
  issues: any[];
}

export default function KnownIssues({ issues }: KnownIssuesProps) {
  return (
    <div className="p-8 space-y-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-serif font-bold text-[#1A1A1A]">問題日誌 Problem Logs</h1>
          <p className="text-sm text-[#5A5A40] opacity-60 mt-1">追蹤並管理系統在處理數據時遇到的異常情況。</p>
        </div>
      </header>

      <div className="bg-white rounded-[32px] border border-[#E5E5E0] shadow-sm overflow-hidden">
        <div className="p-6 border-b border-[#E5E5E0] flex items-center justify-between bg-[#FBFBFA]">
          <div className="relative w-96">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5A5A40] opacity-40" />
            <input 
              type="text" 
              placeholder="搜尋問題描述或訂單號..."
              className="w-full pl-12 pr-4 py-3 bg-[#F5F5F0] rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#5A5A40]/10"
            />
          </div>
          <div className="flex items-center gap-2">
            <button className="px-4 py-2 bg-white border border-[#E5E5E0] rounded-xl text-xs font-bold text-[#5A5A40] hover:bg-[#F5F5F0] transition-all">
              全部
            </button>
            <button className="px-4 py-2 bg-red-50 text-red-600 border border-red-100 rounded-xl text-xs font-bold hover:bg-red-100 transition-all">
              待處理
            </button>
          </div>
        </div>

        <div className="divide-y divide-[#E5E5E0]">
          {issues.map((issue, i) => (
            <div key={issue.id ? `issue-${issue.id}-${i}` : `issue-idx-${i}`} className="p-6 hover:bg-[#FBFBFA] transition-colors">
              <div className="flex items-start gap-4">
                <div className={cn(
                  "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",
                  issue.severity === 'high' ? "bg-red-100 text-red-600" : "bg-amber-100 text-amber-600"
                )}>
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="text-sm font-bold text-[#1A1A1A] truncate">{issue.title || '數據異常'}</h3>
                    <span className="text-[10px] text-[#5A5A40] opacity-40 font-bold uppercase tracking-widest">
                      {issue.timestamp?.toDate ? issue.timestamp.toDate().toLocaleString() : (issue.timestamp || 'Just now')}
                    </span>
                  </div>
                  <p className="text-xs text-[#5A5A40] leading-relaxed mb-3">{issue.message}</p>
                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-1 text-[10px] font-bold text-[#5A5A40] opacity-60 uppercase tracking-widest">
                      <Clock className="w-3 h-3" />
                      {issue.status || 'Pending'}
                    </div>
                    {issue.orderId && (
                      <div className="flex items-center gap-1 text-[10px] font-bold text-[#5A5A40] opacity-60 uppercase tracking-widest">
                        <MessageSquare className="w-3 h-3" />
                        ID: {issue.orderId}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
          {issues.length === 0 && (
            <div className="px-8 py-20 text-center">
              <div className="flex flex-col items-center gap-4 opacity-30">
                <CheckCircle2 className="w-12 h-12" />
                <p className="font-serif text-xl">目前沒有已知的異常記錄</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
