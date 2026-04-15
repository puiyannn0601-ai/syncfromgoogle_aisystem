import React from 'react';
import { NavLink } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Calendar, 
  Rocket, 
  Activity, 
  Settings,
  LogOut,
  User as UserIcon,
  FileText,
  Layout,
  Shield,
  History,
  AlertTriangle
} from 'lucide-react';
import { cn } from '../lib/utils';

const navItems = [
  { path: '/dashboard', label: '儀表板 Dashboard', icon: LayoutDashboard },
  { path: '/upload', label: '首次約單 Upload', icon: Rocket },
  { path: '/monitoring', label: '監控中心 Monitor', icon: Activity },
  { path: '/invoices', label: '發票列表 Invoices', icon: FileText },
  { path: '/calendar', label: '智能日曆 Calendar', icon: Calendar },
  { path: '/waybill', label: '運單模板 Waybill', icon: Layout },
  { path: '/admin', label: '用戶管理 Admin', icon: Shield },
  { path: '/history', label: '上載歷史 History', icon: History },
  { path: '/issues', label: '問題日誌 Issues', icon: AlertTriangle },
  { path: '/settings', label: '系統設定 Settings', icon: Settings },
];

interface SidebarProps {
  user: any;
  onLogout: () => void;
}

export default function Sidebar({ user, onLogout }: SidebarProps) {
  return (
    <div className="w-64 bg-[#5A5A40] text-white flex flex-col h-screen shrink-0 shadow-xl">
      <div className="p-8 border-b border-white/10">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center">
            <Rocket className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-xl font-serif font-bold tracking-tight">Invoice Master</h1>
        </div>
        <p className="text-[10px] uppercase tracking-[0.3em] text-white/40 font-bold">Management System</p>
      </div>

      <nav className="flex-1 p-4 space-y-2 overflow-y-auto custom-scrollbar">
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-3 px-4 py-3.5 rounded-2xl transition-all duration-200 group",
                isActive 
                  ? "bg-white text-[#5A5A40] shadow-lg shadow-black/10 font-bold" 
                  : "text-white/70 hover:bg-white/10 hover:text-white"
              )
            }
          >
            <item.icon className={cn(
              "w-5 h-5 transition-transform duration-200 group-hover:scale-110",
              "group-[.active]:text-[#5A5A40]"
            )} />
            <span className="text-sm">{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="p-4 mt-auto border-t border-white/10 bg-black/5">
        <div className="flex items-center gap-3 p-3 rounded-2xl bg-white/5 mb-3">
          <div className="relative">
            <img 
              src={user?.photoURL || ''} 
              alt="" 
              className="w-10 h-10 rounded-full border-2 border-white/20" 
            />
            <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-500 border-2 border-[#5A5A40] rounded-full"></div>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold truncate">{user?.displayName}</p>
            <p className="text-[10px] text-white/40 truncate uppercase tracking-wider">Active Session</p>
          </div>
        </div>
        
        <button 
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-white/60 hover:bg-red-500/10 hover:text-red-400 transition-all duration-200 group"
        >
          <LogOut className="w-5 h-5 transition-transform group-hover:-translate-x-1" />
          <span className="text-sm font-bold">登出系統</span>
        </button>
      </div>
    </div>
  );
}
