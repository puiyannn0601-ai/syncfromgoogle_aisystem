import React from 'react';
import { 
  FileText, 
  Search, 
  Filter, 
  Download, 
  Trash2, 
  Eye,
  ChevronLeft,
  ChevronRight,
  Settings,
  AlertTriangle,
  User,
  Star,
  X,
  AlertCircle,
  RefreshCw,
  Link as LinkIcon
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, formatDateForDisplay } from '../lib/utils';
import { getStableRecordKey } from '../App';
import { collection, getDocs, updateDoc, doc } from 'firebase/firestore';
import { db } from '../firebase';
import { detectAnomalies, Anomaly } from '../components/Monitor/utils';

interface InvoicesProps {
  records: any[];
  totalRecordsCount: number;
  currentPage: number;
  setCurrentPage: (page: number) => void;
  itemsPerPage: number;
  onDelete: (record: any) => void;
  onViewProfile: (record: any) => void;
  onExport: () => void;
  csNames?: string[];
  onUpdateRecord?: (id: string, updates: any) => Promise<void>;
  onRefresh?: () => Promise<void>;
  onLoadMore?: () => void;
  recordsLimit?: number;
  onBatchDelete?: (selectedIds: Set<string>) => Promise<void>;
  onBatchExport?: (selectedIds: Set<string>) => void;
  onOpenMapping?: () => void;
}

