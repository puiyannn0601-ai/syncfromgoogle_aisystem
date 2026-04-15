import React, { useState, useEffect, useMemo } from 'react';
import { Settings, RefreshCw, Save, RotateCcw, AlertCircle, AlertTriangle, ChevronDown, ChevronUp, Package, Truck, Gift, Layout, Info, Calendar, History, X, FileSpreadsheet, Clock, Download, Upload, Zap, CheckCircle } from 'lucide-react';
import { doc, getDoc, setDoc, serverTimestamp, addDoc, collection, query, where, getDocs, updateDoc, orderBy, limit } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { getFirstShipmentDate, applyFirstShipmentDate } from '../utils/shipmentDate';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import * as XLSX from 'xlsx';

export interface ProfileMapping {
  enabled: boolean;                    // 是否啟用映射
  sourceType: 'auto' | 'merged' | 'ai' | 'offline' | 'timetree' | 'manual';
  lastUsedColumns: string[];           // 上次使用的 Excel 欄位名
  basicFields: Record<string, string>; // 基本資料映射
  orderProductNamePrefix: string;      // 預設 "OrderProductName"
  orderProductQtyPrefix: string;       // 預設 "OrderProductQTY"
  orderProductUnitPrefix: string;      // 預設 "OrderProductUnit"
  maxOrderProducts: number;            // 預設 20
  shippingDatePrefix: string;          // 預設 "shipDate"
  shippingMethodPrefix: string;        // 預設 "shipMethod"
  shippingLocationPrefix: string;      // 預設 "shipLocation"
  shipRemainingPrefix: string;         // 預設 "shipRemaining"
  csNamePrefix: string;                // 預設 "csName"
  sfNumberPrefix: string;              // 預設 "sfNumber"
  shippingProductPrefix: string;       // 預設 "{stage}shipproducts"
  shippingProductQtySuffix: string;    // 預設 "qty"
  shippingProductUnitSuffix: string;   // 預設 "unit"
  shippingProductSpecialSuffix: string; // 預設 "special"
  maxShippingStages: number;           // 預設 10
  maxShippingProducts: number;         // 預設 20
  giftField: string;                   // 預設 "giftList"
  statusField?: string;                // 預設 "Status"
  statusPrefix?: string;               // 預設 "Status"
  // 新增擴展欄位
  shipRemainingField?: string;         // 尚餘量總計欄位
  csNameField?: string;                // 客服名稱欄位
  sfNumberField?: string;              // 順豐單號欄位
  targetDateField?: string;            // 要修復的日期欄位
  sourceColumns?: string[];            // 來源欄位記錄
  updatedAt: any;
  updatedBy: string;
}

export const DEFAULT_MAPPING: ProfileMapping = {
  enabled: false,
  sourceType: 'auto',
  lastUsedColumns: [],
  basicFields: {
    'orderId': 'OrderID',
    'name': 'Name',
    'phone': 'Phone',
    'address': 'Address',
    'remarks': 'Remarks',
    'countryCode': 'CountryCode',
    'channel': 'Channel',
    'orderDate': 'OrderDate',
    'description': 'Description',
    'shipTotal': 'shipTotal'
  },
  orderProductNamePrefix: 'OrderProductName',
  orderProductQtyPrefix: 'OrderProductQTY',
  orderProductUnitPrefix: 'OrderProductUnit',
  maxOrderProducts: 20,
  shippingDatePrefix: 'shipDate',
  shippingMethodPrefix: 'shipMethod',
  shippingLocationPrefix: 'shipLocation',
  shipRemainingPrefix: 'shipRemaining',
  csNamePrefix: 'cs',
  sfNumberPrefix: 'sfNumber',
  shippingProductPrefix: '{stage}shipproducts',
  shippingProductQtySuffix: 'qty',
  shippingProductUnitSuffix: 'unit',
  shippingProductSpecialSuffix: 'special',
  maxShippingStages: 10,
  maxShippingProducts: 20,
  giftField: 'giftList',
  statusField: 'Status',
  statusPrefix: 'Status',
  shipRemainingField: 'shipRemaining',
  csNameField: 'csName',
  sfNumberField: 'sfNumber',
  targetDateField: 'deliveryDate',
  updatedAt: null,
  updatedBy: ''
};

interface ProfileMappingSettingsProps {
  mergedData: any[];
  editedMergedData: any[];
  mergerImportData?: any[];
  mergerExportData?: any[];
  timeTreeImportData?: any[];
  timeTreeExportData?: any[];
  userEmail?: string;
}

