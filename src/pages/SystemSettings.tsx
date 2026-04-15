import React, { useState, useEffect } from 'react';
import { 
  Settings, 
  Pencil, 
  Check, 
  Trash2, 
  Shield, 
  Users,
  Database,
  RefreshCw,
  LogOut,
  Key,
  CheckCircle,
  AlertCircle,
  Loader2,
  Download
} from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '../lib/utils';
import { collection, query, where, getDocs, updateDoc, doc } from 'firebase/firestore';
import { db } from '../firebase';
import * as XLSX from 'xlsx';

const generateFullHeaders = (): string[] => {
  const headers: string[] = [];
  
  // 1. 基本資料 (11 欄)
  headers.push(
    'Name', 'CountryCode', 'Phone', 'AllowCampaign', 'AllowSMS',
    'Attribute1', 'Attribute2', 'Channel', 'Address', 'OrderID', 'OrderDate'
  );
  
  // 2. 訂單產品內容 (20 × 3 = 60 欄)
  for (let i = 1; i <= 20; i++) {
    headers.push(`OrderProductName${i}`, `OrderProductQTY${i}`, `OrderProductUnit${i}`);
  }
  
  // 3. 贈品與備註 (4 欄)
  headers.push('GiftList', 'GiftDelivery', 'ShipTotal', 'Remarks');
  
  // 4. 發貨階段 (10 次發貨)
  for (let stage = 1; stage <= 10; stage++) {
    // 發貨基本資料 (6 欄) - 使用 cs{stage}，無 sfnumber
    headers.push(
      `shipDate${stage}`, `shipMethod${stage}`, `shipLocation${stage}`,
      `shipRemaining${stage}`, `status${stage}`, `cs${stage}`
    );
    // 發貨產品清單 (20 × 3 = 60 欄)
    for (let product = 1; product <= 20; product++) {
      headers.push(
        `${stage}shipproducts${product}`,
        `${stage}shipproductsqty${product}`,
        `${stage}shipproductsunit${product}`
      );
    }
  }
  
  console.log(`✅ 生成模板欄位，共 ${headers.length} 欄`);
  return headers;
};

const TEMPLATE_HEADERS = generateFullHeaders();

interface SystemSettingsProps {
  memoView: 'active' | 'history';
  setMemoView: (view: 'active' | 'history') => void;
  handleCreateMemo: (e: React.FormEvent) => void;
  newMemo: { text: string, csName: string };
  setNewMemo: (memo: { text: string, csName: string }) => void;
  csNames: string[];
  memos: any[];
  toggleMemoStatus: (memo: any) => void;
  deleteMemo: (id: string) => void;
  userProfile: any;
  view: string;
  setView: (view: any) => void;
  adminTab: 'users' | 'stats';
  setAdminTab: (tab: 'users' | 'stats') => void;
  handleLogout: () => void;
  apiStatus: 'checking' | 'ready' | 'invalid' | 'missing' | 'quota_exceeded' | 'error';
  apiErrorMessage: string;
  checkApiKey: (manualKey?: string) => Promise<void>;
  handleOpenKeySelector: () => void;
}