export default function Invoices({
  records,
  totalRecordsCount,
  currentPage,
  setCurrentPage,
  itemsPerPage,
  onDelete,
  onViewProfile,
  onExport,
  csNames = [],
  onUpdateRecord,
  onRefresh,
  onLoadMore,
  recordsLimit,
  onBatchDelete,
  onBatchExport,
  onOpenMapping
}: InvoicesProps) {
  const [selectedOrders, setSelectedOrders] = React.useState<Set<string>>(new Set());
  const [selectAll, setSelectAll] = React.useState(false);
  const [isFixing, setIsFixing] = React.useState(false);
  const [showAnomalyModal, setShowAnomalyModal] = React.useState(false);
  const [selectedAnomalies, setSelectedAnomalies] = React.useState<{ name: string, anomalies: Anomaly[] } | null>(null);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [searchType, setSearchType] = React.useState<'name' | 'orderId' | 'phone'>('name');

  const getDisplayRecords = () => {
    let filtered = records;
    if (searchQuery) {
      const lowerQuery = searchQuery.toLowerCase();
      if (searchType === 'name') {
        filtered = filtered.filter(r => r.name?.toLowerCase().includes(lowerQuery));
      } else if (searchType === 'orderId') {
        filtered = filtered.filter(r => r.orderId?.toLowerCase().includes(lowerQuery));
      } else if (searchType === 'phone') {
        filtered = filtered.filter(r => r.phone?.includes(searchQuery));
      }
    }
    return filtered;
  };

  const displayRecords = getDisplayRecords();

  const handleSelectOrder = (id: string) => {
    if (!id) return;
    const newSelected = new Set(selectedOrders);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedOrders(newSelected);
    setSelectAll(newSelected.size === displayRecords.length && displayRecords.length > 0);
  };

  const handleSelectAll = () => {
    if (selectAll) {
      setSelectedOrders(new Set());
    } else {
      const allIds = displayRecords.map(r => r.id).filter(id => !!id);
      setSelectedOrders(new Set(allIds));
    }
    setSelectAll(!selectAll);
  };

  const batchDelete = async () => {
    if (onBatchDelete) {
      await onBatchDelete(selectedOrders);
      setSelectedOrders(new Set());
      setSelectAll(false);
    }
  };

  const batchExport = () => {
    if (onBatchExport) {
      onBatchExport(selectedOrders);
    }
  };

  const handleDeleteFromList = async (record: any) => {
    onDelete(record);
  };

  const convertExcelSerialToDate = (serial: number): string => {
    if (typeof serial !== 'number' || serial < 40000 || serial > 60000) return String(serial);
    const date = new Date(Math.round((serial - 25569) * 86400 * 1000));
    return date.toISOString().split('T')[0];
  };

  const getFirstPendingShipDate = (record: any): string => {
    const total = parseInt(record.shipTotal || '1');
    for (let i = 1; i <= total; i++) {
      const status = record[`status${i}`] || record[`Status${i}`];
      if (status !== 'done') {
        const date = record[`shipDate${i}`] || record[`ShipDate${i}`];
        if (!date) return '待確認';
        return typeof date === 'number' ? convertExcelSerialToDate(date) : String(date);
      }
    }
    return '已完成';
  };

  const hasSpecialProduct = (record: any): boolean => {
    if (record.specialProduct || record.SpecialProduct) return true;
    // Check OrderProductSpecial1-20
    for (let i = 1; i <= 20; i++) {
      if (record[`OrderProductSpecial${i}`] === true) return true;
    }
    // Check shipment special fields
    return Object.keys(record).some(key => key.toLowerCase().includes('shipproductsspecial') && record[key] === true);
  };

  const batchFixDates = async () => {
    if (!window.confirm('確定要掃描並修復所有訂單的 Excel 序列號日期嗎？')) return;
    
    setIsFixing(true);
    try {
      const snapshot = await getDocs(collection(db, 'invoices'));
      let count = 0;
      
      for (const docSnap of snapshot.docs) {
        const data = docSnap.data();
        const updates: any = {};
        
        const fix = (val: any) => {
          if (typeof val === 'number' && val > 40000 && val < 60000) {
            return convertExcelSerialToDate(val);
          }
          return val;
        };

        const newOrderDate = fix(data.orderDate);
        if (newOrderDate !== data.orderDate) updates.orderDate = newOrderDate;
        
        for (let i = 1; i <= 10; i++) {
          const key = `shipDate${i}`;
          const newVal = fix(data[key]);
          if (newVal !== data[key]) updates[key] = newVal;
          
          const keyUpper = `ShipDate${i}`;
          const newValUpper = fix(data[keyUpper]);
          if (newValUpper !== data[keyUpper]) updates[keyUpper] = newValUpper;
        }

        if (Object.keys(updates).length > 0) {
          await updateDoc(docSnap.ref, updates);
          count++;
        }
      }
      alert(`修復完成！共更新了 ${count} 筆訂單。`);
    } catch (error: any) {
      console.error('Batch fix failed:', error);
      alert('修復失敗: ' + error.message);
    } finally {
      setIsFixing(false);
    }
  };
  return (
    <div className="p-8 space-y-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-serif font-bold text-[#1A1A1A]">發票列表 Invoices</h1>
          <p className="text-sm text-[#5A5A40] opacity-60 mt-1">查看及管理所有已入庫的訂單記錄。</p>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={batchFixDates}
            disabled={isFixing}
            className="flex items-center gap-2 px-6 py-3 bg-amber-50 text-amber-600 border border-amber-200 rounded-2xl font-bold text-sm hover:bg-amber-100 transition-all shadow-sm disabled:opacity-50"
          >
            {isFixing ? <div className="w-4 h-4 border-2 border-amber-600/30 border-t-amber-600 rounded-full animate-spin" /> : <Settings className="w-5 h-5" />}
            批量修復日期
          </button>
          <button 
            onClick={onExport}
            className="flex items-center gap-2 px-6 py-3 bg-emerald-600 text-white rounded-2xl font-bold text-sm hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-600/20"
          >
            <Download className="w-5 h-5" />
            導出 Excel
          </button>
        </div>
      </header>

      <div className="bg-white rounded-[32px] border border-[#E5E5E0] shadow-sm overflow-hidden">
        <div className="p-6 border-b border-[#E5E5E0] flex items-center gap-4 bg-[#FBFBFA]">
          <div className="flex items-center gap-2 bg-[#F5F5F0] rounded-xl px-3">
            <Search className="w-4 h-4 text-[#5A5A40] opacity-40" />
            <select
              value={searchType}
              onChange={(e) => setSearchType(e.target.value as any)}
              className="bg-transparent border-none text-xs font-bold text-[#5A5A40] focus:ring-0 py-3"
            >
              <option value="name">客戶姓名</option>
              <option value="orderId">訂單編號</option>
              <option value="phone">電話</option>
            </select>
            <div className="w-px h-4 bg-[#E5E5E0]" />
            <input 
              type="text" 
              placeholder={`搜尋${searchType === 'name' ? '客戶姓名' : searchType === 'orderId' ? '訂單編號' : '電話'}...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-64 bg-transparent border-none text-sm focus:ring-0 py-3"
            />
            {searchQuery && (
              <button 
                onClick={() => setSearchQuery('')}
                className="p-1 hover:bg-gray-200 rounded-full transition-colors"
              >
                <X className="w-3 h-3 text-[#5A5A40]" />
              </button>
            )}
          </div>
          <button 
            onClick={onRefresh}
            className="flex items-center gap-2 px-4 py-2 bg-white border border-[#E5E5E0] rounded-xl text-xs font-bold text-[#5A5A40] hover:bg-[#F5F5F0] transition-all"
          >
            <RefreshCw className="w-4 h-4" />
            刷新數據
          </button>
          <button 
            onClick={onOpenMapping}
            className="flex items-center gap-2 px-4 py-2 bg-purple-50 border border-purple-100 rounded-xl text-xs font-bold text-purple-600 hover:bg-purple-100 transition-all"
          >
            <LinkIcon className="w-4 h-4" />
            欄位映射配置
          </button>
          <button className="flex items-center gap-2 px-4 py-2 bg-white border border-[#E5E5E0] rounded-xl text-xs font-bold text-[#5A5A40] hover:bg-[#F5F5F0] transition-all">
            <Filter className="w-4 h-4" />
            篩選條件
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FBFBFA] border-b border-[#E5E5E0]">
                <th className="px-6 py-4 w-10">
                  <input
                    type="checkbox"
                    checked={selectAll}
                    onChange={handleSelectAll}
                    className="w-4 h-4 rounded border-gray-300 text-[#5A5A40] focus:ring-[#5A5A40]"
                  />
                </th>
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-40">狀態</th>
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-40">客戶資料</th>
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-40">訂單編號</th>
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-40">訂單日期</th>
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-40">第一次發貨日期</th>
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-40">總次數</th>
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-40">特別款</th>
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-40">異常</th>
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-40">備註</th>
                <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-40">CS</th>
                <th className="px-6 py-4 text-right text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-40">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E0]">
              {displayRecords.map((record, iIdx) => (
                <motion.tr 
                  key={getStableRecordKey(record)}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: iIdx * 0.05 }}
                  className={cn(
                    "group hover:bg-[#FBFBFA] transition-colors cursor-pointer",
                    selectedOrders.has(record.id) && "bg-[#F5F5F0]"
                  )}
                  onClick={() => onViewProfile(record)}
                >
                  <td className="px-6 py-4" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selectedOrders.has(record.id)}
                      onChange={() => handleSelectOrder(record.id)}
                      className="w-4 h-4 rounded border-gray-300 text-[#5A5A40] focus:ring-[#5A5A40]"
                    />
                  </td>
                  <td className="px-6 py-4">
                    <span className={cn(
                      "px-2 py-1 rounded-full text-[8px] font-bold uppercase tracking-wider",
                      record.status === 'done' ? "bg-emerald-100 text-emerald-600" : 
                      record.status === 'checked' ? "bg-yellow-100 text-yellow-600" : 
                      "bg-gray-100 text-gray-400"
                    )}>
                      {record.status || 'pending'}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col">
                      <span className="text-sm font-bold text-[#1A1A1A]">{record.name}</span>
                      <span className="text-[10px] text-[#5A5A40] opacity-60">{record.phone}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-xs font-mono text-[#5A5A40]">
                    {record.orderId || '-'}
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-[10px] font-bold text-[#5A5A40]">{formatDateForDisplay(record.orderDate) || '-'}</span>
                  </td>
                  <td className="px-6 py-4">
                    <span className={cn(
                      "text-[10px] font-bold",
                      getFirstPendingShipDate(record) === '已完成' ? "text-emerald-600" : "text-[#5A5A40]"
                    )}>
                      {getFirstPendingShipDate(record)}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-center">
                    <span className="text-[10px] font-bold text-[#5A5A40]">{record.shipTotal || 1}</span>
                  </td>
                  <td className="px-6 py-4 text-center">
                    {hasSpecialProduct(record) && (
                      <div className="flex justify-center">
                        <Star className="w-5 h-5 text-amber-500 fill-amber-500" />
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4 text-center">
                    {(() => {
                      const anomalies = detectAnomalies(record, records);
                      if (anomalies.length > 0) {
                        const hasError = anomalies.some(a => a.severity === 'error');
                        return (
                          <div className="flex justify-center">
                            <div className="relative group/anomaly">
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedAnomalies({ name: record.name, anomalies });
                                  setShowAnomalyModal(true);
                                }}
                                className={cn(
                                  "p-1.5 rounded-lg transition-all relative",
                                  hasError ? "bg-red-50 text-red-600 hover:bg-red-100" : "bg-amber-50 text-amber-600 hover:bg-amber-100"
                                )}
                              >
                                <AlertTriangle className="w-4 h-4" />
                                <span className="absolute -bottom-1 -right-1 w-4 h-4 bg-red-500 text-white text-[8px] font-bold rounded-full flex items-center justify-center border border-white">
                                  {anomalies.length}
                                </span>
                              </button>
                              
                              {/* Tooltip */}
                              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-48 p-3 bg-gray-900/95 text-white text-[10px] rounded-xl opacity-0 invisible group-hover/anomaly:opacity-100 group-hover/anomaly:visible transition-all z-50 shadow-xl backdrop-blur-sm">
                                <p className="font-bold mb-1 border-b border-white/10 pb-1">異常摘要 ({anomalies.length})</p>
                                <ul className="space-y-1">
                                  {anomalies.slice(0, 3).map((a, aIdx) => (
                                    <li key={`anomaly-tip-${record._uiKey || record.id || iIdx}-${a.code || aIdx}-${aIdx}`} className="flex gap-1">
                                      <span className="text-amber-400">•</span>
                                      <span className="truncate">{a.message}</span>
                                    </li>
                                  ))}
                                  {anomalies.length > 3 && (
                                    <li className="text-gray-400 italic">及其他 {anomalies.length - 3} 項...</li>
                                  )}
                                </ul>
                                <div className="absolute top-full left-1/2 -translate-x-1/2 border-8 border-transparent border-t-gray-900/95" />
                              </div>
                            </div>
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </td>
                  <td className="px-6 py-4">
                    <div className="max-w-[150px] truncate text-[10px] font-medium text-[#5A5A40] opacity-70" title={record.remarks || ''}>
                      {record.remarks || '-'}
                    </div>
                  </td>
                  <td className="px-6 py-4" onClick={(e) => e.stopPropagation()}>
                    <select 
                      value={record.csName || ''}
                      onChange={(e) => onUpdateRecord?.(record.id, { csName: e.target.value })}
                      className="bg-[#F5F5F0] border-none rounded-lg px-2 py-1 text-[10px] font-bold text-[#5A5A40] focus:ring-2 focus:ring-[#5A5A40]/10 outline-none"
                    >
                      <option value="">未指派</option>
                      {csNames.map((name, idx) => (
                        <option key={`${name}-${idx}`} value={name}>{name}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          onViewProfile(record);
                        }}
                        className="p-2 hover:bg-[#F5F5F0] rounded-lg text-[#5A5A40] transition-colors"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteFromList(record);
                        }}
                        className="p-2 hover:bg-red-50 rounded-lg text-red-600 transition-colors"
                        title="刪除訂單"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </motion.tr>
              ))}
              {displayRecords.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-8 py-20 text-center">
                    <div className="flex flex-col items-center gap-4 opacity-30">
                      <FileText className="w-12 h-12" />
                      <p className="font-serif text-xl">暫無記錄 No records found</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="p-6 border-t border-[#E5E5E0] flex items-center justify-between bg-[#FBFBFA]">
          <p className="text-xs text-[#5A5A40] font-medium">
            顯示第 <span className="font-bold">{(currentPage - 1) * itemsPerPage + 1}</span> 至 <span className="font-bold">{Math.min(currentPage * itemsPerPage, totalRecordsCount)}</span> 筆，共 <span className="font-bold">{totalRecordsCount}</span> 筆記錄
          </p>
          <div className="flex items-center gap-2">
            <button 
              onClick={() => setCurrentPage(Math.max(currentPage - 1, 1))}
              disabled={currentPage === 1}
              className="p-2 bg-white border border-[#E5E5E0] rounded-lg disabled:opacity-30 hover:bg-[#F5F5F0] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button 
              onClick={() => setCurrentPage(currentPage + 1)}
              disabled={currentPage * itemsPerPage >= totalRecordsCount}
              className="p-2 bg-white border border-[#E5E5E0] rounded-lg disabled:opacity-30 hover:bg-[#F5F5F0] transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {records.length >= (recordsLimit || 100) && (
          <div className="p-6 border-t border-[#E5E5E0] flex justify-center bg-[#FBFBFA]">
            <button
              onClick={onLoadMore}
              className="px-8 py-3 bg-[#5A5A40] text-white rounded-xl text-sm font-bold hover:bg-[#4A4A30] transition-all shadow-lg shadow-[#5A5A40]/20 flex items-center gap-2"
            >
              載入更多數據 (目前: {recordsLimit})
            </button>
          </div>
        )}
      </div>
      {/* Anomaly Modal */}
      <AnimatePresence>
        {showAnomalyModal && selectedAnomalies && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[40px] w-full max-w-lg overflow-hidden shadow-2xl"
            >
              <div className="px-8 py-6 border-b border-gray-100 flex justify-between items-center bg-white">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-red-50 rounded-2xl flex items-center justify-center">
                    <AlertTriangle className="w-6 h-6 text-red-600" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-serif font-bold text-gray-900">異常檢測報告</h2>
                    <p className="text-sm text-gray-400">{selectedAnomalies.name} 的訂單異常清單</p>
                  </div>
                </div>
                <button onClick={() => setShowAnomalyModal(false)} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                  <X className="w-6 h-6 text-gray-400" />
                </button>
              </div>

              <div className="p-8 max-h-[60vh] overflow-y-auto">
                <div className="space-y-4">
                  {selectedAnomalies.anomalies.map((anomaly, idx) => (
                    <div 
                      key={`anomaly-detail-${idx}`} 
                      className={cn(
                        "p-4 rounded-2xl border flex gap-4",
                        anomaly.severity === 'error' ? "bg-red-50 border-red-100" : "bg-amber-50 border-amber-100"
                      )}
                    >
                      <div className={cn(
                        "w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0",
                        anomaly.severity === 'error' ? "bg-red-100 text-red-600" : "bg-amber-100 text-amber-600"
                      )}>
                        <AlertCircle className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-[10px] font-bold uppercase tracking-widest opacity-60">{anomaly.code}</span>
                          <span className={cn(
                            "px-1.5 py-0.5 rounded text-[8px] font-bold uppercase",
                            anomaly.severity === 'error' ? "bg-red-200 text-red-700" : "bg-amber-200 text-amber-700"
                          )}>
                            {anomaly.severity === 'error' ? '嚴重錯誤' : '警告'}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-gray-900 leading-relaxed">
                          {anomaly.message}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="px-8 py-6 border-t border-gray-100 bg-gray-50 flex justify-end">
                <button 
                  onClick={() => setShowAnomalyModal(false)}
                  className="px-8 py-3 bg-[#5A5A40] text-white rounded-2xl font-bold hover:bg-[#4A4A30] transition-all"
                >
                  關閉
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Batch Action Bar */}
      <AnimatePresence>
        {selectedOrders.size > 0 && (
          <motion.div 
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            className="fixed bottom-8 left-1/2 -translate-x-1/2 bg-white shadow-2xl rounded-2xl p-4 flex items-center gap-6 border border-[#E5E5E0] z-[90] min-w-[400px]"
          >
            <div className="flex items-center gap-3 px-4 border-r border-[#E5E5E0]">
              <div className="w-8 h-8 bg-[#5A5A40] text-white rounded-full flex items-center justify-center text-xs font-bold">
                {selectedOrders.size}
              </div>
              <span className="text-sm font-bold text-[#1A1A1A]">已選取訂單</span>
            </div>
            
            <div className="flex items-center gap-2 flex-1">
              <button
                onClick={batchExport}
                className="flex items-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-600 rounded-xl text-xs font-bold hover:bg-emerald-100 transition-all"
              >
                <Download className="w-4 h-4" />
                批量導出
              </button>
              <button
                onClick={batchDelete}
                className="flex items-center gap-2 px-4 py-2 bg-red-50 text-red-600 rounded-xl text-xs font-bold hover:bg-red-100 transition-all"
              >
                <Trash2 className="w-4 h-4" />
                批量刪除
              </button>
            </div>

            <button
              onClick={() => {
                setSelectedOrders(new Set());
                setSelectAll(false);
              }}
              className="p-2 hover:bg-gray-100 rounded-xl transition-colors"
            >
              <X className="w-5 h-5 text-gray-400" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
