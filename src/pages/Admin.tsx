import React from 'react';
import { 
  Users, 
  UserPlus, 
  Shield, 
  Trash2, 
  Mail,
  CheckCircle2,
  XCircle
} from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '../lib/utils';

interface AdminProps {
  allowedUsers: string[];
  onAddUser: () => void;
  onRemoveUser: (email: string) => void;
  currentUserEmail: string;
}

export default function Admin({
  allowedUsers,
  onAddUser,
  onRemoveUser,
  currentUserEmail
}: AdminProps) {
  return (
    <div className="p-8 space-y-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-serif font-bold text-[#1A1A1A]">用戶管理 Admin Panel</h1>
          <p className="text-sm text-[#5A5A40] opacity-60 mt-1">管理系統訪問權限及授權用戶名單。</p>
        </div>
        <button 
          onClick={onAddUser}
          className="flex items-center gap-2 px-6 py-3 bg-[#5A5A40] text-white rounded-2xl font-bold text-sm hover:bg-[#4A4A30] transition-all shadow-lg shadow-[#5A5A40]/20"
        >
          <UserPlus className="w-5 h-5" />
          新增授權用戶
        </button>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-[32px] border border-[#E5E5E0] shadow-sm overflow-hidden">
            <div className="p-6 border-b border-[#E5E5E0] bg-[#FBFBFA] flex items-center gap-3">
              <Users className="w-5 h-5 text-[#5A5A40]" />
              <h2 className="text-lg font-serif font-bold">授權用戶列表</h2>
            </div>
            <div className="divide-y divide-[#E5E5E0]">
              {allowedUsers.map((email, i) => (
                <div key={`${email}-${i}`} className="p-6 flex items-center justify-between group hover:bg-[#FBFBFA] transition-colors">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-[#F5F5F0] rounded-xl flex items-center justify-center">
                      <Mail className="w-5 h-5 text-[#5A5A40]" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#1A1A1A]">{email}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-600 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          已授權
                        </span>
                        {email === currentUserEmail && (
                          <span className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-40">
                            (目前帳號)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <button 
                    onClick={() => onRemoveUser(email)}
                    disabled={email === currentUserEmail}
                    className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors opacity-0 group-hover:opacity-100 disabled:hidden"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-[#5A5A40] p-8 rounded-[32px] text-white shadow-xl shadow-[#5A5A40]/20">
            <Shield className="w-10 h-10 mb-6 opacity-40" />
            <h3 className="text-xl font-serif font-bold mb-2">安全說明</h3>
            <p className="text-white/60 text-sm leading-relaxed">
              只有在授權名單中的電子郵件地址才能登入此系統。新增用戶後，他們可以使用 Google 帳號直接登入。
            </p>
            <div className="mt-8 p-4 bg-white/10 rounded-2xl border border-white/10">
              <p className="text-[10px] font-bold uppercase tracking-widest opacity-40 mb-2">系統狀態</p>
              <div className="flex items-center gap-2 text-emerald-400">
                <div className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse"></div>
                <span className="text-xs font-bold">權限驗證已啟用</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
