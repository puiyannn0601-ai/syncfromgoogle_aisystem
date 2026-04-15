import React, { useState, useEffect, useCallback } from 'react';
import { 
  Save, 
  Image as ImageIcon, 
  Type, 
  Layout, 
  Settings2, 
  Eye, 
  Upload, 
  Loader2, 
  CheckCircle2, 
  AlertCircle,
  MoveUp,
  MoveDown,
  Trash2,
  Plus,
  X
} from 'lucide-react';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { onAuthStateChanged } from 'firebase/auth';
import { db, storage, auth } from '../../firebase';
import { motion } from 'motion/react';

export interface WaybillField {
  key: string;
  label: string;
  enabled: boolean;
  order: number;
  fontSize: number;
  bold: boolean;
  sourceKey?: string; // New: custom mapping from source data
}

export interface WaybillTemplate {
  id?: string;
  logo: {
    enabled: boolean;
    url: string;
    width: string;
    align: 'left' | 'center' | 'right';
  };
  fields: WaybillField[];
  styles: {
    padding: string;
    border: string;
    fontFamily: string;
    backgroundColor: string;
    textColor: string;
  };
  productListStyle: 'list' | 'table';
  updatedAt?: any;
}

const DATABASE_FIELDS = [
  { value: 'orderId', label: '訂單編號 (OrderID)' },
  { value: 'name', label: '收件人 (Name)' },
  { value: 'phone', label: '電話 (Phone)' },
  { value: 'address', label: '地址 (Address)' },
  { value: 'sfNumber', label: '順豐單號 (sfNumber)' },
  { value: 'orderDate', label: '訂單日期 (orderDate)' },
  { value: 'deliveryDate', label: '配送日期 (deliveryDate)' },
  { value: 'remarks', label: '備註 (remarks)' },
  { value: 'channel', label: '渠道 (channel)' },
  { value: 'totalAmount', label: '總金額 (totalAmount)' },
  { value: 'shipMethod1', label: '發貨方式 1 (shipMethod1)' },
  { value: 'shipDate1', label: '發貨日期 1 (shipDate1)' },
  { value: 'shipLocation1', label: '發貨地點 1 (shipLocation1)' },
  { value: 'shipMethod2', label: '發貨方式 2 (shipMethod2)' },
  { value: 'shipDate2', label: '發貨日期 2 (shipDate2)' },
  { value: 'shipLocation2', label: '發貨地點 2 (shipLocation2)' },
  { value: 'shipMethod3', label: '發貨方式 3 (shipMethod3)' },
  { value: 'shipDate3', label: '發貨日期 3 (shipDate3)' },
  { value: 'shipLocation3', label: '發貨地點 3 (shipLocation3)' },
  { value: 'products', label: '產品清單 (products - 組合)' },
  { value: 'orderProductName1', label: '產品名稱 1 (orderProductName1)' },
  { value: 'orderProductQTY1', label: '產品數量 1 (orderProductQTY1)' },
  { value: 'orderProductName2', label: '產品名稱 2 (orderProductName2)' },
  { value: 'orderProductQTY2', label: '產品數量 2 (orderProductQTY2)' },
  { value: 'orderProductName3', label: '產品名稱 3 (orderProductName3)' },
  { value: 'orderProductQTY3', label: '產品數量 3 (orderProductQTY3)' },
  { value: 'gift1', label: '贈品 1 (gift1)' },
  { value: 'gift2', label: '贈品 2 (gift2)' },
  { value: 'gift3', label: '贈品 3 (gift3)' },
  { value: 'custom', label: '--- 自訂輸入 ---' }
];

