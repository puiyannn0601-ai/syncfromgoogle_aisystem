import React, { useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Upload, Download, Trash2, Plus, FileSpreadsheet, AlertCircle } from 'lucide-react';
import * as XLSX from 'xlsx';
import { cn } from '../lib/utils';

interface AbbreviationRule {
  keyword: string;
  abbreviation: string;
}

interface AbbreviationModalProps {
  isOpen: boolean;
  onClose: () => void;
  rules: AbbreviationRule[];
  onUpdateRules: (rules: AbbreviationRule[]) => void;
  onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSaveDefault?: (rules: AbbreviationRule[]) => Promise<void>;
}

export const AbbreviationModal: React.FC<AbbreviationModalProps> = ({
  isOpen,
  onClose,
  rules,
  onUpdateRules,
  onUpload,
  onSaveDefault
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAddRule = () => {
    // Check if an empty rule already exists to prevent duplicates
    if (rules.some(r => r.keyword === '' && r.abbreviation === '')) return;
    onUpdateRules([...rules, { keyword: '', abbreviation: '' }]);
  };

  const handleRemoveRule = (index: number) => {
    onUpdateRules(rules.filter((_, i) => i !== index));
  };

  const handleRuleChange = (index: number, field: keyof AbbreviationRule, value: string) => {
    const newRules = [...rules];
    // If changing keyword, check for duplicates
    if (field === 'keyword' && value.trim() !== '') {
      const isDuplicate = rules.some((r, i) => i !== index && r.keyword.toLowerCase() === value.trim().toLowerCase());
      if (isDuplicate) {
        // We could show a toast or just allow it for now but it might cause key issues if we use keyword as key
        // For now, let's just update it. The key will be idx which is safe for uniqueness but not for stability.
      }
    }
    newRules[index] = { ...newRules[index], [field]: value };
    onUpdateRules(newRules);
  };

  const handleExportTemplate = () => {
    const template = [
      { Keyword: '原味滴雞精', Abbrev: '原味' },
      { Keyword: '石斛花旗參滴雞精', Abbrev: '石斛' }
    ];
    const ws = XLSX.utils.json_to_sheet(template);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Abbreviation Rules");
    XLSX.writeFile(wb, "abbreviation_template.xlsx");
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/60 backdrop-blur-md">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-white rounded-[32px] w-full max-w-4xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden"
      >
        <div className="px-8 py-6 border-b border-gray-100 flex items-center justify-between bg-[#5A5A40] text-white shrink-0">
          <div className="flex items-center gap-3">
            <FileSpreadsheet className="w-6 h-6" />
            <h2 className="text-xl font-serif font-bold">自動縮寫規則管理 Abbreviation Rules</h2>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-full transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-8 flex-1 overflow-y-auto space-y-8 custom-scrollbar">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <h3 className="text-sm font-bold uppercase tracking-widest text-[#5A5A40] flex items-center gap-2">
                <Upload className="w-4 h-4" />
                批量匯入規則
              </h3>
              <div className="p-6 bg-[#F5F5F0] rounded-2xl border-2 border-dashed border-[#E5E5E0] flex flex-col items-center justify-center gap-4 text-center">
                <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center shadow-sm">
                  <FileSpreadsheet className="w-6 h-6 text-[#5A5A40]" />
                </div>
                <div>
                  <p className="text-sm font-bold">上載 Excel 規則文件</p>
                  <p className="text-[10px] text-[#5A5A40] opacity-60 mt-1 uppercase tracking-widest">Excel columns: Keyword, Abbrev</p>
                </div>
                <div className="flex gap-2">
                  <button 
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 bg-[#5A5A40] text-white rounded-xl text-xs font-bold hover:bg-[#4A4A30] transition-all"
                  >
                    選擇文件
                  </button>
                  <button 
                    onClick={handleExportTemplate}
                    className="px-4 py-2 bg-white border border-[#E5E5E0] text-[#5A5A40] rounded-xl text-xs font-bold hover:bg-[#F5F5F0] transition-all flex items-center gap-2"
                  >
                    <Download className="w-3 h-3" />
                    下載模板
                  </button>
                </div>
                <input 
                  type="file" 
                  ref={fileInputRef}
                  onChange={onUpload}
                  accept=".xlsx,.xls"
                  className="hidden"
                />
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="text-sm font-bold uppercase tracking-widest text-[#5A5A40] flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                規則說明
              </h3>
              <div className="p-6 bg-amber-50 rounded-2xl border border-amber-100 space-y-3">
                <p className="text-xs text-amber-800 leading-relaxed">
                  系統會自動掃描產品名稱，若發現匹配的「關鍵字」，將自動替換為對應的「縮寫」。
                </p>
                <ul className="text-[10px] text-amber-700 space-y-1 list-disc pl-4">
                  <li>關鍵字應儘量精確，避免誤傷。</li>
                  <li>縮寫建議保持簡短（2-4字）。</li>
                  <li>上載新規則會與現有規則合併。</li>
                </ul>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-widest text-[#5A5A40]">現有規則清單 ({rules.length})</h3>
              <div className="flex gap-2">
                {onSaveDefault && (
                  <button 
                    onClick={() => onSaveDefault(rules)}
                    className="flex items-center gap-2 px-4 py-2 bg-blue-50 text-blue-600 rounded-xl text-xs font-bold hover:bg-blue-100 transition-all"
                  >
                    💾 儲存為預設
                  </button>
                )}
                <button 
                  onClick={handleAddRule}
                  className="flex items-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-600 rounded-xl text-xs font-bold hover:bg-emerald-100 transition-all"
                >
                  <Plus className="w-4 h-4" />
                  新增規則
                </button>
              </div>
            </div>

            <div className="bg-[#F5F5F0] rounded-2xl overflow-hidden border border-[#E5E5E0]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-white/50 border-b border-[#E5E5E0]">
                    <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-60">關鍵字 Keyword</th>
                    <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-60">縮寫 Abbreviation</th>
                    <th className="p-4 w-16"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5E0]">
                  {rules.map((rule, idx) => (
                    <tr key={`${rule.keyword}-${idx}`} className="bg-white/30 hover:bg-white/60 transition-colors">
                      <td className="p-3">
                        <input 
                          type="text"
                          value={rule.keyword}
                          onChange={(e) => handleRuleChange(idx, 'keyword', e.target.value)}
                          placeholder="例如：原味滴雞精"
                          className="w-full bg-white border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/10"
                        />
                      </td>
                      <td className="p-3">
                        <input 
                          type="text"
                          value={rule.abbreviation}
                          onChange={(e) => handleRuleChange(idx, 'abbreviation', e.target.value)}
                          placeholder="例如：原味"
                          className="w-full bg-white border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/10"
                        />
                      </td>
                      <td className="p-3 text-center">
                        <button 
                          onClick={() => handleRemoveRule(idx)}
                          className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {rules.length === 0 && (
                    <tr>
                      <td colSpan={3} className="p-12 text-center text-[#5A5A40] opacity-40 italic text-sm">
                        尚無任何規則，請點擊「新增規則」或「匯入文件」。
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="p-8 border-t border-gray-100 bg-[#F5F5F0]/30 flex justify-end shrink-0">
          <button 
            onClick={onClose}
            className="px-8 py-3 bg-[#5A5A40] text-white rounded-2xl font-bold hover:bg-[#4A4A30] transition-all shadow-lg shadow-[#5A5A40]/20"
          >
            完成並關閉
          </button>
        </div>
      </motion.div>
    </div>
  );
};
