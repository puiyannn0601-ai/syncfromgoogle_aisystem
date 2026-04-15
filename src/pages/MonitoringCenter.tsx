import React from 'react';
import { Monitor } from '../components/Monitor/Monitor';
import { ProfileMappingSettings } from '../components/ProfileMappingSettings';
import { 
  Activity, 
  Package, 
  Users, 
  AlertTriangle, 
  Settings,
  Database,
  Truck,
  Plus,
  X,
  Shield,
  History
} from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '../lib/utils';

interface MonitoringCenterProps {
  userProfile: any;
  records: any[];
  mergedData: any[];
  editedMergedData: any[];
  mergerImportData: any[];
  mergerExportData: any[];
  timeTreeImportData: any[];
  timeTreeExportData: any[];
  outOfStockProducts: any[];
  stockInput: string;
  setStockInput: (val: string) => void;
  stockPeriod: string;
  setStockPeriod: (val: string) => void;
  updateStockList: (input: string, period: string) => void;
  deleteFromStockList: (name: string) => void;
  isSyncingStock: boolean;
  productUnitMapping: Record<string, string>;
  unitMappingInput: { name: string, unit: string };
  setUnitMappingInput: (val: { name: string, unit: string }) => void;
  updateProductUnitMapping: (name: string, unit: string) => void;
  deleteProductUnitMapping: (name: string) => void;
  runInventoryMigration: () => void;
  deliveryQuotaRules: Record<string, number>;
  updateDeliveryQuotaRules: (rules: Record<string, number>) => void;
  csNames: string[];
  newCsName: string;
  setNewCsName: (val: string) => void;
  updateCsNames: (names: string[]) => void;
  shipmentMethods: string[];
  updateShipmentMethods: (methods: string[]) => Promise<void>;
  newShipmentMethod: string;
  setNewShipmentMethod: (val: string) => void;
  storeList: string[];
  updateStoreList: (stores: string[]) => Promise<void>;
  newStoreName: string;
  setNewStoreName: (val: string) => void;
  view: string;
  setView: (view: any) => void;
  enableProfileMapping: boolean;
  setEnableProfileMapping: (val: boolean) => void;
  availableColumns: string[];
  loadAvailableColumns: () => void;
  setShowMappingModal: (val: boolean) => void;
  setShowChannelSelector: (val: any) => void;
  setShowTimeTreeModal: (val: boolean) => void;
  resetProfileMapping: () => void;
  showStockManager: boolean;
  setShowStockManager: (val: boolean) => void;
  autoArchiveEnabled: boolean;
  setAutoArchiveEnabled: (val: boolean) => void;
}