const DEFAULT_TEMPLATE: WaybillTemplate = {
  logo: {
    enabled: false,
    url: '',
    width: '40mm',
    align: 'center'
  },
  fields: [
    { key: 'orderId', label: '訂單編號', enabled: true, order: 1, fontSize: 10, bold: false, sourceKey: 'orderId' },
    { key: 'waybillNo', label: '運單號', enabled: true, order: 2, fontSize: 10, bold: false, sourceKey: 'waybillNo' },
    { key: 'name', label: '收件人', enabled: true, order: 3, fontSize: 14, bold: true, sourceKey: 'name' },
    { key: 'phone', label: '電話', enabled: true, order: 4, fontSize: 14, bold: true, sourceKey: 'phone' },
    { key: 'address', label: '地址', enabled: true, order: 5, fontSize: 10, bold: false, sourceKey: 'address' },
    { key: 'productName', label: '產品名稱', enabled: true, order: 6, fontSize: 9, bold: false, sourceKey: 'orderProductName1' },
    { key: 'productQty', label: '產品數量', enabled: true, order: 7, fontSize: 9, bold: false, sourceKey: 'orderProductQTY1' },
    { key: 'shipDate', label: '發貨日期', enabled: true, order: 8, fontSize: 8, bold: false, sourceKey: 'shipDate' },
  ],
  styles: {
    padding: '10mm',
    border: '0px solid #000',
    fontFamily: 'sans-serif',
    backgroundColor: '#ffffff',
    textColor: '#000000'
  },
  productListStyle: 'list'
};

const SAMPLE_ORDER = {
  orderId: 'ORD-12345',
  waybillNo: 'WB-987654321',
  name: '張小明',
  phone: '9876 5432',
  address: '香港九龍尖沙咀彌敦道 100 號 The ONE 10 樓',
  products: [
    { name: '優質紅酒 A', qty: '2', unit: '支' },
    { name: '手工巧克力禮盒', qty: '1', unit: '盒' },
    { name: '進口起司拼盤', qty: '1', unit: '份' }
  ],
  shipDate: '2024-04-02',
  isSpecial: true
};