export const ProfileMappingSettings: React.FC<ProfileMappingSettingsProps> = ({ 
  mergedData, 
  editedMergedData,
  mergerImportData = [],
  mergerExportData = [],
  timeTreeImportData = [],
  timeTreeExportData = [],
  userEmail 
}) => {
  const [mapping, setMapping] = useState<ProfileMapping>(DEFAULT_MAPPING);
  const [activeProfile, setActiveProfile] = useState<'online' | 'offline' | 'excel'>('excel');
  const [templateColumns, setTemplateColumns] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isRepairing, setIsRepairing] = useState(false);
  const [isFixingDates, setIsFixingDates] = useState(false);
  const [targetDateField, setTargetDateField] = useState('deliveryDate');
  const [status, setStatus] = useState<{ type: 'success' | 'error', message: string } | null>(null);
  const [backupHistory, setBackupHistory] = useState<any[]>([]);
  const [showBackupHistory, setShowBackupHistory] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const fetchBackupHistory = async () => {
    setLoadingHistory(true);
    try {
      const q = query(collection(db, 'excel_backups'), orderBy('uploadedAt', 'desc'), limit(50));
      const snapshot = await getDocs(q);
      setBackupHistory(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    } catch (error) {
      console.error('Error fetching backup history:', error);
    } finally {
      setLoadingHistory(false);
    }
  };

  const applyBackupData = (record: any) => {
    // 恢復功能：由於此元件無法直接修改 App.tsx 的狀態，
    // 我們引導用戶下載檔案並重新上載，或者在將來實現更深層的整合。
    window.open(record.fileUrl, '_blank');
    alert('已為您開啟下載連結。請下載此原始 Excel 檔案後，重新在 Step 3 或 Time Tree 模組中上載以恢復數據。');
  };

  const formatDate = (value: any): string => {
    if (!value) return '';
    
    // Excel 序列號轉換（數字，約 40000-50000）
    if (typeof value === 'number' && value > 40000 && value < 60000) {
      const date = new Date((value - 25569) * 86400000);
      return date.toISOString().split('T')[0];
    }
    
    // Firestore Timestamp
    if (value?.toDate) {
      return value.toDate().toISOString().split('T')[0];
    }
    
    // Date 物件
    if (value instanceof Date) {
      return value.toISOString().split('T')[0];
    }
    
    // 字串處理
    if (typeof value === 'string') {
      if (/^\d{4}-\d{2}-\d{2}/.test(value)) {
        return value.split('T')[0];
      }
      const parsed = new Date(value);
      if (!isNaN(parsed.getTime())) {
        return parsed.toISOString().split('T')[0];
      }
    }
    
    return String(value);
  };

  const convertExcelSerialToDate = (serial: number): string => {
    try {
      const date = new Date((serial - 25569) * 86400000);
      return date.toISOString().split('T')[0];
    } catch (e) {
      console.error('Error converting serial date:', serial, e);
      return String(serial);
    }
  };

  const backupRawData = async () => {
    try {
      const snapshot = await getDocs(collection(db, 'invoices'));
      const backup: any = {};
      
      snapshot.forEach(doc => {
        const data = doc.data();
        backup[doc.id] = {
          orderId: data.orderId,
          originalOrderDate: data.orderDate,
          originalShipDate1: data.shipDate1,
          backupTime: new Date().toISOString()
        };
      });
      
      console.log('備份數據:', backup);
      
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backup, null, 2));
      const downloadAnchorNode = document.createElement('a');
      downloadAnchorNode.setAttribute("href", dataStr);
      downloadAnchorNode.setAttribute("download", `raw_data_backup_${new Date().toISOString().split('T')[0]}.json`);
      document.body.appendChild(downloadAnchorNode);
      downloadAnchorNode.click();
      downloadAnchorNode.remove();
      
      alert(`✅ 已備份 ${snapshot.size} 筆訂單的原始日期數據並下載 JSON。`);
    } catch (error: any) {
      console.error('備份失敗:', error);
      alert(`❌ 備份失敗: ${error.message}`);
    }
  };

  const fixExcelSerialDates = async () => {
    if (!window.confirm(`確定要掃描並修復所有日期欄位（orderDate, shipDate1-10, deliveryDate）的 Excel 序列號嗎？`)) {
      return;
    }
    
    setIsFixingDates(true);
    const dateFields = ['orderDate', 'deliveryDate', 'OrderDate', 'DeliveryDate', 'createdAt', 'CreatedAt'];
    // Add shipDate1 to shipDate10
    for (let i = 1; i <= 10; i++) {
      dateFields.push(`shipDate${i}`);
      dateFields.push(`ShipDate${i}`);
    }

    console.log(`開始全面掃描日期序列號... 欄位: ${dateFields.join(', ')}`);
    
    let totalSerial = 0;
    let fixed = 0;
    let error = 0;
    
    try {
      const snapshot = await getDocs(collection(db, 'invoices'));
      
      for (const docRef of snapshot.docs) {
        try {
          const data = docRef.data();
          const updates: any = {};
          
          for (const field of dateFields) {
            const dateValue = data[field];
            if (typeof dateValue === 'number' && dateValue > 40000 && dateValue < 60000) {
              console.log(`發現序列號: ${data.orderId || docRef.id} - ${field} = ${dateValue}`);
              updates[field] = convertExcelSerialToDate(dateValue);
              totalSerial++;
            }
          }
          
          if (Object.keys(updates).length > 0) {
            await updateDoc(docRef.ref, updates);
            fixed++;
          }
        } catch (err) {
          error++;
          console.error(`修復失敗 ${docRef.id}:`, err);
        }
      }
      
      console.log(`總共發現 ${totalSerial} 個序列號日期，修復了 ${fixed} 筆訂單`);
      window.alert(`✅ 修復完成！\n掃描欄位: ${dateFields.length} 個\n發現序列號: ${totalSerial} 個\n修復訂單: ${fixed} 筆\n失敗: ${error}`);
      
    } catch (err: any) {
      window.alert(`❌ 修復失敗: ${err.message}`);
    } finally {
      setIsFixingDates(false);
    }
  };

  const handleBatchRepair = async (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    
    console.log('🔧 批次修復函數被觸發');
    
    try {
      // 使用 window.confirm 確保彈窗
      const isConfirmed = window.confirm('確定要掃描並修復所有舊數據嗎？這將標準化數量欄位名稱。');
      if (!isConfirmed) {
        console.log('用戶取消了修復');
        return;
      }
      
      setIsRepairing(true);
      let total = 0, success = 0, skipped = 0, failed = 0;
      
      const snapshot = await getDocs(collection(db, 'invoices'));
      total = snapshot.size;
      console.log(`開始處理 ${total} 筆訂單...`);
      
      for (const document of snapshot.docs) {
        try {
          const data = document.data();
          const updates: any = {};
          let hasUpdate = false;
          
          // 修復數量欄位大小寫 (例如 OrderProductQty1 -> OrderProductQTY1)
          for (let i = 1; i <= 20; i++) {
            const standardKey = `OrderProductQTY${i}`;
            const variations = [`OrderProductQty${i}`, `orderProductQty${i}`];
            
            if (!data[standardKey]) {
              for (const variant of variations) {
                if (data[variant] !== undefined && data[variant] !== null) {
                  updates[standardKey] = data[variant];
                  hasUpdate = true;
                  break;
                }
              }
            }
          }
          
          if (hasUpdate) {
            await updateDoc(document.ref, updates);
            success++;
          } else {
            skipped++;
          }
        } catch (err) {
          failed++;
          console.error(`修復失敗 ${document.id}:`, err);
        }
      }
      
      console.log('修復流程結束');
      window.alert(`✅ 修復完成！\n總訂單: ${total}\n成功: ${success}\n跳過: ${skipped}\n失敗: ${failed}`);
      
    } catch (error: any) {
      console.error('批次修復失敗:', error);
      window.alert(`❌ 修復失敗: ${error.message}`);
    } finally {
      setIsRepairing(false);
    }
  };

  const diagnoseShipDate = async () => {
    console.log('🔍 開始診斷發貨日期...');
    try {
      const snapshot = await getDocs(collection(db, 'invoices'));
      let emptyCount = 0;
      let formatErrorCount = 0;
      
      snapshot.forEach(doc => {
        const data = doc.data();
        const shipDate = getFirstShipmentDate(data);
        
        if (!shipDate) {
          console.log(`❌ 訂單 ${data.orderId || doc.id}: 第一發货日期為空`);
          emptyCount++;
        } else if (typeof shipDate === 'string' && !shipDate.match(/^\d{4}-\d{2}-\d{2}/)) {
          console.log(`⚠️ 訂單 ${data.orderId || doc.id}: 日期格式錯誤 ${shipDate}`);
          formatErrorCount++;
        }
      });
      
      console.log(`\n統計: 空值=${emptyCount}, 格式錯誤=${formatErrorCount}`);
      window.alert(`診斷完成！\n空值: ${emptyCount}\n格式錯誤: ${formatErrorCount}\n詳情請見 Console。`);
    } catch (error: any) {
      console.error('診斷失敗:', error);
      window.alert(`診斷失敗: ${error.message}`);
    }
  };

  const fixShipDate = async () => {
    console.log('🔧 開始修復發貨日期格式...');
    if (!window.confirm('確定要修復所有訂單的日期格式嗎？')) return;
    
    setIsRepairing(true);
    let fixedCount = 0;
    
    try {
      const snapshot = await getDocs(collection(db, 'invoices'));
      
      for (const document of snapshot.docs) {
        const data = document.data();
        let updates: any = {};
        
        // 檢查是否有值但格式不對
        const shipDate = getFirstShipmentDate(data);
        if (shipDate && typeof shipDate === 'string') {
          // 轉換為 YYYY-MM-DD
          let formatted = shipDate.replace(/\//g, '-');
          if (formatted.match(/^\d{4}-\d{1,2}-\d{1,2}/)) {
            const parts = formatted.split('-');
            formatted = `${parts[0]}-${parts[1].padStart(2,'0')}-${parts[2].padStart(2,'0')}`;
            if (formatted !== shipDate) {
              updates = applyFirstShipmentDate(updates, formatted);
            }
          }
        }
        
        // 同時檢查其他可能的日期欄位 (shipDate2, shipDate3)
        for (let i = 2; i <= 10; i++) {
          const key = `shipDate${i}`;
          const val = data[key];
          if (val && typeof val === 'string') {
            let fmt = val.replace(/\//g, '-');
            if (fmt.match(/^\d{4}-\d{1,2}-\d{1,2}/)) {
              const p = fmt.split('-');
              fmt = `${p[0]}-${p[1].padStart(2,'0')}-${p[2].padStart(2,'0')}`;
              if (fmt !== val) {
                updates[key] = fmt;
              }
            }
          }
        }
        
        if (Object.keys(updates).length > 0) {
          await updateDoc(document.ref, updates);
          fixedCount++;
        }
      }
      
      window.alert(`✅ 修復完成！修正 ${fixedCount} 筆訂單的日期格式`);
    } catch (error: any) {
      console.error('修復失敗:', error);
      window.alert(`修復失敗: ${error.message}`);
    } finally {
      setIsRepairing(false);
    }
  };

  const handleTemplateUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data);
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[][];
      
      if (rows.length > 0) {
        const headers = rows[0].map(cell => String(cell || '').trim()).filter(cell => cell !== '');
        setTemplateColumns(headers);
        alert(`成功載入 ${headers.length} 個欄位`);
      }
    } catch (error) {
      console.error('讀取模板失敗:', error);
      alert('讀取模板失敗，請確認檔案格式');
    }
  };

  // Extract all available column names from all possible data sources
  const availableColumns = useMemo(() => {
    // 如果有上載模板，優先且僅顯示模板欄位（符合用戶要求：只顯示上載的 Excel 欄位）
    if (templateColumns.length > 0) {
      return [...templateColumns].sort();
    }

    // 如果沒有模板，才顯示其他數據源的欄位
    const allKeys = new Set<string>();
    
    // Add columns from mapping sourceColumns if they exist
    if (mapping.sourceColumns) {
      mapping.sourceColumns.forEach(col => allKeys.add(col));
    }

    const allDataSources = [
      editedMergedData,
      mergedData,
      mergerImportData,
      mergerExportData,
      timeTreeImportData,
      timeTreeExportData
    ];

    allDataSources.forEach(data => {
      if (data && data.length > 0) {
        Object.keys(data[0]).forEach(key => {
          if (!key.startsWith('__') && key !== 'id' && key !== 'uid') {
            allKeys.add(key);
          }
        });
      }
    });
    
    return Array.from(allKeys).sort();
  }, [mergedData, editedMergedData, mergerImportData, mergerExportData, timeTreeImportData, timeTreeExportData, templateColumns, mapping.sourceColumns]);

  useEffect(() => {
    const fetchMapping = async () => {
      setLoading(true);
      try {
        const docId = `profileMapping_${activeProfile}`;
        const docRef = doc(db, 'settings', docId);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = docSnap.data() as ProfileMapping;
          setMapping(data);
          if (data.targetDateField) {
            setTargetDateField(data.targetDateField);
          }
        } else {
          // If no mapping exists, we use default
          setMapping({ ...DEFAULT_MAPPING, sourceType: activeProfile === 'excel' ? 'merged' : (activeProfile === 'online' ? 'ai' : 'offline') });
        }
      } catch (error) {
        console.error("Error fetching mapping:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchMapping();
  }, [activeProfile]);

  const handleSave = async () => {
    setSaving(true);
    setStatus(null);
    try {
      const docId = `profileMapping_${activeProfile}`;
      const docRef = doc(db, 'settings', docId);
      await setDoc(docRef, {
        ...mapping,
        targetDateField,
        sourceColumns: templateColumns.length > 0 ? templateColumns : (mapping.sourceColumns || []),
        updatedAt: serverTimestamp(),
        updatedBy: userEmail || 'unknown'
      });
      setStatus({ type: 'success', message: `${activeProfile.toUpperCase()} 映射配置已成功儲存！` });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `settings/profileMapping_${activeProfile}`);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    if (window.confirm('確定要恢復為預設值嗎？這將覆蓋目前的配置。')) {
      setMapping(DEFAULT_MAPPING);
    }
  };

  const handleAutoMatch = () => {
    const newBasicFields = { ...mapping.basicFields };
    Object.keys(newBasicFields).forEach(uiLabel => {
      // Try to find a column that matches the UI label or common variations
      const match = availableColumns.find(col => 
        col.toLowerCase() === uiLabel.toLowerCase() ||
        col.toLowerCase().replace(/\s/g, '') === uiLabel.toLowerCase().replace(/\s/g, '')
      );
      if (match) {
        newBasicFields[uiLabel] = match;
      }
    });
    setMapping({ ...mapping, basicFields: newBasicFields });
    setStatus({ type: 'success', message: '已嘗試自動匹配欄位名稱。' });
  };

  const updateBasicField = (uiLabel: string, excelCol: string) => {
    setMapping(prev => ({
      ...prev,
      basicFields: {
        ...prev.basicFields,
        [uiLabel]: excelCol
      }
    }));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <RefreshCw className="w-6 h-6 text-[#5A5A40] animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Channel Selector */}
      <div className="flex items-center gap-2 p-1 bg-[#F5F5F0] rounded-2xl w-fit">
        {(['online', 'offline', 'excel'] as const).map((profile) => (
          <button
            key={profile}
            onClick={() => setActiveProfile(profile)}
            className={cn(
              "px-6 py-2 rounded-xl text-xs font-bold transition-all",
              activeProfile === profile 
                ? "bg-white text-[#5A5A40] shadow-sm" 
                : "text-[#5A5A40]/40 hover:text-[#5A5A40]"
            )}
          >
            {profile === 'online' ? '🌐 Online Invoice' : profile === 'offline' ? '🏪 Offline Receipt' : '📊 Excel Merge'}
          </button>
        ))}
      </div>

      {status && (
        <div className={`p-4 rounded-xl text-sm font-bold flex items-center gap-2 ${
          status.type === 'success' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-red-50 text-red-700 border border-red-100'
        }`}>
          {status.message}
        </div>
      )}

      {availableColumns.length === 0 && templateColumns.length === 0 ? (
        <div className="p-8 bg-amber-50 rounded-2xl border border-amber-100 flex flex-col items-center text-center gap-3">
          <AlertCircle className="w-8 h-8 text-amber-500" />
          <p className="text-sm font-bold text-amber-900">請先在 Step 3 合併數據，或上載模板 Excel 以進行映射配置</p>
          <p className="text-xs text-amber-600">系統需要從您的 Excel 數據中提取欄位名稱以供選擇。</p>
          <div className="flex gap-3 mt-4">
            <button
              onClick={() => document.getElementById('template-upload-empty')?.click()}
              className="flex items-center gap-2 px-6 py-3 bg-[#5A5A40] text-white rounded-xl font-bold hover:bg-[#4A4A30] transition-all shadow-lg shadow-[#5A5A40]/20"
            >
              <Upload className="w-4 h-4" />
              上載模板 Excel
            </button>
            <input
              id="template-upload-empty"
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={handleTemplateUpload}
            />
          </div>
          <p className="text-[10px] text-amber-500 mt-2 italic">
            (同時支援從「✏️ 運單模板」或「Time Tree」上傳的 Excel 提取欄位)
          </p>
        </div>
      ) : (
        <>
          {/* 模板上載區塊 */}
          <div className="p-6 bg-white rounded-2xl border border-[#E5E5E0] space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-widest text-[#5A5A40]">數據來源配置</h4>
              {templateColumns.length > 0 && (
                <div className="text-[10px] font-bold text-emerald-600 flex items-center gap-1">
                  <CheckCircle className="w-3 h-3" /> 已載入 {templateColumns.length} 個模板欄位
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => document.getElementById('template-upload')?.click()}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 transition-all shadow-md shadow-blue-600/20"
              >
                <Upload className="w-4 h-4" />
                上載模板 Excel
              </button>
              <input
                id="template-upload"
                type="file"
                accept=".xlsx,.xls"
                className="hidden"
                onChange={handleTemplateUpload}
              />
              {templateColumns.length > 0 && (
                <button
                  onClick={() => {
                    // 重新觸發 useMemo 更新
                    setTemplateColumns([...templateColumns]);
                    setStatus({ type: 'success', message: '已重置為模板欄位。' });
                  }}
                  className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 text-[#5A5A40] rounded-xl text-xs font-bold hover:bg-gray-50 transition-all"
                >
                  <RotateCcw className="w-4 h-4" />
                  重置為模板欄位
                </button>
              )}
              <p className="text-[10px] text-[#5A5A40] opacity-40 flex items-center">
                <Info className="w-3 h-3 mr-1" /> 上載 Excel 以提取欄位名稱，方便進行映射配置。
              </p>
            </div>
          </div>

          {/* 基本資料映射 */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h4 className="text-xs font-bold uppercase tracking-widest text-[#5A5A40]">基本資料映射</h4>
          <button 
            onClick={handleAutoMatch}
            className="text-[10px] font-bold text-blue-600 hover:underline flex items-center gap-1"
          >
            <RefreshCw className="w-3 h-3" /> 從 Excel 自動對應
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Object.keys(mapping.basicFields).map(uiLabel => (
            <div key={uiLabel} className="flex flex-col gap-1">
              <label className="text-[10px] font-bold uppercase text-gray-400 px-1">{uiLabel}</label>
              <select 
                value={mapping.basicFields[uiLabel] || ''}
                onChange={(e) => updateBasicField(uiLabel, e.target.value)}
                className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/20"
              >
                <option value="">-- 選擇 Excel 欄位 --</option>
                {availableColumns.map((col, idx) => (
                  <option key={`${uiLabel}-col-${col}-${idx}`} value={col}>{col}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </section>

      {/* 訂單產品映射設定 */}
      <section className="pt-6 border-t border-black/5">
        <h4 className="text-xs font-bold uppercase tracking-widest text-[#5A5A40] mb-4">訂單產品映射設定</h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase text-gray-400 px-1">產品名稱前綴</label>
            <input 
              type="text"
              value={mapping.orderProductNamePrefix}
              onChange={(e) => setMapping({ ...mapping, orderProductNamePrefix: e.target.value })}
              className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/20"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase text-gray-400 px-1">產品數量前綴</label>
            <input 
              type="text"
              value={mapping.orderProductQtyPrefix}
              onChange={(e) => setMapping({ ...mapping, orderProductQtyPrefix: e.target.value })}
              className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/20"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase text-gray-400 px-1">產品單位前綴</label>
            <input 
              type="text"
              value={mapping.orderProductUnitPrefix}
              onChange={(e) => setMapping({ ...mapping, orderProductUnitPrefix: e.target.value })}
              className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/20"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase text-gray-400 px-1">最大產品數量</label>
            <input 
              type="number"
              value={mapping.maxOrderProducts}
              onChange={(e) => setMapping({ ...mapping, maxOrderProducts: parseInt(e.target.value) || 0 })}
              className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/20"
            />
          </div>
        </div>
      </section>

      {/* 發貨映射設定 */}
      <section className="pt-6 border-t border-black/5">
        <h4 className="text-xs font-bold uppercase tracking-widest text-[#5A5A40] mb-4">發貨映射設定</h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase text-gray-400 px-1">發貨日期前綴</label>
            <input 
              type="text"
              value={mapping.shippingDatePrefix}
              onChange={(e) => setMapping({ ...mapping, shippingDatePrefix: e.target.value })}
              className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/20"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase text-gray-400 px-1">發貨方式前綴</label>
            <input 
              type="text"
              value={mapping.shippingMethodPrefix}
              onChange={(e) => setMapping({ ...mapping, shippingMethodPrefix: e.target.value })}
              className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/20"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase text-gray-400 px-1">發貨地點前綴</label>
            <input 
              type="text"
              value={mapping.shippingLocationPrefix}
              onChange={(e) => setMapping({ ...mapping, shippingLocationPrefix: e.target.value })}
              className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/20"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase text-gray-400 px-1">尚餘量前綴</label>
            <input 
              type="text"
              value={mapping.shipRemainingPrefix}
              onChange={(e) => setMapping({ ...mapping, shipRemainingPrefix: e.target.value })}
              className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/20"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase text-gray-400 px-1">CS 名稱前綴</label>
            <input 
              type="text"
              value={mapping.csNamePrefix}
              onChange={(e) => setMapping({ ...mapping, csNamePrefix: e.target.value })}
              className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/20"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase text-gray-400 px-1">順豐單號前綴</label>
            <input 
              type="text"
              value={mapping.sfNumberPrefix}
              onChange={(e) => setMapping({ ...mapping, sfNumberPrefix: e.target.value })}
              className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/20"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase text-gray-400 px-1">發貨產品前綴 (可用 {"{stage}"})</label>
            <input 
              type="text"
              value={mapping.shippingProductPrefix}
              onChange={(e) => setMapping({ ...mapping, shippingProductPrefix: e.target.value })}
              className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/20"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase text-gray-400 px-1">發貨產品數量後綴</label>
            <input 
              type="text"
              value={mapping.shippingProductQtySuffix}
              onChange={(e) => setMapping({ ...mapping, shippingProductQtySuffix: e.target.value })}
              className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/20"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase text-gray-400 px-1">發貨產品單位後綴</label>
            <input 
              type="text"
              value={mapping.shippingProductUnitSuffix}
              onChange={(e) => setMapping({ ...mapping, shippingProductUnitSuffix: e.target.value })}
              className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/20"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase text-gray-400 px-1">特殊標記後綴</label>
            <input 
              type="text"
              value={mapping.shippingProductSpecialSuffix}
              onChange={(e) => setMapping({ ...mapping, shippingProductSpecialSuffix: e.target.value })}
              className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/20"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase text-gray-400 px-1">最大發貨次數</label>
            <input 
              type="number"
              value={mapping.maxShippingStages}
              onChange={(e) => setMapping({ ...mapping, maxShippingStages: parseInt(e.target.value) || 0 })}
              className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/20"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase text-gray-400 px-1">最大發貨產品數</label>
            <input 
              type="number"
              value={mapping.maxShippingProducts}
              onChange={(e) => setMapping({ ...mapping, maxShippingProducts: parseInt(e.target.value) || 0 })}
              className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/20"
            />
          </div>
        </div>
      </section>

      {/* 贈品與狀態映射 */}
      <section className="pt-6 border-t border-black/5">
        <h4 className="text-xs font-bold uppercase tracking-widest text-[#5A5A40] mb-4">贈品與狀態映射</h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase text-gray-400 px-1">贈品欄位名稱</label>
            <input 
              type="text"
              value={mapping.giftField}
              onChange={(e) => setMapping({ ...mapping, giftField: e.target.value })}
              className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/20"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase text-gray-400 px-1">總狀態欄位</label>
            <input 
              type="text"
              value={mapping.statusField}
              onChange={(e) => setMapping({ ...mapping, statusField: e.target.value })}
              className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/20"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase text-gray-400 px-1">發貨狀態前綴</label>
            <input 
              type="text"
              value={mapping.statusPrefix}
              onChange={(e) => setMapping({ ...mapping, statusPrefix: e.target.value })}
              className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/20"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase text-gray-400 px-1">尚餘量總計欄位</label>
            <select 
              value={mapping.shipRemainingField || ''}
              onChange={(e) => setMapping({ ...mapping, shipRemainingField: e.target.value })}
              className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/20"
            >
              <option value="">-- 選擇 Excel 欄位 --</option>
              {availableColumns.map(col => (
                <option key={col} value={col}>{col}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase text-gray-400 px-1">客服名稱欄位</label>
            <select 
              value={mapping.csNameField || ''}
              onChange={(e) => setMapping({ ...mapping, csNameField: e.target.value })}
              className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/20"
            >
              <option value="">-- 選擇 Excel 欄位 --</option>
              {availableColumns.map(col => (
                <option key={col} value={col}>{col}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase text-gray-400 px-1">順豐單號欄位</label>
            <select 
              value={mapping.sfNumberField || ''}
              onChange={(e) => setMapping({ ...mapping, sfNumberField: e.target.value })}
              className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-[#5A5A40]/20"
            >
              <option value="">-- 選擇 Excel 欄位 --</option>
              {availableColumns.map(col => (
                <option key={col} value={col}>{col}</option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* 功能按鈕 */}
      <div className="pt-8 border-t border-black/5 flex items-center justify-between">
        <button 
          onClick={handleReset}
          className="px-6 py-2 bg-gray-100 text-gray-600 rounded-xl text-sm font-bold hover:bg-gray-200 transition-colors flex items-center gap-2"
        >
          <RotateCcw className="w-4 h-4" /> 重置為預設
        </button>
        <button 
          onClick={handleSave}
          disabled={saving}
          className={cn(
            "px-8 py-2 bg-[#5A5A40] text-white rounded-xl text-sm font-bold hover:bg-[#4A4A30] transition-colors flex items-center gap-2 shadow-lg shadow-[#5A5A40]/20",
            saving && "opacity-50 cursor-not-allowed"
          )}
        >
          {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          儲存映射設定
        </button>
      </div>
      </>
      )}

      {/* 數據維護與修復 */}
      <div className="bg-white rounded-3xl shadow-sm border border-slate-100 p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2 bg-amber-50 rounded-lg">
            <AlertTriangle className="w-5 h-5 text-amber-600" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900">數據維護與修復</h3>
            <p className="text-sm text-slate-500">修正舊有數據存檔格式不正確的問題（如數量欄位大小寫不一）</p>
          </div>
        </div>

        <div className="p-4 bg-amber-50 border border-amber-100 rounded-2xl mb-6">
          <p className="text-xs text-amber-700 leading-relaxed">
            <strong>注意：</strong> 此操作將遍歷所有訂單紀錄，並根據目前的映射配置重新標準化欄位名稱。
            這將修正「數量無法讀取」或「欄位不匹配」的舊數據。執行前建議確保映射配置已正確儲存。
          </p>
          
          <div className="mt-4 p-4 bg-white rounded-xl border border-amber-200">
            <label className="text-xs font-bold text-amber-900 block mb-2">📅 要修復的日期欄位名稱：</label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  list="dateFields"
                  type="text"
                  value={targetDateField}
                  onChange={(e) => setTargetDateField(e.target.value)}
                  placeholder="例如: deliveryDate 或 shipDate1"
                  className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-amber-500/20"
                />
                <datalist id="dateFields">
                  <option value="deliveryDate" />
                  <option value="shipDate1" />
                  <option value="orderDate" />
                  <option value="ShipDate1" />
                  <option value="delivery_date" />
                </datalist>
              </div>
              <button
                type="button"
                onClick={fixExcelSerialDates}
                disabled={isFixingDates}
                className={cn(
                  "flex items-center gap-2 px-6 py-2 bg-green-600 text-white rounded-xl font-bold text-sm hover:bg-green-700 transition-all shadow-sm disabled:opacity-50",
                  isFixingDates && "opacity-50 cursor-not-allowed"
                )}
              >
                <Calendar className="w-4 h-4" /> {isFixingDates ? '修復中...' : '修復序列號'}
              </button>
            </div>
            <p className="text-[10px] text-amber-600 mt-2 flex items-center gap-1">
              <Info className="w-3 h-3" /> 💡 請輸入您表格中「Delivery Date」對應的資料庫欄位名
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-4">
          <button
            type="button"
            onClick={(e) => handleBatchRepair(e)}
            disabled={isRepairing}
            className={cn(
              "flex items-center gap-2 px-6 py-3 bg-amber-500 text-white rounded-xl font-bold text-sm hover:bg-amber-600 transition-all shadow-sm",
              isRepairing && "opacity-50 cursor-not-allowed"
            )}
          >
            {isRepairing ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                修復中...
              </>
            ) : (
              '🚀 開始批次修復所有訂單數據'
            )}
          </button>

          <button
            type="button"
            onClick={diagnoseShipDate}
            className="flex items-center gap-2 px-6 py-3 bg-blue-500 text-white rounded-xl font-bold text-sm hover:bg-blue-600 transition-all shadow-sm"
          >
            <Info className="w-4 h-4" /> 診斷日期數據
          </button>

          <button
            type="button"
            onClick={fixShipDate}
            disabled={isRepairing}
            className={cn(
              "flex items-center gap-2 px-6 py-3 bg-emerald-500 text-white rounded-xl font-bold text-sm hover:bg-emerald-600 transition-all shadow-sm",
              isRepairing && "opacity-50 cursor-not-allowed"
            )}
          >
            <Layout className="w-4 h-4" /> 修復日期格式
          </button>

          <button
            type="button"
            onClick={backupRawData}
            className="flex items-center gap-2 px-6 py-3 bg-purple-500 text-white rounded-xl font-bold text-sm hover:bg-purple-600 transition-all shadow-sm"
          >
            💾 備份原始數據（供修復查詢）
          </button>

          <button
            type="button"
            onClick={() => {
              fetchBackupHistory();
              setShowBackupHistory(!showBackupHistory);
            }}
            className="flex items-center gap-2 px-6 py-3 bg-indigo-500 text-white rounded-xl font-bold text-sm hover:bg-indigo-600 transition-all shadow-sm"
          >
            📋 查看上載記錄
          </button>
        </div>

        {showBackupHistory && (
          <div className="mt-8 p-6 bg-slate-50 rounded-2xl border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <h4 className="font-bold text-slate-800 flex items-center gap-2">
                <History className="w-4 h-4" /> 歷史上載記錄 (最近 50 筆)
              </h4>
              <button 
                onClick={() => setShowBackupHistory(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            
            {loadingHistory ? (
              <div className="flex justify-center py-8">
                <RefreshCw className="w-6 h-6 text-slate-400 animate-spin" />
              </div>
            ) : backupHistory.length === 0 ? (
              <p className="text-center py-8 text-slate-400 italic text-sm">暫無上載記錄</p>
            ) : (
              <div className="space-y-3 max-h-96 overflow-y-auto pr-2 custom-scrollbar">
                {backupHistory.map((record) => (
                  <div key={record.id} className="flex justify-between items-center p-4 bg-white rounded-xl border border-slate-100 shadow-sm hover:border-indigo-200 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-indigo-50 rounded-lg">
                        <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
                      </div>
                      <div>
                        <p className="font-bold text-slate-900 text-sm">{record.fileName}</p>
                        <p className="text-[10px] text-slate-500 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {record.uploadedAt?.toDate ? record.uploadedAt.toDate().toLocaleString() : '未知時間'}
                          <span className="mx-1">•</span>
                          ID: {record.uploadId}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-3">
                      <a 
                        href={record.fileUrl} 
                        target="_blank" 
                        rel="noopener noreferrer" 
                        className="px-3 py-1.5 bg-indigo-50 text-indigo-600 rounded-lg text-xs font-bold hover:bg-indigo-100 transition-colors flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" /> 下載
                      </a>
                      <button 
                        onClick={() => applyBackupData(record)}
                        className="px-3 py-1.5 bg-emerald-50 text-emerald-600 rounded-lg text-xs font-bold hover:bg-emerald-100 transition-colors flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" /> 恢復
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
