import React, { useState, useEffect } from 'react';
import { X, Save, RefreshCw, Settings } from 'lucide-react';
import { ProfileMapping } from './ProfileMappingSettings';

interface ProfileMappingModalProps {
  isOpen: boolean;
  onClose: () => void;
  availableColumns: string[];
  currentMapping: ProfileMapping | null;
  onSave: (mapping: any) => void;
  showRepairButton?: boolean;
  onRepair?: (mapping: any) => void;
  isRepairing?: boolean;
}

export const ProfileMappingModal = ({ 
  isOpen, 
  onClose, 
  availableColumns, 
  currentMapping, 
  onSave,
  showRepairButton,
  onRepair,
  isRepairing
}: ProfileMappingModalProps) => {
  const [basicMappings, setBasicMappings] = useState<Record<string, string>>({});
  const [prefixSettings, setPrefixSettings] = useState({
    orderProductNamePrefix: 'OrderProductName',
    orderProductQtyPrefix: 'OrderProductQTY',
    shippingDatePrefix: 'shipDate',
    shippingMethodPrefix: 'shipMethod',
    shippingLocationPrefix: 'shipLocation',
    shippingProductPrefix: '{stage}shipproducts',
    giftField: 'giftList'
  });

  useEffect(() => {
    if (currentMapping) {
      setBasicMappings(currentMapping.basicFields || {});
      setPrefixSettings({
        orderProductNamePrefix: currentMapping.orderProductNamePrefix || 'OrderProductName',
        orderProductQtyPrefix: currentMapping.orderProductQtyPrefix || 'OrderProductQTY',
        shippingDatePrefix: currentMapping.shippingDatePrefix || 'shipDate',
        shippingMethodPrefix: currentMapping.shippingMethodPrefix || 'shipMethod',
        shippingLocationPrefix: currentMapping.shippingLocationPrefix || 'shipLocation',
        shippingProductPrefix: currentMapping.shippingProductPrefix || '{stage}shipproducts',
        giftField: currentMapping.giftField || 'giftList'
      });
    }
  }, [currentMapping, isOpen]);
  
  // 基本資料欄位列表（系統 UI 文字）
  const basicFields = [
    { key: 'orderId', label: '訂單編號' },
    { key: 'name', label: '客戶姓名' },
    { key: 'phone', label: '電話' },
    { key: 'address', label: '地址' },
    { key: 'remarks', label: '備註' },
    { key: 'countryCode', label: '國家代碼' },
    { key: 'channel', label: '渠道' },
    { key: 'orderDate', label: '訂單日期' },
    { key: 'description', label: '描述' }
  ];
  
  if (!isOpen) return null;
  
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">
        <div className="p-6 border-b flex justify-between items-center bg-purple-50">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-purple-600" />
            <h2 className="text-xl font-serif">頁面欄位映射配置</h2>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-white rounded-full transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
        
        <div className="flex-1 overflow-y-auto p-6 space-y-8">
          {/* 基本資料映射 */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <div className="w-1 h-4 bg-purple-600 rounded-full"></div>
              <h3 className="text-sm font-bold uppercase tracking-widest text-gray-600">基本資料映射</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
              {basicFields.map(field => (
                <div key={field.key} className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold uppercase text-gray-400 px-1">{field.label}</span>
                  <select 
                    className="w-full p-2 bg-gray-50 rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-purple-500/20 outline-none"
                    value={basicMappings[field.key] || ''}
                    onChange={(e) => setBasicMappings(prev => ({ ...prev, [field.key]: e.target.value }))}
                  >
                    <option value="">-- 選擇欄位 --</option>
                    {availableColumns.map(col => (
                      <option key={col} value={col}>{col}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
          
          {/* 前綴設定 */}
          <div className="border-t border-gray-100 pt-6">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-1 h-4 bg-purple-600 rounded-full"></div>
              <h3 className="text-sm font-bold uppercase tracking-widest text-gray-600">欄位前綴與特殊欄位設定</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold uppercase text-gray-400 px-1">產品名稱前綴</label>
                <input 
                  type="text" 
                  className="w-full p-2 bg-gray-50 rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-purple-500/20 outline-none"
                  value={prefixSettings.orderProductNamePrefix}
                  onChange={(e) => setPrefixSettings(prev => ({ ...prev, orderProductNamePrefix: e.target.value }))}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold uppercase text-gray-400 px-1">產品數量前綴</label>
                <input 
                  type="text" 
                  className="w-full p-2 bg-gray-50 rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-purple-500/20 outline-none"
                  value={prefixSettings.orderProductQtyPrefix}
                  onChange={(e) => setPrefixSettings(prev => ({ ...prev, orderProductQtyPrefix: e.target.value }))}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold uppercase text-gray-400 px-1">發貨日期前綴</label>
                <input 
                  type="text" 
                  className="w-full p-2 bg-gray-50 rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-purple-500/20 outline-none"
                  value={prefixSettings.shippingDatePrefix}
                  onChange={(e) => setPrefixSettings(prev => ({ ...prev, shippingDatePrefix: e.target.value }))}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold uppercase text-gray-400 px-1">發貨方式前綴</label>
                <input 
                  type="text" 
                  className="w-full p-2 bg-gray-50 rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-purple-500/20 outline-none"
                  value={prefixSettings.shippingMethodPrefix}
                  onChange={(e) => setPrefixSettings(prev => ({ ...prev, shippingMethodPrefix: e.target.value }))}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold uppercase text-gray-400 px-1">發貨地點前綴</label>
                <input 
                  type="text" 
                  className="w-full p-2 bg-gray-50 rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-purple-500/20 outline-none"
                  value={prefixSettings.shippingLocationPrefix}
                  onChange={(e) => setPrefixSettings(prev => ({ ...prev, shippingLocationPrefix: e.target.value }))}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold uppercase text-gray-400 px-1">發貨產品前綴 (可用 {"{stage}"})</label>
                <input 
                  type="text" 
                  className="w-full p-2 bg-gray-50 rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-purple-500/20 outline-none"
                  value={prefixSettings.shippingProductPrefix}
                  onChange={(e) => setPrefixSettings(prev => ({ ...prev, shippingProductPrefix: e.target.value }))}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold uppercase text-gray-400 px-1">贈品欄位名稱</label>
                <input 
                  type="text" 
                  className="w-full p-2 bg-gray-50 rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-purple-500/20 outline-none"
                  value={prefixSettings.giftField}
                  onChange={(e) => setPrefixSettings(prev => ({ ...prev, giftField: e.target.value }))}
                />
              </div>
            </div>
          </div>
        </div>
        
        <div className="p-6 border-t flex justify-end gap-3 bg-gray-50">
          <button onClick={onClose} className="px-6 py-2 bg-gray-200 text-gray-600 rounded-xl font-bold hover:bg-gray-300 transition-colors">取消</button>
          
          {showRepairButton && (
            <button 
              onClick={() => {
                if (onRepair) {
                  onRepair({
                    basicFields: basicMappings,
                    ...prefixSettings
                  });
                }
              }}
              disabled={isRepairing}
              className="px-6 py-2 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 disabled:opacity-50 flex items-center gap-2"
            >
              {isRepairing && <RefreshCw className="w-4 h-4 animate-spin" />}
              儲存並修復數據
            </button>
          )}

          <button 
            onClick={() => {
              onSave({
                basicFields: basicMappings,
                ...prefixSettings
              });
              onClose();
            }}
            className="px-6 py-2 bg-purple-600 text-white rounded-xl font-bold hover:bg-purple-700 transition-all shadow-lg shadow-purple-200"
          >
            儲存配置
          </button>
        </div>
      </div>
    </div>
  );
};