export const WaybillTemplateEditor: React.FC = () => {
  const [template, setTemplate] = useState<WaybillTemplate>(DEFAULT_TEMPLATE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  const [isAddingField, setIsAddingField] = useState(false);
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldKey, setNewFieldKey] = useState('');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        fetchTemplate();
      } else {
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  const fetchTemplate = async () => {
    try {
      const docRef = doc(db, 'waybill_templates', 'default');
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        setTemplate(docSnap.data() as WaybillTemplate);
      }
    } catch (error) {
      console.error("Error fetching template:", error);
      setMessage({ type: 'error', text: '獲取模板失敗，請檢查權限。' });
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      await setDoc(doc(db, 'waybill_templates', 'default'), {
        ...template,
        updatedAt: serverTimestamp()
      });
      setMessage({ type: 'success', text: '模板已成功儲存！' });
    } catch (error) {
      console.error("Error saving template:", error);
      setMessage({ type: 'error', text: '儲存失敗，請稍後再試。' });
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const storageRef = ref(storage, `waybill_logos/default_${Date.now()}`);
      await uploadBytes(storageRef, file);
      const url = await getDownloadURL(storageRef);
      setTemplate(prev => ({
        ...prev,
        logo: { ...prev.logo, url, enabled: true }
      }));
    } catch (error) {
      console.error("Error uploading logo:", error);
      alert("Logo 上傳失敗");
    } finally {
      setUploading(false);
    }
  };

  const updateField = (key: string, updates: Partial<WaybillField>) => {
    setTemplate(prev => ({
      ...prev,
      fields: prev.fields.map(f => f.key === key ? { ...f, ...updates } : f)
    }));
  };

  const moveField = (index: number, direction: 'up' | 'down') => {
    const newFields = [...template.fields];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= newFields.length) return;

    [newFields[index], newFields[targetIndex]] = [newFields[targetIndex], newFields[index]];
    
    // Update order property
    newFields.forEach((f, i) => f.order = i + 1);
    
    setTemplate(prev => ({ ...prev, fields: newFields }));
  };

  const addField = (label: string, key: string) => {
    if (!label || !key) return;
    if (template.fields.find(f => f.key === key)) {
      alert("此欄位 Key 已存在");
      return;
    }
    const newField: WaybillField = {
      key,
      label,
      enabled: true,
      order: template.fields.length + 1,
      fontSize: 10,
      bold: false,
      sourceKey: key
    };
    setTemplate(prev => ({ ...prev, fields: [...prev.fields, newField] }));
  };

  const removeField = (key: string) => {
    if (['orderId', 'name', 'phone', 'address', 'products'].includes(key)) {
      if (!confirm("這是核心欄位，確定要刪除嗎？")) return;
    }
    setTemplate(prev => ({ ...prev, fields: prev.fields.filter(f => f.key !== key) }));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto p-6">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2">
            <Layout className="w-6 h-6 text-emerald-600" />
            運單模板設置
          </h1>
          <p className="text-sm text-gray-500 mt-1">自訂 A6 尺寸運單的排版與樣式</p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 px-6 py-2.5 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 transition-all shadow-lg disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          儲存配置
        </button>
      </div>

      {message && (
        <motion.div 
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className={`mb-6 p-4 rounded-xl flex items-center gap-3 ${
            message.type === 'success' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-red-50 text-red-700 border border-red-100'
          }`}
        >
          {message.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
          <span className="font-medium">{message.text}</span>
        </motion.div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Configuration Panel */}
        <div className="space-y-8">
          {/* Logo Section */}
          <section className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
            <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
              <ImageIcon className="w-5 h-5 text-emerald-500" />
              Logo 設置
            </h2>
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <label className="relative flex-1">
                  <div className={`flex flex-col items-center justify-center p-4 border-2 border-dashed rounded-xl cursor-pointer transition-all ${uploading ? 'bg-gray-50 border-gray-200' : 'hover:bg-emerald-50 hover:border-emerald-200 border-gray-200'}`}>
                    {uploading ? (
                      <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
                    ) : (
                      <>
                        <Upload className="w-6 h-6 text-gray-400 mb-2" />
                        <span className="text-sm font-medium text-gray-600">上傳新 Logo</span>
                      </>
                    )}
                    <input type="file" className="hidden" accept="image/*" onChange={handleLogoUpload} disabled={uploading} />
                  </div>
                </label>
                {template.logo.url && (
                  <div className="w-20 h-20 rounded-xl border border-gray-100 p-2 flex items-center justify-center bg-gray-50">
                    <img src={template.logo.url} alt="Logo Preview" className="max-w-full max-h-full object-contain" />
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Logo 寬度 (mm)</label>
                  <input 
                    type="text" 
                    value={template.logo.width} 
                    onChange={(e) => setTemplate(prev => ({ ...prev, logo: { ...prev.logo, width: e.target.value } }))}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                    placeholder="例如: 40mm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase mb-1">對齊方式</label>
                  <select 
                    value={template.logo.align}
                    onChange={(e) => setTemplate(prev => ({ ...prev, logo: { ...prev.logo, align: e.target.value as any } }))}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                  >
                    <option value="left">左對齊</option>
                    <option value="center">居中</option>
                    <option value="right">右對齊</option>
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input 
                  type="checkbox" 
                  checked={template.logo.enabled} 
                  onChange={(e) => setTemplate(prev => ({ ...prev, logo: { ...prev.logo, enabled: e.target.checked } }))}
                  className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500"
                />
                <span className="text-sm font-medium text-gray-700">啟用 Logo 顯示</span>
              </label>
            </div>
          </section>

          {/* Fields Section */}
          <section className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
            <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Type className="w-5 h-5 text-emerald-500" />
              欄位與順序
            </h2>
            <div className="space-y-3">
              {template.fields.map((field, index) => (
                <div key={field.key} className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl border border-gray-100">
                  <div className="flex flex-col gap-1">
                    <button onClick={() => moveField(index, 'up')} disabled={index === 0} className="p-0.5 hover:text-emerald-600 disabled:opacity-20">
                      <MoveUp className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => moveField(index, 'down')} disabled={index === template.fields.length - 1} className="p-0.5 hover:text-emerald-600 disabled:opacity-20">
                      <MoveDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input 
                    type="checkbox" 
                    checked={field.enabled} 
                    onChange={(e) => updateField(field.key, { enabled: e.target.checked })}
                    className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500"
                  />
                  <div className="flex-1">
                    <div className="text-sm font-bold text-gray-800">{field.label}</div>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[9px] text-gray-400 font-bold uppercase">Key:</span>
                      <span className="text-[9px] text-gray-400 font-mono">{field.key}</span>
                      <span className="text-[9px] text-emerald-600 font-bold uppercase ml-2">Mapping:</span>
                      <select 
                        value={DATABASE_FIELDS.some(f => f.value === field.sourceKey) ? field.sourceKey : 'custom'}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val !== 'custom') {
                            updateField(field.key, { sourceKey: val });
                          }
                        }}
                        className="text-[9px] font-mono bg-white border border-emerald-100 rounded px-1 py-0.5 w-32 focus:ring-1 focus:ring-emerald-500 outline-none"
                      >
                        {DATABASE_FIELDS.map(f => (
                          <option key={f.value} value={f.value}>{f.label}</option>
                        ))}
                      </select>
                      {(!DATABASE_FIELDS.some(f => f.value === field.sourceKey) || field.sourceKey === 'custom') && (
                        <input 
                          type="text"
                          value={field.sourceKey === 'custom' ? '' : (field.sourceKey || '')}
                          onChange={(e) => updateField(field.key, { sourceKey: e.target.value })}
                          placeholder="Enter custom key..."
                          className="text-[9px] font-mono bg-white border border-emerald-100 rounded px-1 py-0.5 w-32 focus:ring-1 focus:ring-emerald-500 outline-none"
                        />
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex flex-col">
                      <label className="text-[10px] font-bold text-gray-400 uppercase">字體</label>
                      <input 
                        type="number" 
                        value={field.fontSize} 
                        onChange={(e) => updateField(field.key, { fontSize: parseInt(e.target.value) })}
                        className="w-12 px-1 py-0.5 bg-white border border-gray-200 rounded text-xs"
                      />
                    </div>
                    <button 
                      onClick={() => updateField(field.key, { bold: !field.bold })}
                      className={`p-1.5 rounded ${field.bold ? 'bg-emerald-100 text-emerald-700' : 'bg-white text-gray-400 border border-gray-200'}`}
                    >
                      <span className="text-xs font-black">B</span>
                    </button>
                    <button 
                      onClick={() => removeField(field.key)}
                      className="p-1.5 text-red-400 hover:bg-red-50 rounded transition-colors"
                      title="刪除欄位"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}

              {/* Add Field Button/Form */}
              {isAddingField ? (
                <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-100 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-emerald-600 uppercase mb-1">欄位名稱 (Label)</label>
                      <input 
                        type="text" 
                        value={newFieldLabel}
                        onChange={(e) => setNewFieldLabel(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-emerald-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                        placeholder="例如: 備註"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-emerald-600 uppercase mb-1">資料 Key (Key)</label>
                      <input 
                        type="text" 
                        value={newFieldKey}
                        onChange={(e) => setNewFieldKey(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-emerald-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                        placeholder="例如: remarks"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button 
                      onClick={() => setIsAddingField(false)}
                      className="px-3 py-1.5 text-xs font-bold text-gray-500 hover:text-gray-700"
                    >
                      取消
                    </button>
                    <button 
                      onClick={() => {
                        addField(newFieldLabel, newFieldKey);
                        setIsAddingField(false);
                        setNewFieldLabel('');
                        setNewFieldKey('');
                      }}
                      className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700"
                    >
                      確認新增
                    </button>
                  </div>
                </div>
              ) : (
                <button 
                  onClick={() => setIsAddingField(true)}
                  className="w-full py-3 border-2 border-dashed border-gray-200 rounded-xl text-gray-400 hover:text-emerald-600 hover:border-emerald-200 hover:bg-emerald-50 transition-all flex items-center justify-center gap-2 font-bold text-sm"
                >
                  <Plus className="w-4 h-4" />
                  新增自訂欄位
                </button>
              )}
            </div>
          </section>

          {/* Style Section */}
          <section className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
            <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Settings2 className="w-5 h-5 text-emerald-500" />
              全局樣式
            </h2>
            <div className="grid grid-cols-2 gap-6">
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">內邊距 (Padding)</label>
                <input 
                  type="text" 
                  value={template.styles.padding} 
                  onChange={(e) => setTemplate(prev => ({ ...prev, styles: { ...prev.styles, padding: e.target.value } }))}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">產品清單格式</label>
                <select 
                  value={template.productListStyle}
                  onChange={(e) => setTemplate(prev => ({ ...prev, productListStyle: e.target.value as any }))}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                >
                  <option value="list">列表 (List)</option>
                  <option value="table">表格 (Table)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">背景顏色</label>
                <div className="flex gap-2">
                  <input 
                    type="color" 
                    value={template.styles.backgroundColor} 
                    onChange={(e) => setTemplate(prev => ({ ...prev, styles: { ...prev.styles, backgroundColor: e.target.value } }))}
                    className="w-10 h-10 p-1 bg-gray-50 border border-gray-200 rounded-lg cursor-pointer"
                  />
                  <input 
                    type="text" 
                    value={template.styles.backgroundColor} 
                    onChange={(e) => setTemplate(prev => ({ ...prev, styles: { ...prev.styles, backgroundColor: e.target.value } }))}
                    className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">文字顏色</label>
                <div className="flex gap-2">
                  <input 
                    type="color" 
                    value={template.styles.textColor} 
                    onChange={(e) => setTemplate(prev => ({ ...prev, styles: { ...prev.styles, textColor: e.target.value } }))}
                    className="w-10 h-10 p-1 bg-gray-50 border border-gray-200 rounded-lg cursor-pointer"
                  />
                  <input 
                    type="text" 
                    value={template.styles.textColor} 
                    onChange={(e) => setTemplate(prev => ({ ...prev, styles: { ...prev.styles, textColor: e.target.value } }))}
                    className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm font-mono"
                  />
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Preview Panel */}
        <div className="sticky top-6">
          <div className="bg-gray-900 p-4 rounded-t-2xl flex items-center justify-between">
            <div className="flex items-center gap-2 text-white">
              <Eye className="w-4 h-4 text-emerald-400" />
              <span className="text-sm font-bold">即時預覽 (A6 尺寸)</span>
            </div>
            <div className="text-[10px] text-gray-400 font-mono">105mm x 148mm</div>
          </div>
          <div className="bg-gray-200 p-8 rounded-b-2xl flex justify-center overflow-hidden">
            {/* A6 Preview Container */}
            <div 
              className="shadow-2xl overflow-hidden"
              style={{ 
                width: '105mm', 
                height: '148mm', 
                backgroundColor: template.styles.backgroundColor,
                color: template.styles.textColor,
                padding: template.styles.padding,
                fontFamily: template.styles.fontFamily,
                border: template.styles.border,
                position: 'relative'
              }}
            >
              {/* Logo */}
              {template.logo.enabled && template.logo.url && (
                <div style={{ textAlign: template.logo.align, marginBottom: '10px' }}>
                  <img src={template.logo.url} alt="Logo" style={{ width: template.logo.width, maxWidth: '100%' }} />
                </div>
              )}

              {/* Fields */}
              <div className="space-y-3">
                {template.fields
                  .filter(f => f.enabled && f.key !== 'products')
                  .sort((a, b) => a.order - b.order)
                  .map(field => (
                    <div key={field.key}>
                      <div style={{ fontSize: '8px', opacity: 0.6, marginBottom: '2px' }}>{field.label}</div>
                      <div style={{ 
                        fontSize: `${field.fontSize}px`, 
                        fontWeight: field.bold ? 'bold' : 'normal',
                        lineHeight: 1.2
                      }}>
                        {(SAMPLE_ORDER as any)[field.key]}
                      </div>
                    </div>
                  ))}

                {/* Products Section */}
                {template.fields.find(f => (f.key === 'products' || f.key === 'productName' || f.key === 'productQty') && f.enabled) && (
                  <div className="mt-4 pt-4 border-t border-gray-100">
                    <div style={{ fontSize: '8px', opacity: 0.6, marginBottom: '5px' }}>產品清單</div>
                    {template.productListStyle === 'list' ? (
                      <div className="space-y-1">
                        {SAMPLE_ORDER.products.map((p, i) => (
                          <div key={`preview-list-${p.name}-${i}`} className="flex justify-between" style={{ fontSize: `${template.fields.find(f => f.key === 'products' || f.key === 'productName')?.fontSize || 9}px` }}>
                            <span>{p.name}</span>
                            <span className="font-bold">{p.qty} {p.unit}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-gray-100">
                            <th className="py-1 text-[8px] font-bold">產品</th>
                            <th className="py-1 text-[8px] font-bold text-right">數量</th>
                          </tr>
                        </thead>
                        <tbody>
                          {SAMPLE_ORDER.products.map((p, i) => (
                            <tr key={`preview-table-${p.name}-${i}`} className="border-b border-gray-50 last:border-0">
                              <td className="py-1" style={{ fontSize: `${template.fields.find(f => f.key === 'products' || f.key === 'productName')?.fontSize || 9}px` }}>{p.name}</td>
                              <td className="py-1 text-right font-bold" style={{ fontSize: `${template.fields.find(f => f.key === 'products' || f.key === 'productName')?.fontSize || 9}px` }}>{p.qty} {p.unit}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>

              <div className="absolute bottom-4 left-0 right-0 text-center opacity-30" style={{ fontSize: '7px' }}>
                {/* Invoice Master 系統生成 - DELETED */}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