export default function MonitoringCenter(props: MonitoringCenterProps) {
  const {
    userProfile,
    mergedData,
    editedMergedData,
    mergerImportData,
    mergerExportData,
    timeTreeImportData,
    timeTreeExportData,
    outOfStockProducts,
    stockInput,
    setStockInput,
    stockPeriod,
    setStockPeriod,
    updateStockList,
    deleteFromStockList,
    isSyncingStock,
    productUnitMapping,
    unitMappingInput,
    setUnitMappingInput,
    updateProductUnitMapping,
    deleteProductUnitMapping,
    runInventoryMigration,
    deliveryQuotaRules,
    updateDeliveryQuotaRules,
    csNames,
    newCsName,
    setNewCsName,
    updateCsNames,
    shipmentMethods,
    updateShipmentMethods,
    newShipmentMethod,
    setNewShipmentMethod,
    storeList,
    updateStoreList,
    newStoreName,
    setNewStoreName,
    view,
    setView,
    enableProfileMapping,
    setEnableProfileMapping,
    availableColumns,
    loadAvailableColumns,
    setShowMappingModal,
    setShowChannelSelector,
    setShowTimeTreeModal,
    resetProfileMapping,
    showStockManager,
    setShowStockManager,
    autoArchiveEnabled,
    setAutoArchiveEnabled
  } = props;

  return (
    <div className="p-8 space-y-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-serif font-bold text-[#1A1A1A]">監控中心 Monitoring Center</h1>
          <p className="text-sm text-[#5A5A40] opacity-60 mt-1">管理庫存、贈品、配送規則及系統維護。</p>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={() => setView(view === 'monitor' ? 'list' : 'monitor')}
            className={cn(
              "px-6 py-3 rounded-2xl text-sm font-bold transition-all flex items-center gap-2 shadow-sm",
              view === 'monitor' ? "bg-emerald-600 text-white shadow-emerald-200" : "bg-white border border-[#E5E5E0] text-[#5A5A40] hover:bg-[#F5F5F0]"
            )}
          >
            <Activity className="w-5 h-5" />
            📋 訂單監控
          </button>
          <button 
            onClick={() => setView(view === 'audit' ? 'list' : 'audit')}
            className={cn(
              "px-6 py-3 rounded-2xl text-sm font-bold transition-all flex items-center gap-2 shadow-sm",
              view === 'audit' ? "bg-[#5A5A40] text-white shadow-[#5A5A40]/20" : "bg-white border border-[#E5E5E0] text-[#5A5A40] hover:bg-[#F5F5F0]"
            )}
          >
            <History className="w-5 h-5" />
            📜 審計追蹤
          </button>
        </div>
      </header>

      {view === 'monitor' && (
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-[32px] p-0 shadow-sm border border-[#E5E5E0] overflow-hidden min-h-[600px]"
        >
          <Monitor userProfile={userProfile} />
        </motion.div>
      )}

      <div className="space-y-8">
        {/* 1. Field Mapping Configuration (Top) */}
        <div className="bg-white rounded-[32px] p-8 shadow-sm border border-[#E5E5E0] space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-purple-100 rounded-xl flex items-center justify-center">
              <Settings className="w-6 h-6 text-purple-600" />
            </div>
            <div>
              <h2 className="text-xl font-serif font-bold">📋 欄位映射配置 Field Mapping Configuration</h2>
              <p className="text-xs text-[#5A5A40] opacity-50 uppercase tracking-widest font-bold">適用於 Online Invoice, Offline Receipt, Excel Merge</p>
            </div>
          </div>
          
          <div className="pt-6 border-t border-[#F5F5F0]">
            <ProfileMappingSettings 
              mergedData={mergedData} 
              editedMergedData={editedMergedData}
              mergerImportData={mergerImportData}
              mergerExportData={mergerExportData}
              timeTreeImportData={timeTreeImportData}
              timeTreeExportData={timeTreeExportData}
            />
          </div>
        </div>

        {/* 2. Upload Channels (Middle) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <button 
            onClick={() => setShowChannelSelector({ files: [] })}
            className="bg-white rounded-[32px] p-6 shadow-sm border border-[#E5E5E0] flex flex-col items-center text-center gap-4 hover:border-emerald-200 transition-all group"
          >
            <div className="w-16 h-16 bg-emerald-50 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform">
              <Activity className="w-8 h-8 text-emerald-600" />
            </div>
            <div>
              <h3 className="font-bold text-lg">Online Invoice</h3>
              <p className="text-xs text-[#5A5A40] opacity-60">AI 提取圖片/PDF 數據</p>
            </div>
          </button>
          <button 
            onClick={() => setShowChannelSelector({ files: [] })}
            className="bg-white rounded-[32px] p-6 shadow-sm border border-[#E5E5E0] flex flex-col items-center text-center gap-4 hover:border-amber-200 transition-all group"
          >
            <div className="w-16 h-16 bg-amber-50 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform">
              <Truck className="w-8 h-8 text-amber-600" />
            </div>
            <div>
              <h3 className="font-bold text-lg">Offline Receipt</h3>
              <p className="text-xs text-[#5A5A40] opacity-60">OCR + AI 提取門市收據</p>
            </div>
          </button>
          <button 
            onClick={() => setShowTimeTreeModal(true)}
            className="bg-white rounded-[32px] p-6 shadow-sm border border-[#E5E5E0] flex flex-col items-center text-center gap-4 hover:border-blue-200 transition-all group"
          >
            <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform">
              <Database className="w-8 h-8 text-blue-600" />
            </div>
            <div>
              <h3 className="font-bold text-lg">Excel Merge</h3>
              <p className="text-xs text-[#5A5A40] opacity-60">上載 Excel 並進行欄位映射</p>
            </div>
          </button>
        </div>

        {/* 3. Data Maintenance & Repair (Bottom) */}
        <div className="bg-white rounded-[32px] p-8 shadow-sm border border-[#E5E5E0] space-y-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-amber-100 rounded-xl flex items-center justify-center">
                <Shield className="w-6 h-6 text-amber-600" />
              </div>
              <div>
                <h2 className="text-xl font-serif font-bold">數據維護與修復 Data Maintenance & Repair</h2>
                <p className="text-xs text-[#5A5A40] opacity-50 uppercase tracking-widest font-bold">System Maintenance & Rules</p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 px-4 py-2 bg-[#F5F5F0] rounded-xl border border-[#E5E5E0]">
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40]">每日自動存檔</span>
                <button
                  onClick={() => setAutoArchiveEnabled(!autoArchiveEnabled)}
                  className={cn(
                    "w-10 h-5 rounded-full transition-colors relative",
                    autoArchiveEnabled ? "bg-emerald-500" : "bg-gray-300"
                  )}
                >
                  <div className={cn(
                    "absolute top-1 w-3 h-3 bg-white rounded-full transition-all",
                    autoArchiveEnabled ? "right-1" : "left-1"
                  )} />
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Delivery Quota Rules */}
            <div className="p-6 bg-emerald-50/50 rounded-3xl border border-emerald-100 space-y-4">
              <div className="flex items-center gap-2 text-emerald-600">
                <Truck className="w-4 h-4" />
                <h3 className="text-xs font-bold uppercase tracking-widest">每日排單數量上限 (Delivery Quota)</h3>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                {['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map(day => (
                  <div key={day} className="space-y-1">
                    <label className="text-[9px] font-bold uppercase text-emerald-600/60 block text-center">{day.slice(0, 3)}</label>
                    <input 
                      type="number"
                      value={deliveryQuotaRules[day] ?? (day === 'sunday' ? 0 : (day === 'saturday' ? 30 : 40))}
                      onChange={(e) => {
                        const val = parseInt(e.target.value);
                        updateDeliveryQuotaRules({ ...deliveryQuotaRules, [day]: isNaN(val) ? 0 : val });
                      }}
                      className="w-full bg-white border-none rounded-lg px-1 py-1.5 text-[10px] text-center font-bold focus:ring-2 focus:ring-emerald-400/20 shadow-sm"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* CS Management */}
            <div className="p-6 bg-amber-50/50 rounded-3xl border border-amber-100 space-y-4">
              <div className="flex items-center gap-2 text-amber-600">
                <Users className="w-4 h-4" />
                <h3 className="text-xs font-bold uppercase tracking-widest">CS 名單管理 (CS List)</h3>
              </div>
              <div className="flex gap-2">
                <input 
                  type="text"
                  value={newCsName}
                  onChange={(e) => setNewCsName(e.target.value)}
                  placeholder="New CS Name"
                  className="flex-1 bg-white border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-amber-400/20 shadow-sm"
                />
                <button 
                  onClick={() => {
                    if (newCsName.trim()) {
                      updateCsNames([...csNames, newCsName.trim()]);
                      setNewCsName('');
                    }
                  }}
                  className="px-4 py-2 bg-amber-600 text-white rounded-xl text-xs font-bold hover:bg-amber-700 shadow-sm"
                >
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-2 max-h-[100px] overflow-y-auto p-1">
                {csNames.map((name, i) => (
                  <div key={`cs-${name}-${i}`} className="flex items-center gap-2 px-3 py-1.5 bg-white text-amber-600 text-[10px] font-bold uppercase rounded-xl border border-amber-200 group shadow-sm">
                    <span>{name}</span>
                    <button 
                      onClick={() => updateCsNames(csNames.filter(n => n !== name))}
                      className="opacity-0 group-hover:opacity-100 transition-opacity hover:text-red-500"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Shipping Method Management */}
            <div className="p-6 bg-blue-50/50 rounded-3xl border border-blue-100 space-y-4">
              <div className="flex items-center gap-2 text-blue-600">
                <Truck className="w-4 h-4" />
                <h3 className="text-xs font-bold uppercase tracking-widest">發貨方式管理 (Shipping Methods)</h3>
              </div>
              <div className="flex gap-2">
                <input 
                  type="text"
                  value={newShipmentMethod}
                  onChange={(e) => setNewShipmentMethod(e.target.value)}
                  placeholder="e.g. SF, Lalamove"
                  className="flex-1 bg-white border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-blue-400/20 shadow-sm"
                />
                <button 
                  onClick={() => {
                    if (newShipmentMethod.trim()) {
                      updateShipmentMethods([...shipmentMethods, newShipmentMethod.trim()]);
                      setNewShipmentMethod('');
                    }
                  }}
                  className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 shadow-sm"
                >
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-2 max-h-[100px] overflow-y-auto p-1">
                {shipmentMethods.map((method, i) => (
                  <div key={`shipment-${method}-${i}`} className="flex items-center gap-2 px-3 py-1.5 bg-white text-blue-600 text-[10px] font-bold uppercase rounded-xl border border-blue-200 group shadow-sm">
                    <span>{method}</span>
                    <button 
                      onClick={() => updateShipmentMethods(shipmentMethods.filter(m => m !== method))}
                      className="opacity-0 group-hover:opacity-100 transition-opacity hover:text-red-500"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Store List Management */}
            <div className="p-6 bg-indigo-50/50 rounded-3xl border border-indigo-100 space-y-4">
              <div className="flex items-center gap-2 text-indigo-600">
                <Database className="w-4 h-4" />
                <h3 className="text-xs font-bold uppercase tracking-widest">門市名單管理 (Store List)</h3>
              </div>
              <div className="flex gap-2">
                <input 
                  type="text"
                  value={newStoreName}
                  onChange={(e) => setNewStoreName(e.target.value)}
                  placeholder="New Store Name"
                  className="flex-1 bg-white border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-indigo-400/20 shadow-sm"
                />
                <button 
                  onClick={() => {
                    if (newStoreName.trim()) {
                      updateStoreList([...storeList, newStoreName.trim()]);
                      setNewStoreName('');
                    }
                  }}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 shadow-sm"
                >
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-2 max-h-[100px] overflow-y-auto p-1">
                {storeList.map((store, i) => (
                  <div key={`store-${store}-${i}`} className="flex items-center gap-2 px-3 py-1.5 bg-white text-indigo-600 text-[10px] font-bold uppercase rounded-xl border border-indigo-200 group shadow-sm">
                    <span>{store}</span>
                    <button 
                      onClick={() => updateStoreList(storeList.filter(s => s !== store))}
                      className="opacity-0 group-hover:opacity-100 transition-opacity hover:text-red-500"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Product Unit Pairing */}
            <div className="p-6 bg-purple-50/50 rounded-3xl border border-purple-100 space-y-4">
              <div className="flex items-center gap-2 text-purple-600">
                <Package className="w-4 h-4" />
                <h3 className="text-xs font-bold uppercase tracking-widest">產品量詞配對表 (Unit Pairing)</h3>
              </div>
              <div className="flex gap-2">
                <input 
                  type="text"
                  value={unitMappingInput.name}
                  onChange={(e) => setUnitMappingInput({ ...unitMappingInput, name: e.target.value })}
                  placeholder="產品名稱"
                  className="flex-1 bg-white border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-purple-400/20 shadow-sm"
                />
                <select 
                  value={unitMappingInput.unit}
                  onChange={(e) => setUnitMappingInput({ ...unitMappingInput, unit: e.target.value })}
                  className="bg-white border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-purple-400/20 shadow-sm"
                >
                  <option value="包">包</option>
                  <option value="盒">盒</option>
                  <option value="支">支</option>
                  <option value="罐">罐</option>
                </select>
                <button 
                  onClick={() => updateProductUnitMapping(unitMappingInput.name, unitMappingInput.unit)}
                  className="px-4 py-2 bg-purple-600 text-white rounded-xl text-xs font-bold hover:bg-purple-700 transition-colors shadow-sm"
                >
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-2 max-h-[100px] overflow-y-auto p-1">
                {Object.entries(productUnitMapping).map(([name, unit], i) => (
                  <div key={`unit-${name}-${i}`} className="flex items-center gap-2 px-3 py-1.5 bg-white text-purple-600 text-[10px] font-bold uppercase rounded-xl border border-purple-200 group shadow-sm">
                    <span>{name} → {unit}</span>
                    <button 
                      onClick={() => deleteProductUnitMapping(name)}
                      className="opacity-0 group-hover:opacity-100 transition-opacity hover:text-red-500"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Out of Stock Warning */}
            <div className="p-6 bg-red-50/50 rounded-3xl border border-red-100 space-y-4">
              <div className="flex items-center gap-2 text-red-600">
                <AlertTriangle className="w-4 h-4" />
                <h3 className="text-xs font-bold uppercase tracking-widest">缺貨警報名單 (Out-of-Stock Warning)</h3>
              </div>
              <div className="space-y-3">
                <div className="flex flex-col md:flex-row gap-2">
                  <input 
                    type="text"
                    value={stockInput}
                    onChange={(e) => setStockInput(e.target.value)}
                    placeholder="產品名稱 (逗號分隔)"
                    className="flex-1 bg-white border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-red-400/20 shadow-sm"
                  />
                  <input 
                    type="date"
                    value={stockPeriod}
                    onChange={(e) => setStockPeriod(e.target.value)}
                    className="bg-white border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-red-400/20 shadow-sm"
                  />
                  <button 
                    onClick={() => updateStockList(stockInput, stockPeriod)}
                    disabled={isSyncingStock}
                    className="px-4 py-2 bg-red-600 text-white rounded-xl text-xs font-bold hover:bg-red-700 transition-all disabled:opacity-50 shadow-sm"
                  >
                    Add
                  </button>
                </div>
                <div className="flex flex-wrap gap-2 max-h-[100px] overflow-y-auto p-1">
                  {outOfStockProducts.length > 0 ? (
                    outOfStockProducts.map((p, i) => (
                      <div key={`${p.name}-${i}`} className="flex items-center gap-2 px-3 py-1.5 bg-white text-red-600 text-[10px] font-bold uppercase rounded-xl border border-red-200 group shadow-sm">
                        <span>{p.name} {p.period && `(Until: ${p.period})`}</span>
                        <button 
                          onClick={() => deleteFromStockList(p.name)}
                          className="opacity-0 group-hover:opacity-100 transition-opacity hover:text-red-800"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-red-400 opacity-60 italic">No products in list.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
