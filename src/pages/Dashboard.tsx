import React from 'react';
import { 
  BarChart3, 
  TrendingUp, 
  Package, 
  Clock, 
  CheckCircle2, 
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  ArrowRight
} from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '../lib/utils';
import { MemoArea } from '../components/MemoArea';

interface DashboardProps {
  totalRecordsCount: number;
  pendingCount: number;
  completedCount: number;
  oosCount: number;
  todayCount: number;
}

export default function Dashboard({ 
  totalRecordsCount, 
  pendingCount, 
  completedCount, 
  oosCount,
  todayCount 
}: DashboardProps) {
  const stats = [
    { 
      label: '總訂單量', 
      value: totalRecordsCount, 
      icon: Package, 
      color: 'text-blue-600', 
      bg: 'bg-blue-50',
      trend: '+12%',
      isUp: true
    },
    { 
      label: '待處理訂單', 
      value: pendingCount, 
      icon: Clock, 
      color: 'text-amber-600', 
      bg: 'bg-amber-50',
      trend: '-5%',
      isUp: false
    },
    { 
      label: '已完成發貨', 
      value: completedCount, 
      icon: CheckCircle2, 
      color: 'text-emerald-600', 
      bg: 'bg-emerald-50',
      trend: '+18%',
      isUp: true
    },
    { 
      label: '缺貨警告', 
      value: oosCount, 
      icon: AlertTriangle, 
      color: 'text-red-600', 
      bg: 'bg-red-50',
      trend: '0%',
      isUp: true
    },
  ];

  return (
    <div className="p-8 space-y-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-serif font-bold text-[#1A1A1A]">儀表板 Dashboard</h1>
          <p className="text-sm text-[#5A5A40] opacity-60 mt-1">歡迎回來，這是今天的系統概況。</p>
        </div>
        <div className="flex items-center gap-3 bg-white p-2 rounded-2xl shadow-sm border border-[#E5E5E0]">
          <div className="px-4 py-2 bg-[#F5F5F0] rounded-xl">
            <p className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-50">今日新增</p>
            <p className="text-lg font-bold text-[#1A1A1A]">{todayCount}</p>
          </div>
        </div>
      </header>

      <MemoArea />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.map((stat, sIdx) => (
          <motion.div
            key={`stat-${stat.label}-${sIdx}`}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: sIdx * 0.1 }}
            className="bg-white p-6 rounded-[32px] border border-[#E5E5E0] shadow-sm hover:shadow-md transition-all group"
          >
            <div className="flex items-start justify-between mb-4">
              <div className={cn("w-12 h-12 rounded-2xl flex items-center justify-center transition-transform group-hover:scale-110", stat.bg)}>
                <stat.icon className={cn("w-6 h-6", stat.color)} />
              </div>
              <div className={cn(
                "flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold",
                stat.isUp ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-600"
              )}>
                {stat.isUp ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                {stat.trend}
              </div>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#5A5A40] opacity-50 mb-1">{stat.label}</p>
              <p className="text-3xl font-serif font-bold text-[#1A1A1A]">{stat.value}</p>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 bg-white p-8 rounded-[32px] border border-[#E5E5E0] shadow-sm">
          <div className="flex items-center justify-between mb-8">
            <h3 className="text-lg font-serif font-bold flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-[#5A5A40]" />
              近 7 天訂單趨勢
            </h3>
            <select className="bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-xs font-bold text-[#5A5A40]">
              <option>最近 7 天</option>
              <option>最近 30 天</option>
            </select>
          </div>
          
          <div className="h-[300px] flex items-end justify-between gap-4 px-4">
            {[45, 62, 58, 75, 90, 82, 95].map((height, tIdx) => (
              <div key={`trend-bar-${tIdx}`} className="flex-1 flex flex-col items-center gap-3 group">
                <div className="w-full relative">
                  <motion.div 
                    initial={{ height: 0 }}
                    animate={{ height: `${height}%` }}
                    className="w-full bg-[#5A5A40]/10 rounded-t-xl group-hover:bg-[#5A5A40]/20 transition-colors relative overflow-hidden"
                  >
                    <motion.div 
                      initial={{ height: 0 }}
                      animate={{ height: '100%' }}
                      transition={{ delay: 0.5 + tIdx * 0.1 }}
                      className="absolute bottom-0 left-0 right-0 bg-[#5A5A40] opacity-20"
                    />
                  </motion.div>
                  <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-[#1A1A1A] text-white text-[10px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity">
                    {Math.round(height * 1.5)}
                  </div>
                </div>
                <span className="text-[10px] font-bold text-[#5A5A40] opacity-40">04/{10-6+tIdx}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-[#5A5A40] p-8 rounded-[32px] text-white shadow-xl shadow-[#5A5A40]/20 flex flex-col justify-between relative overflow-hidden">
          <div className="relative z-10">
            <h3 className="text-xl font-serif font-bold mb-2">快速操作</h3>
            <p className="text-white/60 text-sm mb-8">即時處理您的核心業務流程。</p>
            
            <div className="space-y-4">
              <button className="w-full py-4 bg-white/10 hover:bg-white/20 rounded-2xl flex items-center justify-between px-6 transition-all group">
                <span className="font-bold text-sm">開始首次約單</span>
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </button>
              <button className="w-full py-4 bg-white/10 hover:bg-white/20 rounded-2xl flex items-center justify-between px-6 transition-all group">
                <span className="font-bold text-sm">查看今日發貨</span>
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </button>
              <button className="w-full py-4 bg-white/10 hover:bg-white/20 rounded-2xl flex items-center justify-between px-6 transition-all group">
                <span className="font-bold text-sm">庫存預警設定</span>
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </button>
            </div>
          </div>
          
          <div className="absolute -bottom-10 -right-10 w-40 h-40 bg-white/5 rounded-full blur-3xl"></div>
          <div className="absolute -top-10 -left-10 w-40 h-40 bg-white/5 rounded-full blur-3xl"></div>
        </div>
      </div>
    </div>
  );
}