export default function SystemSettings({
  memoView,
  setMemoView,
  handleCreateMemo,
  newMemo,
  setNewMemo,
  csNames,
  memos,
  toggleMemoStatus,
  deleteMemo,
  userProfile,
  view,
  setView,
  adminTab,
  setAdminTab,
  handleLogout,
  apiStatus,
  apiErrorMessage,
  checkApiKey,
  handleOpenKeySelector
}: SystemSettingsProps) {
  const [manualKey, setManualKey] = useState('');
  const [showManualInput, setShowManualInput] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('n1n_api_key') || localStorage.getItem('manual_n1n_api_key');
    if (saved) {
      setManualKey(saved);
      setShowManualInput(true);
    }
  }, []);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (manualKey.trim()) {
      checkApiKey(manualKey.trim());
    }
  };

  const statusConfig = {
    checking: { icon: <Loader2 className="w-5 h-5 animate-spin" />, text: '驗證中...', color: 'text-gray-500' },
    ready: { icon: <CheckCircle className="w-5 h-5" />, text: 'API Key 有效', color: 'text-green-600' },
    invalid: { icon: <AlertCircle className="w-5 h-5" />, text: 'API Key 無效', color: 'text-red-600' },
    missing: { icon: <AlertCircle className="w-5 h-5" />, text: '未設定 API Key', color: 'text-amber-600' },
    quota_exceeded: { icon: <AlertCircle className="w-5 h-5" />, text: 'API 配額已用盡', color: 'text-orange-600' },
    error: { icon: <AlertCircle className="w-5 h-5" />, text: '驗證出錯', color: 'text-red-600' }
  };

  const downloadDatabaseTemplate = () => {
    // 創建只有標題列的工作表
    const ws = XLSX.utils.json_to_sheet([]);
    XLSX.utils.sheet_add_aoa(ws, [TEMPLATE_HEADERS]);
    
    // 設定欄寬
    ws['!cols'] = TEMPLATE_HEADERS.map(() => ({ wch: 15 }));
    
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Database_Template');
    
    XLSX.writeFile(wb, `Database_Template_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  return (
    <div className="p-8 space-y-8">
      <header>
        <h1 className="text-3xl font-serif font-bold text-[#1A1A1A]">系統設定 System Settings</h1>
        <p className="text-sm text-[#5A5A40] opacity-60 mt-1">管理個人備忘錄及系統管理員工具。</p>
      </header>

      {/* API Key 設定區塊 */}
      <div className="bg-white rounded-[32px] p-8 shadow-sm border border-[#E5E5E0]">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#5A5A40]/10 rounded-xl">
              <Key className="w-5 h-5 text-[#5A5A40]" />
            </div>
            <h3 className="text-lg font-bold text-[#1A1A1A]">n1n.ai API 設定</h3>
          </div>
          <button
            onClick={() => checkApiKey()}
            className="p-2 text-[#5A5A40] opacity-40 hover:opacity-100 hover:bg-[#F5F5F0] rounded-xl transition-all"
            title="重新驗證"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
        
        <div className="flex flex-col gap-4 p-6 bg-[#F5F5F0] rounded-2xl border border-[#E5E5E0]/50">
          <div className="flex items-center gap-4">
            <div className={cn("p-3 rounded-xl bg-white shadow-sm", statusConfig[apiStatus].color)}>
              {statusConfig[apiStatus].icon}
            </div>
            <div className="flex-1">
              <p className={cn("font-bold", statusConfig[apiStatus].color)}>
                {statusConfig[apiStatus].text}
              </p>
              {apiErrorMessage && (
                <p className="text-xs text-[#5A5A40] opacity-60 mt-1">{apiErrorMessage}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-3">
              {apiStatus === 'missing' && (
                <button
                  onClick={handleOpenKeySelector}
                  className="flex items-center gap-2 px-6 py-3 bg-[#5A5A40] text-white rounded-xl font-bold hover:bg-[#4A4A30] transition-all shadow-lg shadow-[#5A5A40]/20"
                >
                  <Key className="w-4 h-4" />
                  選擇 API Key (AI Studio)
                </button>
              )}
              <button
                onClick={() => setShowManualInput(!showManualInput)}
                className="flex items-center gap-2 px-6 py-3 bg-white text-[#5A5A40] border border-[#E5E5E0] rounded-xl font-bold hover:bg-[#F5F5F0] transition-all"
              >
                {showManualInput ? '隱藏手動輸入' : '手動輸入 Key'}
              </button>
              {localStorage.getItem('n1n_api_key') && (
                <button
                  onClick={() => {
                    localStorage.removeItem('n1n_api_key');
                    checkApiKey();
                  }}
                  className="flex items-center gap-2 px-6 py-3 bg-red-50 text-red-600 border border-red-100 rounded-xl font-bold hover:bg-red-100 transition-all"
                >
                  <Trash2 className="w-4 h-4" />
                  清除已儲存的 API Key
                </button>
              )}
            </div>
          </div>

          {showManualInput && (
            <motion.form 
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              onSubmit={handleManualSubmit}
              className="p-6 bg-white rounded-2xl border border-[#E5E5E0] space-y-4"
            >
              <div>
                <label className="block text-sm font-bold text-[#1A1A1A] mb-2">手動輸入 n1n.ai API Key</label>
                <input
                  type="password"
                  value={manualKey}
                  onChange={(e) => setManualKey(e.target.value)}
                  placeholder="在此貼上您的 API Key..."
                  className="w-full px-4 py-3 bg-[#F5F5F0] border border-[#E5E5E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#5A5A40]/20 transition-all"
                />
              </div>
              <button
                type="submit"
                disabled={apiStatus === 'checking' || !manualKey.trim()}
                className="w-full py-3 bg-[#5A5A40] text-white rounded-xl font-bold hover:bg-[#4A4A30] disabled:opacity-50 transition-all"
              >
                {apiStatus === 'checking' ? '驗證中...' : '驗證並儲存'}
              </button>
              <p className="text-[10px] text-[#5A5A40] opacity-40 text-center italic">
                * 手動輸入的 Key 將儲存在您的瀏覽器本地快取中。
              </p>
            </motion.form>
          )}
        </div>
        
        <p className="text-xs text-[#5A5A40] opacity-40 mt-4 italic">
          💡 API Key 用於 AI 識別發票內容。如果沒有設定，上載發票功能將無法使用。
        </p>
      </div>

      <div className="grid grid-cols-1 gap-8">
        {/* Admin Tools */}
        {userProfile?.role === 'admin' && (
          <div className="bg-white rounded-[32px] p-8 shadow-sm border border-[#E5E5E0] flex flex-col">
            <div className="flex items-center justify-between mb-8">
              <h2 className="text-xl font-serif font-bold flex items-center gap-3">
                <Shield className="w-6 h-6 text-[#5A5A40]" />
                Admin Tools
              </h2>
              <div className="flex items-center gap-2 bg-[#F5F5F0] p-1 rounded-xl">
                <button 
                  onClick={() => setAdminTab('users')}
                  className={cn(
                    "px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all",
                    adminTab === 'users' ? "bg-white shadow-sm text-[#1A1A1A]" : "text-[#5A5A40] opacity-50"
                  )}
                >
                  Users
                </button>
                <button 
                  onClick={() => setAdminTab('stats')}
                  className={cn(
                    "px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all",
                    adminTab === 'stats' ? "bg-white shadow-sm text-[#1A1A1A]" : "text-[#5A5A40] opacity-50"
                  )}
                >
                  Stats
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-6">
              <div className="p-6 bg-[#F5F5F0] rounded-3xl space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-widest text-[#5A5A40] opacity-60">Quick Actions</h4>
                <div className="grid grid-cols-1 gap-3">
                  <button 
                    onClick={downloadDatabaseTemplate}
                    className="w-full py-4 bg-white rounded-2xl text-sm font-bold text-blue-600 hover:bg-blue-50 transition-all flex items-center justify-center gap-2 border border-blue-200"
                  >
                    <Download className="w-4 h-4" />
                    Download Database Template
                  </button>
                  <button 
                    onClick={async () => {
                      if (!window.confirm('確定要執行備忘錄數據遷移嗎？這將為舊的已完成備忘錄補全完成時間。')) return;
                      try {
                        const q = query(collection(db, 'memos'), where('status', '==', 'done'));
                        const snap = await getDocs(q);
                        let count = 0;
                        for (const d of snap.docs) {
                          const data = d.data();
                          if (!data.completedAt) {
                            await updateDoc(doc(db, 'memos', d.id), {
                              completedAt: data.doneAt || data.updatedAt || data.createdAt,
                              completedBy: data.doneBy || data.updatedBy || data.createdBy || 'system'
                            });
                            count++;
                          }
                        }
                        alert(`遷移完成！共更新 ${count} 條數據。`);
                      } catch (err) {
                        console.error('Migration failed:', err);
                        alert('遷移失敗，請查看控制台。');
                      }
                    }}
                    className="w-full py-4 bg-white rounded-2xl text-sm font-bold text-amber-600 hover:bg-amber-50 transition-all flex items-center justify-center gap-2 border border-amber-200"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Migrate Memo Data (Backfill)
                  </button>
                  <button 
                    onClick={() => setView('admin')}
                    className="w-full py-4 bg-white rounded-2xl text-sm font-bold text-[#5A5A40] hover:bg-gray-50 transition-all flex items-center justify-center gap-2 border border-[#E5E5E0]"
                  >
                    <Users className="w-4 h-4" />
                    Manage User Permissions
                  </button>
                  <button 
                    onClick={() => setView('waybillTemplate')}
                    className="w-full py-4 bg-white rounded-2xl text-sm font-bold text-[#5A5A40] hover:bg-gray-50 transition-all flex items-center justify-center gap-2 border border-[#E5E5E0]"
                  >
                    <Database className="w-4 h-4" />
                    Edit Waybill Template
                  </button>
                  <button 
                    onClick={() => setView('audit')}
                    className="w-full py-4 bg-white rounded-2xl text-sm font-bold text-[#5A5A40] hover:bg-gray-50 transition-all flex items-center justify-center gap-2 border border-[#E5E5E0]"
                  >
                    <RefreshCw className="w-4 h-4" />
                    View Audit Logs
                  </button>
                </div>
              </div>

              <div className="p-6 bg-red-50 rounded-3xl space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-widest text-red-600 opacity-60">Danger Zone</h4>
                <button 
                  onClick={handleLogout}
                  className="w-full py-4 bg-red-600 text-white rounded-2xl text-sm font-bold hover:bg-red-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-red-200"
                >
                  <LogOut className="w-4 h-4" />
                  Logout from System
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
