import React from 'react';
import { Eye, Edit3, Download, RefreshCw, Search, Filter, ChevronUp, ChevronDown, CheckCircle2, AlertCircle, Trash2, Plus, ArrowRight, Zap, Save, List, FileSpreadsheet, Database, Settings, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../../lib/utils';
import { getStableRecordKey } from '../../App';
import { getFirstShipmentDate } from '../../utils/shipmentDate';

interface Step3EditablePreviewProps {
  mergedData: any[];
  editedMergedData: any[];
  setEditedMergedData: (data: any[]) => void;
  handleSyncToDatabase: () => void;
  isSyncing: boolean;
  isMerging?: boolean;
  applyAutoAbbreviation: () => void;
  abbrevRules: any[];
  abbrevTargetCols: string[];
  setAbbrevTargetCols: (cols: string[] | ((prev: string[]) => string[])) => void;
  mergerExportColumns: string[];
  setShowAbbreviationModal: (val: boolean) => void;
  handleEditOrder: (order: any) => void;
  handleDeleteOrder: (orderId: string) => void;
  handleCreateNewOrder: () => void;
  exportToExcel: (data: any[], fileName: string) => void;
  formatDateForDisplay: (date: any) => string;
  showAbbrevPreview: boolean;
  setShowAbbrevPreview: (val: boolean) => void;
  pendingAbbrevChanges: any[];
  selectedAbbrevChanges: Set<number>;
  setSelectedAbbrevChanges: (val: Set<number> | ((prev: Set<number>) => Set<number>)) => void;
  confirmAbbreviation: (applyAll?: boolean) => Promise<void>;
  resetToOriginalMerged: () => Promise<void>;
}

export const Step3EditablePreview: React.FC<Step3EditablePreviewProps> = ({
  mergedData,
  editedMergedData,
  setEditedMergedData,
  handleSyncToDatabase,
  resetToOriginalMerged,
  isSyncing,
  isMerging,
  applyAutoAbbreviation,
  abbrevRules,
  abbrevTargetCols,
  setAbbrevTargetCols,
  mergerExportColumns,
  setShowAbbreviationModal,
  handleEditOrder,
  handleDeleteOrder,
  handleCreateNewOrder,
  exportToExcel,
  formatDateForDisplay,
  showAbbrevPreview,
  setShowAbbrevPreview,
  pendingAbbrevChanges,
  selectedAbbrevChanges,
  setSelectedAbbrevChanges,
  confirmAbbreviation
}) => {
  const [searchTerm, setSearchTerm] = React.useState('');
  const [filterType, setFilterType] = React.useState<'all' | 'sf' | 'store' | 'manual'>('all');

  const filteredData = React.useMemo(() => {
    const data = editedMergedData.filter(item => {
      const matchesSearch = !searchTerm || 
        String(item.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        String(item.phone || '').includes(searchTerm) ||
        String(item.orderId || '').toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesFilter = 
        filterType === 'all' ||
        (filterType === 'sf' && String(item.channel || '').toLowerCase().includes('sf')) ||
        (filterType === 'store' && String(item.channel || '').toLowerCase().includes('store')) ||
        (filterType === 'manual' && item.channel === 'manual');

      return matchesSearch && matchesFilter;
    });

    // DIAGNOSTIC: Check for duplicate keys
    const keys = data.map(item => getStableRecordKey(item));
    const duplicates = keys.filter((key, index) => keys.indexOf(key) !== index);
    if (duplicates.length > 0) {
      console.warn('[Step3EditablePreview] Duplicate keys detected:', duplicates);
      const duplicateItems = data.filter(item => duplicates.includes(getStableRecordKey(item)));
      console.warn('[Step3EditablePreview] Duplicate items sample:', duplicateItems.slice(0, 4).map(i => ({
        id: i.id,
        orderId: i.orderId,
        _uiKey: i._uiKey,
        __original_index: i.__original_index,
        name: i.name,
        phone: i.phone
      })));
    }

    return data;
  }, [editedMergedData, searchTerm, filterType]);

  if (isMerging) {
    return (
      <div className="p-20 text-center space-y-4">
        <Loader2 className="w-12 h-12 text-[#5A5A40] animate-spin mx-auto" />
        <p className="text-[#5A5A40] font-medium">正在合併訂單數據，請稍候... (Merging data...)</p>
      </div>
    );
  }

  return (
    <div className="p-8 space-y-8">
      <div className="bg-white rounded-[32px] p-8 shadow-sm border border-[#E5E5E0]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-8">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center">
              <Eye className="w-5 h-5 text-emerald-600" />
            </div>
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-600 opacity-50 mb-1">Preview & Refine</span>
              <h2 className="text-xl font-serif">Step 3: Editable Preview</h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 bg-[#F5F5F0] rounded-2xl px-4 py-2 border border-black/5">
              <div className="flex items-center gap-1.5 px-3 py-1 bg-white rounded-lg shadow-sm">
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-[10px] font-bold text-[#5A5A40]">{abbrevRules.length} Rules</span>
              </div>
              <button 
                onClick={applyAutoAbbreviation}
                disabled={abbrevRules.length === 0}
                className="flex items-center gap-2 px-4 py-1.5 bg-[#5A5A40] text-white rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-[#4A4A30] transition-all disabled:opacity-50"
              >
                <Zap className="w-3 h-3" />
                Auto Abbreviate
              </button>
              <div className="px-3 py-1 bg-white/50 rounded-lg border border-black/5">
                <span className="text-[9px] font-bold text-[#5A5A40] opacity-60">
                  已選取 {abbrevTargetCols.length} 個欄位
                </span>
              </div>
              <button 
                onClick={() => setShowAbbreviationModal(true)}
                className="p-1.5 text-[#5A5A40] hover:bg-white rounded-lg transition-colors"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>

            <button 
              onClick={resetToOriginalMerged}
              className="flex items-center gap-2 px-6 py-3 bg-white border border-[#E5E5E0] text-[#5A5A40] rounded-2xl text-xs font-bold uppercase tracking-widest hover:bg-[#F5F5F0] transition-all"
            >
              <RefreshCw className="w-4 h-4" />
              Reset to Original
            </button>

            <button 
              onClick={handleSyncToDatabase}
              disabled={isSyncing || editedMergedData.length === 0}
              className={cn(
                "flex items-center gap-2 px-6 py-3 bg-emerald-600 text-white rounded-2xl text-xs font-bold uppercase tracking-widest hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-600/20",
                isSyncing && "opacity-50 cursor-not-allowed"
              )}
            >
              {isSyncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
              Sync to Database
            </button>
          </div>
        </div>

        {/* 目標欄位選擇器 */}
        <div className="mb-8 p-6 bg-[#F5F5F0]/50 rounded-[24px] border border-[#E5E5E0]">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <List className="w-4 h-4 text-[#5A5A40]" />
              <h4 className="text-sm font-bold text-[#1A1A1A]">📋 選擇要套用縮寫的欄位 (Select Target Columns)</h4>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  const allCols = mergerExportColumns.filter(col => {
                    const lower = col.toLowerCase();
                    return lower.includes('product') ||
                           lower.includes('產品') ||
                           lower.includes('商品') ||
                           lower.includes('shipproducts') ||
                           lower.includes('variant') ||
                           lower.includes('sku') ||
                           lower.includes('品名') ||
                           lower.includes('項') ||
                           lower.includes('qty') ||
                           lower.includes('數量');
                  });
                  setAbbrevTargetCols(allCols);
                }}
                className="text-[10px] px-3 py-1.5 bg-blue-500 text-white rounded-lg font-bold hover:bg-blue-600 transition-colors"
              >
                全選產品欄位
              </button>
              <button
                onClick={() => setAbbrevTargetCols([])}
                className="text-[10px] px-3 py-1.5 bg-white border border-[#E5E5E0] text-[#5A5A40] rounded-lg font-bold hover:bg-[#F5F5F0] transition-colors"
              >
                全部清除
              </button>
            </div>
          </div>
          
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 max-h-48 overflow-y-auto p-1">
            {mergerExportColumns.map((col, idx) => (
              <label key={`${col}-${idx}`} className="flex items-center gap-2 p-2 bg-white rounded-xl border border-[#E5E5E0] hover:border-emerald-200 transition-all cursor-pointer group">
                <input
                  type="checkbox"
                  checked={abbrevTargetCols.includes(col)}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setAbbrevTargetCols(prev => [...prev, col]);
                    } else {
                      setAbbrevTargetCols(prev => prev.filter(c => c !== col));
                    }
                  }}
                  className="w-4 h-4 rounded border-[#E5E5E0] text-emerald-600 focus:ring-emerald-500/20"
                />
                <span className="text-[11px] font-medium text-[#5A5A40] truncate group-hover:text-emerald-700">{col}</span>
              </label>
            ))}
          </div>
          
          {abbrevTargetCols.length === 0 && (
            <div className="flex items-center gap-2 mt-4 text-red-500">
              <AlertCircle className="w-3.5 h-3.5" />
              <p className="text-[10px] font-bold">
                ⚠️ 請至少選擇一個欄位，否則縮寫規則無法套用
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-col md:flex-row gap-4 mb-6">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5A5A40] opacity-40" />
            <input 
              type="text"
              placeholder="Search by name, phone or order ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-[#F5F5F0] border-none rounded-2xl pl-12 pr-4 py-3 text-sm focus:ring-2 focus:ring-[#5A5A40]/20 transition-all"
            />
          </div>
          <div className="flex items-center gap-2 bg-[#F5F5F0] p-1.5 rounded-2xl">
            {(['all', 'sf', 'store', 'manual'] as const).map((type) => (
              <button
                key={type}
                onClick={() => setFilterType(type)}
                className={cn(
                  "px-4 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all",
                  filterType === type ? "bg-white text-[#5A5A40] shadow-sm" : "text-[#5A5A40] opacity-40 hover:opacity-100"
                )}
              >
                {type}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto -mx-8 px-8">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-[#E5E5E0]">
                <th className="text-left py-4 px-4 text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-40">Status</th>
                <th className="text-left py-4 px-4 text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-40">Customer</th>
                <th className="text-left py-4 px-4 text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-40">Order Info</th>
                <th className="text-left py-4 px-4 text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-40">Products</th>
                <th className="text-left py-4 px-4 text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-40">Shipment 1</th>
                <th className="text-right py-4 px-4 text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-40">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5F5F0]">
              {filteredData.map((item, idx) => (
                <tr key={getStableRecordKey(item)} className="group hover:bg-[#F5F5F0]/30 transition-colors">
                  <td className="py-4 px-4">
                    <div className={cn(
                      "w-2 h-2 rounded-full",
                      item.isDuplicate ? "bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.5)]" : "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"
                    )} />
                  </td>
                  <td className="py-4 px-4">
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-[#1A1A1A]">{item.name}</p>
                      <p className="text-[10px] text-[#5A5A40] opacity-60">{item.phone}</p>
                    </div>
                  </td>
                  <td className="py-4 px-4">
                    <div className="space-y-0.5">
                      <p className="text-[10px] font-bold text-[#5A5A40]">{item.orderId}</p>
                      <p className="text-[10px] text-[#5A5A40] opacity-60">{formatDateForDisplay(item.orderDate)}</p>
                    </div>
                  </td>
                  <td className="py-4 px-4">
                    <div className="max-w-[200px]">
                      <p className="text-[10px] text-[#5A5A40] line-clamp-2 leading-relaxed">
                        {[1,2,3].map(i => item[`orderProductName${i}`] ? (
                          <span key={`prod-${getStableRecordKey(item)}-${i}`}>
                            {`${item[`orderProductName${i}`]} x${item[`orderProductQTY${i}`]}`}
                            {i < 3 && item[`orderProductName${i+1}`] ? ', ' : ''}
                          </span>
                        ) : null).filter(Boolean)}
                      </p>
                    </div>
                  </td>
                  <td className="py-4 px-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 bg-blue-50 text-blue-600 rounded text-[9px] font-bold uppercase">
                          {item.shipMethod1 || 'Pending'}
                        </span>
                        <span className="text-[10px] text-[#5A5A40] font-medium">
                          {formatDateForDisplay(getFirstShipmentDate(item))}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="py-4 px-4">
                    <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button 
                        onClick={() => handleEditOrder(item)}
                        className="p-2 text-[#5A5A40] hover:bg-white rounded-xl shadow-sm transition-all"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => handleDeleteOrder(item.id)}
                        className="p-2 text-red-500 hover:bg-red-50 rounded-xl transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Abbreviation Preview Modal */}
      <AnimatePresence>
        {showAbbrevPreview && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white rounded-[32px] shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-black/5"
            >
              {/* Header */}
              <div className="p-8 border-b border-[#F5F5F0] flex items-center justify-between bg-[#FDFDFB]">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-emerald-50 rounded-2xl flex items-center justify-center">
                    <Zap className="w-6 h-6 text-emerald-600" />
                  </div>
                  <div>
                    <h3 className="text-xl font-serif text-[#1A1A1A]">縮寫規則預覽 (Abbreviation Preview)</h3>
                    <p className="text-sm text-[#5A5A40] opacity-60">
                      共發現 {pendingAbbrevChanges.length} 處可套用縮寫。請確認修改內容。
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowAbbrevPreview(false)}
                  className="p-2 hover:bg-[#F5F5F0] rounded-xl transition-colors"
                >
                  <ChevronDown className="w-6 h-6 text-[#5A5A40]" />
                </button>
              </div>

              {/* Content */}
              <div className="flex-1 overflow-y-auto p-8">
                <div className="bg-[#F5F5F0]/50 rounded-2xl border border-[#E5E5E0] overflow-hidden">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="bg-white/50 border-b border-[#E5E5E0]">
                        <th className="p-4 text-left">
                          <input
                            type="checkbox"
                            checked={selectedAbbrevChanges.size === pendingAbbrevChanges.length}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedAbbrevChanges(new Set(pendingAbbrevChanges.map((_, i) => i)));
                              } else {
                                setSelectedAbbrevChanges(new Set());
                              }
                            }}
                            className="w-4 h-4 rounded border-[#E5E5E0] text-emerald-600 focus:ring-emerald-500/20"
                          />
                        </th>
                        <th className="p-4 text-left text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-40">Row</th>
                        <th className="p-4 text-left text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-40">Field</th>
                        <th className="p-4 text-left text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-40">Original</th>
                        <th className="p-4 text-left text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-40">Abbreviated</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E5E0]">
                      {pendingAbbrevChanges.map((change, idx) => (
                        <tr key={`abbrev-${change.row}-${change.field}-${idx}`} className="hover:bg-white/50 transition-colors">
                          <td className="p-4">
                            <input
                              type="checkbox"
                              checked={selectedAbbrevChanges.has(idx)}
                              onChange={(e) => {
                                const newSelected = new Set(selectedAbbrevChanges);
                                if (e.target.checked) {
                                  newSelected.add(idx);
                                } else {
                                  newSelected.delete(idx);
                                }
                                setSelectedAbbrevChanges(newSelected);
                              }}
                              className="w-4 h-4 rounded border-[#E5E5E0] text-emerald-600 focus:ring-emerald-500/20"
                            />
                          </td>
                          <td className="p-4 text-xs font-medium text-[#5A5A40]">{change.row}</td>
                          <td className="p-4 text-xs font-bold text-[#1A1A1A]">{change.field}</td>
                          <td className="p-4 text-xs text-red-500 line-through opacity-60">{change.oldValue}</td>
                          <td className="p-4 text-xs text-emerald-600 font-bold">{change.newValue}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Footer */}
              <div className="p-8 border-t border-[#F5F5F0] bg-[#FDFDFB] flex items-center justify-between">
                <div className="text-sm font-medium text-[#5A5A40]">
                  已選取 <span className="text-emerald-600 font-bold">{selectedAbbrevChanges.size}</span> / {pendingAbbrevChanges.length} 項修改
                </div>
                <div className="flex items-center gap-4">
                  <button
                    onClick={() => setShowAbbrevPreview(false)}
                    className="px-6 py-3 text-sm font-bold text-[#5A5A40] hover:bg-[#F5F5F0] rounded-2xl transition-all"
                  >
                    取消 (Cancel)
                  </button>
                  <button
                    onClick={() => confirmAbbreviation(false)}
                    disabled={selectedAbbrevChanges.size === 0}
                    className="px-8 py-3 bg-emerald-600 text-white rounded-2xl text-sm font-bold hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-600/20 disabled:opacity-50"
                  >
                    套用選取項 (Apply Selected)
                  </button>
                  <button
                    onClick={() => confirmAbbreviation(true)}
                    className="px-8 py-3 bg-[#5A5A40] text-white rounded-2xl text-sm font-bold hover:bg-[#4A4A30] transition-all shadow-lg shadow-black/10"
                  >
                    全部套用 (Apply All)
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
