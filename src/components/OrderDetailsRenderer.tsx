import React, { useState, useEffect, useMemo, useRef, useCallback, memo } from 'react';
import { 
  Settings, RefreshCw, Save, RotateCcw, AlertCircle, AlertTriangle, 
  ChevronDown, ChevronUp, Package, Truck, Gift, Layout, Info, 
  Plus, Search, Check, Clock, User as UserIcon, FileText, X, Star,
  Download, CheckCircle2, Loader2, Globe, Store, ChevronRight, Trash2, Pencil
} from 'lucide-react';
import { doc, getDoc, updateDoc, collection, getDocs, query, where, addDoc, serverTimestamp, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { cn } from '../lib/utils';
import { getFirstShipmentDate, applyFirstShipmentDate } from '../utils/shipmentDate';
import { motion, AnimatePresence } from 'motion/react';
import { 
  getCaseInsensitiveValue, 
  parseQuantityWithUnit, 
  calculateRemaining,
  formatDate
} from '../App';
import { ProfileMapping, DEFAULT_MAPPING } from './ProfileMappingSettings';

// --- Sub-components ---

const Card = memo(({ title, icon: Icon, children, footer, action }: any) => (
  <div className="bg-white rounded-[24px] border border-[#E5E5E0] shadow-sm overflow-hidden flex flex-col">
    <div className="px-6 py-4 border-b border-[#F5F5F0] flex items-center justify-between bg-[#FBFBFA]">
      <div className="flex items-center gap-3">
        {Icon && <Icon className="w-5 h-5 text-[#5A5A40]" />}
        <h3 className="font-bold text-[#5A5A40] text-sm uppercase tracking-widest">{title}</h3>
      </div>
      {action && <div>{action}</div>}
    </div>
    <div className="p-6 flex-1">
      {children}
    </div>
    {footer && (
      <div className="px-6 py-4 bg-[#FBFBFA] border-t border-[#F5F5F0]">
        {footer}
      </div>
    )}
  </div>
));

const normalizeDateForInput = (value: any): string => {
  if (!value) return '';
  
  // 如果已經是 YYYY-MM-DD 格式
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    return value.split('T')[0];
  }
  
  // Excel 序列號轉換
  if (typeof value === 'number' && value > 40000 && value < 60000) {
    const date = new Date((value - 25569) * 86400000);
    return date.toISOString().split('T')[0];
  }
  
  // 嘗試解析其他格式
  const date = new Date(value);
  if (!isNaN(date.getTime())) {
    return date.toISOString().split('T')[0];
  }
  
  return '';
};

const Field = memo(({ 
  label, 
  value, 
  onChange, 
  fieldKey, 
  isEditable = true, 
  type = "text", 
  fullWidth = false,
  options = [],
  allowCustom = true,
  hasStar = false,
  onRepair = null,
  forceSelection = false
}: any) => {
  const [isFocused, setIsFocused] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [showCustomInput, setShowCustomInput] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const isExcelSerial = (val: any) => {
    const num = Number(val);
    return !isNaN(num) && num > 40000 && num < 60000;
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowOptions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const displayValue = useMemo(() => {
    if (type === 'date') {
      return normalizeDateForInput(value);
    }
    return value === undefined || value === null ? '' : String(value);
  }, [value, type]);

  return (
    <div className={cn("space-y-1.5 relative", fullWidth ? "col-span-full" : "")} ref={dropdownRef}>
      <div className="flex items-center justify-between">
        <label className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-50 flex items-center gap-1">
          {label}
          {hasStar && <span className="text-amber-500">*</span>}
        </label>
        {isEditable && onRepair && isExcelSerial(value) && (
          <button 
            type="button"
            onClick={() => onRepair(fieldKey, label, value)}
            className="text-[9px] font-bold text-amber-600 hover:text-amber-700 flex items-center gap-1 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-100 transition-colors"
          >
            <Settings className="w-2.5 h-2.5" /> 智能修復
          </button>
        )}
      </div>
      
      <div className="relative">
        {type === 'textarea' ? (
          <textarea 
            value={displayValue}
            onChange={(e) => onChange?.(fieldKey, e.target.value)}
            disabled={!isEditable}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            rows={3}
            className={cn(
              "w-full px-4 py-3 bg-[#F5F5F0] rounded-xl text-sm font-medium transition-all focus:outline-none focus:ring-2 focus:ring-[#5A5A40]/10 resize-none",
              !isEditable && "bg-gray-50 text-gray-700 cursor-not-allowed opacity-70",
              isFocused && isEditable && "bg-white shadow-sm ring-2 ring-[#5A5A40]/10"
            )}
          />
        ) : forceSelection ? (
          <div className="relative">
            <select
              value={displayValue}
              onChange={(e) => onChange?.(fieldKey, e.target.value)}
              disabled={!isEditable}
              className={cn(
                "w-full px-4 py-3 bg-[#F5F5F0] rounded-xl text-sm font-medium transition-all focus:outline-none focus:ring-2 focus:ring-[#5A5A40]/10 appearance-none cursor-pointer",
                !isEditable && "bg-gray-50 text-gray-700 cursor-not-allowed opacity-70",
                isFocused && isEditable && "bg-white shadow-sm ring-2 ring-[#5A5A40]/10"
              )}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
            >
              <option value="">-- 請選擇 --</option>
              {options.map((opt: string, oIdx: number) => (
                <option key={`opt-${fieldKey}-${opt}-${oIdx}`} value={opt}>{opt}</option>
              ))}
            </select>
            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none opacity-40">
              <ChevronDown className="w-4 h-4" />
            </div>
          </div>
        ) : (
          <div className="relative">
            {showCustomInput ? (
              <div className="flex gap-2">
                <input 
                  type={type}
                  value={displayValue}
                  onChange={(e) => onChange?.(fieldKey, e.target.value)}
                  disabled={!isEditable}
                  autoFocus
                  onFocus={() => setIsFocused(true)}
                  onBlur={() => setIsFocused(false)}
                  className={cn(
                    "flex-1 px-4 py-3 bg-white rounded-xl text-sm font-medium transition-all focus:outline-none focus:ring-2 focus:ring-[#5A5A40]/10 shadow-sm ring-2 ring-[#5A5A40]/10",
                    !isEditable && "bg-gray-50 text-gray-700 cursor-not-allowed opacity-70"
                  )}
                />
                <button
                  type="button"
                  onClick={() => setShowCustomInput(false)}
                  className="px-3 bg-gray-100 hover:bg-gray-200 rounded-xl text-xs font-bold text-gray-500 transition-all"
                >
                  返回列表
                </button>
              </div>
            ) : (
              <div className="relative">
                <input 
                  type={type}
                  value={displayValue}
                  onChange={(e) => onChange?.(fieldKey, e.target.value)}
                  disabled={!isEditable}
                  onFocus={() => {
                    setIsFocused(true);
                    if (options.length > 0) setShowOptions(true);
                  }}
                  onBlur={() => setIsFocused(false)}
                  className={cn(
                    "w-full px-4 py-3 bg-[#F5F5F0] rounded-xl text-sm font-medium transition-all focus:outline-none focus:ring-2 focus:ring-[#5A5A40]/10",
                    !isEditable && "bg-gray-50 text-gray-700 cursor-not-allowed opacity-70",
                    isFocused && isEditable && "bg-white shadow-sm ring-2 ring-[#5A5A40]/10"
                  )}
                />
                {isEditable && options.length > 0 && showOptions && (
                  <div className="absolute z-50 w-full mt-1 bg-white border border-[#E5E5E0] rounded-xl shadow-xl overflow-hidden max-h-48 overflow-y-auto">
                    {options.map((opt: string, oIdx: number) => (
                      <button
                        key={`btn-opt-${fieldKey}-${opt}-${oIdx}`}
                        type="button"
                        onClick={() => {
                          onChange?.(fieldKey, opt);
                          setShowOptions(false);
                        }}
                        className="w-full px-4 py-2 text-left text-sm hover:bg-[#F5F5F0] transition-colors font-medium text-[#5A5A40]"
                      >
                        {opt}
                      </button>
                    ))}
                    {allowCustom && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowCustomInput(true);
                          setShowOptions(false);
                        }}
                        className="w-full px-4 py-2 text-left text-sm hover:bg-amber-50 transition-colors font-bold text-amber-600 border-t border-amber-100 flex items-center gap-2"
                      >
                        <Pencil className="w-3 h-3" /> ✏️ 手動輸入...
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

const ProductItem = memo(({ index, nameKey, qtyKey, unitKey, specialKey, nameValue, qtyValue, unitValue, isSpecial, onChange, isEditable }: any) => (
  <div className="w-full p-4 bg-[#FBFBFA] rounded-2xl border border-[#F5F5F0] group hover:border-[#E5E5E0] transition-all">
    <div className="flex flex-col md:flex-row gap-4 items-start md:items-center">
      <div className="w-8 h-8 bg-white rounded-lg border border-[#E5E5E0] flex items-center justify-center text-[10px] font-bold text-[#5A5A40] shadow-sm shrink-0">
        {index}
      </div>
      <div className="flex-1 w-full">
        <textarea 
          value={nameValue || ''}
          placeholder="產品名稱"
          disabled={!isEditable}
          rows={1}
          onChange={(e) => {
            onChange?.(nameKey, e.target.value);
            e.target.style.height = 'auto';
            e.target.style.height = e.target.scrollHeight + 'px';
          }}
          className={cn(
            "w-full px-3 py-2 bg-white rounded-lg text-sm font-bold border border-[#E5E5E0] focus:outline-none focus:ring-2 focus:ring-[#5A5A40]/10 resize-none overflow-hidden",
            !isEditable && "bg-gray-50 text-gray-700 opacity-70"
          )}
          onFocus={(e) => {
            e.target.style.height = 'auto';
            e.target.style.height = e.target.scrollHeight + 'px';
          }}
        />
      </div>
      <div className="flex items-center gap-3 shrink-0">
        <div className="flex items-center gap-2">
          <input 
            type="text"
            value={qtyValue || ''}
            placeholder="數量"
            disabled={!isEditable}
            onChange={(e) => onChange?.(qtyKey, e.target.value)}
            className={cn(
              "w-20 px-3 py-2 bg-white rounded-lg text-sm font-bold border border-[#E5E5E0] focus:outline-none focus:ring-2 focus:ring-[#5A5A40]/10 text-center",
              !isEditable && "bg-gray-50 text-gray-700 opacity-70"
            )}
          />
          <input 
            type="text"
            value={unitValue || ''}
            placeholder="單位"
            disabled={!isEditable}
            onChange={(e) => onChange?.(unitKey, e.target.value)}
            className={cn(
              "w-20 px-3 py-2 bg-white rounded-lg text-sm font-bold border border-[#E5E5E0] focus:outline-none focus:ring-2 focus:ring-[#5A5A40]/10 text-center",
              !isEditable && "bg-gray-50 text-gray-700 opacity-70"
            )}
          />
        </div>
        <label className="flex items-center gap-2 cursor-pointer group/check">
          <div className={cn(
            "w-6 h-6 rounded-md border flex items-center justify-center transition-all",
            isSpecial ? "bg-amber-500 border-amber-500 shadow-sm shadow-amber-500/20" : "bg-white border-gray-300 group-hover/check:border-amber-400"
          )}>
            <input 
              type="checkbox"
              checked={!!isSpecial}
              disabled={!isEditable}
              onChange={(e) => onChange?.(specialKey, e.target.checked)}
              className="sr-only"
            />
            {isSpecial && <Star className="w-3.5 h-3.5 text-white fill-current" />}
          </div>
          <span className={cn(
            "text-xs font-bold transition-colors",
            isSpecial ? "text-amber-600" : "text-gray-400 group-hover/check:text-amber-500"
          )}>特別款</span>
        </label>
      </div>
    </div>
  </div>
));

const ShipmentProductItem = memo(({ 
  index, nameKey, qtyKey, unitKey, specialKey, 
  nameValue, qtyValue, unitValue, specialValue, 
  onChange, isEditable, productOptions = [], onDelete 
}: any) => {
  const [showOptions, setShowOptions] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowOptions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="flex items-center gap-3 p-3 bg-white rounded-xl border border-[#F5F5F0] group/item hover:border-emerald-100 transition-all" ref={dropdownRef}>
      <div className="w-6 h-6 bg-[#F5F5F0] rounded-lg flex items-center justify-center text-[10px] font-bold text-[#5A5A40]">
        {index}
      </div>
      <div className="flex-1 flex items-center gap-2">
        <div className="relative flex-1">
          <div className="flex items-center gap-2">
            <input 
              type="text"
              value={nameValue || ''}
              placeholder="選擇或輸入產品"
              disabled={!isEditable}
              onFocus={() => isEditable && setShowOptions(true)}
              onChange={(e) => onChange?.(nameKey, e.target.value)}
              className={cn(
                "w-full px-3 py-1.5 bg-[#F5F5F0]/50 rounded-lg text-xs font-bold border border-transparent focus:bg-white focus:border-emerald-200 focus:outline-none transition-all",
                !isEditable && "bg-gray-50 text-gray-700 opacity-70"
              )}
            />
            {specialValue && <Star className="w-3 h-3 text-amber-500 fill-current flex-shrink-0" />}
          </div>
          {isEditable && showOptions && productOptions.length > 0 && (
            <div className="absolute z-50 w-full mt-1 bg-white border border-[#E5E5E0] rounded-xl shadow-xl overflow-hidden max-h-48 overflow-y-auto">
              {productOptions.map((opt: any, pIdx: number) => (
                <button
                  key={`ship-opt-${index}-${opt.name}-${pIdx}`}
                  type="button"
                  onClick={() => {
                    onChange?.(nameKey, opt.name);
                    if (opt.unit) onChange?.(unitKey, opt.unit);
                    setShowOptions(false);
                  }}
                  className="w-full px-4 py-2 text-left text-xs hover:bg-emerald-50 transition-colors font-bold text-[#5A5A40] flex items-center justify-between"
                >
                  <div className="flex items-center gap-2">
                    <span>{opt.label}</span>
                    {opt.isSpecial && <Star className="w-2.5 h-2.5 text-amber-500 fill-current" />}
                  </div>
                  {opt.remaining !== undefined && (
                    <span className={cn(
                      "text-[8px] px-1.5 py-0.5 rounded",
                      opt.remaining > 0 ? "bg-emerald-100 text-emerald-600" : "bg-gray-100 text-gray-400"
                    )}>
                      餘: {opt.remaining}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
        <input 
          type="text"
          value={qtyValue || ''}
          placeholder="數量"
          disabled={!isEditable}
          onChange={(e) => onChange?.(qtyKey, e.target.value)}
          className={cn(
            "w-20 px-3 py-1.5 bg-[#F5F5F0]/50 rounded-lg text-xs font-bold border border-transparent focus:bg-white focus:border-emerald-200 focus:outline-none transition-all text-center",
            !isEditable && "bg-gray-50 text-gray-700 opacity-70"
          )}
        />
        <input 
          type="text"
          value={unitValue || ''}
          placeholder="單位"
          disabled={!isEditable}
          onChange={(e) => onChange?.(unitKey, e.target.value)}
          className={cn(
            "w-12 px-2 py-1.5 bg-[#F5F5F0]/50 rounded-lg text-[10px] font-bold border border-transparent focus:bg-white focus:border-emerald-200 focus:outline-none transition-all text-center",
            !isEditable && "bg-gray-50 text-gray-700 opacity-70"
          )}
        />
        <button
          type="button"
          disabled={!isEditable}
          onClick={() => onChange?.(specialKey, !specialValue)}
          className={cn(
            "w-8 h-8 rounded-lg flex items-center justify-center transition-all",
            specialValue ? "bg-amber-100 text-amber-600" : "bg-[#F5F5F0]/50 text-gray-300 hover:text-amber-400"
          )}
        >
          <Star className={cn("w-4 h-4", specialValue && "fill-current")} />
        </button>
        {isEditable && (
          <button 
            type="button"
            onClick={onDelete}
            className="p-1.5 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
});

const OtherFieldItem = memo(({ fieldKey, value, onChange, isEditable }: any) => (
  <div className="p-4 bg-[#F5F5F0]/30 rounded-2xl border border-[#E5E5E0]/50 space-y-2">
    <label className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-40">{fieldKey}</label>
    <input 
      type="text"
      value={value || ''}
      disabled={!isEditable}
      onChange={(e) => onChange?.(fieldKey, e.target.value)}
      className={cn(
        "w-full bg-transparent border-none focus:ring-0 p-0 text-sm font-bold text-[#5A5A40]",
        !isEditable && "text-gray-700 opacity-70"
      )}
    />
  </div>
));

const CollapsibleSection = memo(({ title, icon: Icon, children, defaultOpen = true }: any) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  return (
    <div className="border border-[#E5E5E0] rounded-[24px] overflow-hidden bg-white shadow-sm">
      <button 
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-6 py-4 flex items-center justify-between bg-[#FBFBFA] hover:bg-[#F5F5F0] transition-colors"
      >
        <div className="flex items-center gap-3">
          {Icon && <Icon className="w-5 h-5 text-[#5A5A40]" />}
          <h3 className="font-bold text-[#5A5A40] text-sm uppercase tracking-widest">{title}</h3>
        </div>
        {isOpen ? <ChevronUp className="w-4 h-4 text-[#5A5A40] opacity-40" /> : <ChevronDown className="w-4 h-4 text-[#5A5A40] opacity-40" />}
      </button>
      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="px-6 pb-6"
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});

export const logOrderEdit = async (orderId: string, field: string, oldValue: any, newValue: any) => {
  if (oldValue === newValue) return;
  try {
    await addDoc(collection(db, 'order_edit_logs'), {
      orderId,
      field,
      oldValue: oldValue === undefined ? null : oldValue,
      newValue: newValue === undefined ? null : newValue,
      operator: auth.currentUser?.email || 'unknown',
      timestamp: serverTimestamp()
    });
  } catch (err) {
    console.error('Error logging order edit:', err);
  }
};

// --- Main Component ---

export const OrderDetailsRenderer = memo(({ 
  record, 
  onUpdate, 
  onBulkUpdate,
  isEditable = true,
  giftMappings = [],
  customFieldMapping = [],
  showAllFieldsMapping = false,
  csNames = [],
  shippingMethods = [],
  shippingLocations = [],
  storeLocations = [],
  shippingMethodMappings = {},
  productUnitMapping = {},
  mapping: propMapping = DEFAULT_MAPPING,
  onRepair = null
}: { 
  record: any; 
  onUpdate?: (field: string, value: any) => void;
  onBulkUpdate?: (updates: {[key: string]: any}) => void;
  isEditable?: boolean;
  giftMappings?: any;
  customFieldMapping?: any;
  showAllFieldsMapping?: boolean;
  csNames?: string[];
  shippingMethods?: string[];
  shippingLocations?: string[];
  storeLocations?: string[];
  shippingMethodMappings?: Record<string, string | null>;
  productUnitMapping?: Record<string, string>;
  mapping?: ProfileMapping;
  onRepair?: (field: string, label: string, value: any) => void;
}) => {
  const [internalMapping, setInternalMapping] = useState<ProfileMapping | null>(null);
  const [mappingEnabled, setMappingEnabled] = useState(false);
  const [liveStoreLocations, setLiveStoreLocations] = useState<string[]>([]);
  const [liveCsNames, setLiveCsNames] = useState<string[]>([]);
  const [shipmentStages, setShipmentStages] = useState(0);

  useEffect(() => {
    const fetchMapping = async () => {
      try {
        const docRef = doc(db, 'settings', 'profileMapping');
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = docSnap.data() as ProfileMapping;
          setInternalMapping(data);
          setMappingEnabled(data.enabled === true);
        }
      } catch (error) {
        console.error('Failed to load mapping:', error);
      }
    };
    fetchMapping();

    // 監聽門市與 CS 名單
    const inventoryRef = doc(db, 'settings', 'inventory');
    const unsubscribe = onSnapshot(inventoryRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        // 大小寫不敏感讀取，支援多個欄位名
        const stores = data.storeLocations || data.shippingLocations || data.StoreLocations || [];
        const cs = data.csNames || data.CsNames || [];
        setLiveStoreLocations(Array.isArray(stores) && stores.length > 0 ? stores : ['元朗門市', '北角門市', '沙田門市', '荃灣門市']);
        setLiveCsNames(Array.isArray(cs) && cs.length > 0 ? cs : ['Helen', 'Myrna', 'Tammy', 'Issac', 'Jenny', 'Marcus']);
      } else {
        // 預設值
        setLiveStoreLocations(['元朗門市', '北角門市', '沙田門市', '荃灣門市']);
        setLiveCsNames(['Helen', 'Myrna', 'Tammy', 'Issac', 'Jenny', 'Marcus']);
      }
    });

    return () => unsubscribe();
  }, []);

  const mapping = internalMapping || propMapping;
  const isEnabled = mappingEnabled || (propMapping && propMapping.enabled);

  const finalStoreLocations = liveStoreLocations.length > 0 ? liveStoreLocations : storeLocations;
  const finalCsNames = liveCsNames.length > 0 ? liveCsNames : csNames;

  const getFieldValue = (fieldKey: string): string => {
    if (isEnabled && mapping) {
      if (fieldKey === 'shipRemaining' && mapping.shipRemainingField) {
        return String(getCaseInsensitiveValue(record, mapping.shipRemainingField) || '');
      }
      if (fieldKey === 'csName' && mapping.csNameField) {
        return String(getCaseInsensitiveValue(record, mapping.csNameField) || '');
      }
      if (fieldKey === 'sfNumber' && mapping.sfNumberField) {
        return String(getCaseInsensitiveValue(record, mapping.sfNumberField) || '');
      }

      // 映射配置中的基本欄位 (OrderId, CustomerName, Phone, etc.)
      const mappedField = mapping.basicFields[fieldKey];
      if (mappedField) {
        const val = getCaseInsensitiveValue(record, mappedField);
        if (val !== undefined && val !== null) return String(val);
      }
    }
    
    // 大小寫不敏感查找 fallback (處理 OrderID, OrderId, orderid 等)
    const lowerField = fieldKey.toLowerCase();
    for (const key of Object.keys(record)) {
      if (key.toLowerCase() === lowerField && record[key] !== undefined && record[key] !== null) {
        return String(record[key]);
      }
    }

    // 針對特定常見欄位的 fallback
    if (fieldKey === 'orderId') {
      const idVal = getCaseInsensitiveValue(record, 'OrderID') || getCaseInsensitiveValue(record, 'Order ID') || getCaseInsensitiveValue(record, '訂單編號');
      if (idVal) return String(idVal);
    }
    if (fieldKey === 'name') {
      const nameVal = getCaseInsensitiveValue(record, 'CustomerName') || getCaseInsensitiveValue(record, 'Customer Name') || getCaseInsensitiveValue(record, '客戶姓名');
      if (nameVal) return String(nameVal);
    }
    if (fieldKey === 'phone') {
      const phoneVal = getCaseInsensitiveValue(record, 'Phone') || getCaseInsensitiveValue(record, 'Telephone') || getCaseInsensitiveValue(record, '電話');
      if (phoneVal) return String(phoneVal);
    }

    // 從 _raw 中查找 fallback
    if (record._raw) {
      const mappedField = mapping?.basicFields?.[fieldKey];
      if (mappedField && record._raw[mappedField] !== undefined) return String(record._raw[mappedField]);
      for (const key of Object.keys(record._raw)) {
        if (key.toLowerCase() === lowerField && record._raw[key] !== undefined && record._raw[key] !== null) {
          return String(record._raw[key]);
        }
      }
    }

    let val = getCaseInsensitiveValue(record, fieldKey);
    return val !== undefined ? String(val) : '';
  };

  const getProductUnit = (productName: string): string => {
    const unitMapping = productUnitMapping[productName];
    if (unitMapping) return unitMapping;
    const nameStr = String(productName || '');
    if (nameStr.includes('盒')) return '盒';
    if (nameStr.includes('包')) return '包';
    return '包';
  };

  const getShipmentProductsUpdates = useCallback((order: any, stage: number) => {
    const updates: Record<string, any> = {};
    const productPrefix = (mapping?.shippingProductPrefix || '{stage}shipproducts').replace('{stage}', stage.toString());
    const qtySuffix = mapping?.shippingProductQtySuffix || 'qty';
    const unitSuffix = mapping?.shippingProductUnitSuffix || 'unit';
    const specialSuffix = mapping?.shippingProductSpecialSuffix || 'special';
    
    let idx = 1;
    // 1. 訂單產品 (最多 20 個)
    for (let i = 1; i <= (mapping?.maxOrderProducts || 20); i++) {
      const name = getCaseInsensitiveValue(order, `OrderProductName${i}`);
      if (!name) continue;
      
      let qtyVal = getCaseInsensitiveValue(order, `OrderProductQTY${i}`);
      if (qtyVal === undefined || qtyVal === null) qtyVal = getCaseInsensitiveValue(order, `OrderProductQty${i}`);
      
      const { value: qty } = parseQuantityWithUnit(qtyVal || '');
      const unit = getCaseInsensitiveValue(order, `OrderProductUnit${i}`) || getProductUnit(name);
      
      // 限制數量上限 (例如 28)
      let finalQty = Number(qty) || 0;
      if (finalQty > 28) finalQty = 28;
      
      updates[`${productPrefix}${idx}`] = name;
      updates[`${productPrefix}${qtySuffix}${idx}`] = finalQty;
      updates[`${productPrefix}${unitSuffix}${idx}`] = unit;
      updates[`${productPrefix}${specialSuffix}${idx}`] = !!getCaseInsensitiveValue(order, `OrderProductSpecial${i}`);
      idx++;
    }
    
    // 2. 贈品
    const giftList = getCaseInsensitiveValue(order, 'giftList') || getCaseInsensitiveValue(order, 'GiftList');
    if (giftList) {
      const gifts = String(giftList).split(/[,\s;]+/).map(g => g.trim()).filter(g => g);
      gifts.forEach(gift => {
        if (idx <= (mapping?.maxShippingProducts || 20)) {
          updates[`${productPrefix}${idx}`] = `[贈品] ${gift}`;
          updates[`${productPrefix}${qtySuffix}${idx}`] = 1;
          updates[`${productPrefix}${unitSuffix}${idx}`] = '組';
          updates[`${productPrefix}${specialSuffix}${idx}`] = false;
          idx++;
        }
      });
    }
    return updates;
  }, [mapping, getProductUnit]);

  const initializeShipmentProducts = useCallback((order: any, stage: number) => {
    const updates = getShipmentProductsUpdates(order, stage);
    if (Object.keys(updates).length > 0 && onBulkUpdate) {
      onBulkUpdate(updates);
    }
  }, [getShipmentProductsUpdates, onBulkUpdate]);

  useEffect(() => {
    if (!record || !isEditable) return;
    
    // 檢查第一次發貨的產品清單是否為空
    const stage = 1;
    const productPrefix = (mapping?.shippingProductPrefix || '{stage}shipproducts').replace('{stage}', stage.toString());
    const firstProductName = record[`${productPrefix}1`];
    const shipDate = record[`shipDate${stage}`] || record[`ShipDate${stage}`];
    
    if (!firstProductName && shipDate) {
      console.log('自動預設填充發貨詳情 1 的產品清單...');
      initializeShipmentProducts(record, stage);
    }
  }, [record, isEditable, mapping, initializeShipmentProducts]);

  const getOrderProducts = () => {
    const products = [];
    const maxProducts = mapping?.maxOrderProducts || 20;
    const namePrefix = mapping?.orderProductNamePrefix || 'OrderProductName';
    const qtyPrefix = mapping?.orderProductQtyPrefix || 'OrderProductQTY';
    const unitPrefix = mapping?.orderProductUnitPrefix || 'OrderProductUnit';
    const specialPrefix = 'OrderProductSpecial';
    
    for (let i = 1; i <= maxProducts; i++) {
      const name = getCaseInsensitiveValue(record, `${namePrefix}${i}`);
      
      // 嘗試多種數量欄位變體 (QTY, Qty, qty)
      let qtyVal = getCaseInsensitiveValue(record, `${qtyPrefix}${i}`);
      if (qtyVal === undefined || qtyVal === null) {
        // 嘗試完全小寫的 prefix
        qtyVal = getCaseInsensitiveValue(record, `${qtyPrefix.toLowerCase()}${i}`);
      }
      if (qtyVal === undefined || qtyVal === null) {
        // 嘗試常見的變體
        qtyVal = getCaseInsensitiveValue(record, `OrderProductQty${i}`);
      }
      if (qtyVal === undefined || qtyVal === null) {
        qtyVal = getCaseInsensitiveValue(record, `orderProductQTY${i}`);
      }
      if (qtyVal === undefined || qtyVal === null) {
        qtyVal = getCaseInsensitiveValue(record, `OrderProductqty${i}`);
      }
      
      // 只要有名稱或數量欄位存在（即使是空字串），就顯示該行
      if ((name !== undefined && name !== null) || (qtyVal !== undefined && qtyVal !== null)) {
        const { value: qty, unit: parsedUnit } = parseQuantityWithUnit(qtyVal || '');
        const unit = getCaseInsensitiveValue(record, `${unitPrefix}${i}`) || parsedUnit || getProductUnit(name || '');
        const isSpecial = !!getCaseInsensitiveValue(record, `${specialPrefix}${i}`);

        products.push({
          name: (name || '').trim(),
          qty: qty || '',
          unit: unit,
          isSpecial,
          index: i
        });
      }
    }
    return products;
  };

  const getShipmentProducts = (stage: number) => {
    const products = [];
    const maxProducts = mapping?.maxShippingProducts || 20;
    const productPrefix = (mapping?.shippingProductPrefix || '{stage}shipproducts').replace('{stage}', stage.toString());
    const qtySuffix = mapping?.shippingProductQtySuffix || 'qty';
    const unitSuffix = mapping?.shippingProductUnitSuffix || 'unit';
    const specialSuffix = mapping?.shippingProductSpecialSuffix || 'special';
    
    for (let i = 1; i <= maxProducts; i++) {
      const nameField = `${productPrefix}${i}`;
      const qtyField = `${productPrefix}${qtySuffix}${i}`;
      const unitField = `${productPrefix}${unitSuffix}${i}`;
      const specialField = `${productPrefix}${specialSuffix}${i}`;
      
      const name = record[nameField];
      const qtyVal = record[qtyField];
      
      // 只要名稱或數量欄位存在（即使是空字串），就顯示該行，以便新增產品後能即時顯示
      if (name !== undefined || qtyVal !== undefined) {
        const { value: qty } = parseQuantityWithUnit(qtyVal || '');
        
        products.push({
          name: name || '',
          qty: qty || '',
          unit: record[unitField] || getProductUnit(name || ''),
          isSpecial: record[specialField] === true,
          index: i
        });
      }
    }
    return products;
  };

  const onUpdateRef = useRef(onUpdate);
  useEffect(() => {
    onUpdateRef.current = onUpdate;
  }, [onUpdate]);

  const stableOnUpdate = useCallback((field: string, value: any) => {
    if (!onUpdateRef.current) return;
    onUpdateRef.current(field, value);
  }, []);

  const lastRecordRef = useRef<string>('');
  useEffect(() => {
    if (isEditable && record.id) {
      const currentStr = JSON.stringify(record);
      if (currentStr === lastRecordRef.current) return;
      lastRecordRef.current = currentStr;

      const unitUpdates: any = {};
      for (let i = 1; i <= 20; i++) {
        const name = record[`OrderProductName${i}`];
        const unit = record[`OrderProductUnit${i}`];
        if (name && !unit) {
          const trimmedName = String(name).trim();
          unitUpdates[`OrderProductUnit${i}`] = productUnitMapping[trimmedName] || (String(trimmedName).includes('盒') ? '盒' : '包');
        }
      }

      const mergedData = { ...record, ...unitUpdates };
      const remainingUpdates = calculateRemaining(mergedData, productUnitMapping);
      const allUpdates = { ...unitUpdates, ...remainingUpdates };
      const hasChanges = Object.keys(allUpdates).some(key => allUpdates[key] !== record[key]);
      if (hasChanges && onBulkUpdate) {
        onBulkUpdate(allUpdates);
      }
    }
  }, [record, isEditable, onBulkUpdate, productUnitMapping]);

  const groups = useMemo(() => {
    const keys = Object.keys(record).filter(k => 
      !k.startsWith('__') && k !== 'id' && k !== 'uid' && k.toLowerCase() !== 'description'
    );
    const assignedKeys = new Set<string>();
    const basicFields: string[] = [];
    const orderProducts: { nameKey: string; qtyKey: string; index: number }[] = [];
    const shipments: Record<number, { 
      baseFields: string[]; 
      products: { nameKey: string; qtyKey: string; unitKey: string; specialKey: string; index: number }[] 
    }> = {};
    const giftFields: string[] = [];
    const otherFields: string[] = [];

    const standardBasic = [
      'Name', 'Phone', 'OrderID', 'Order ID', 'Address', 'CountryCode', 'Country Code', 
      'Channel', 'OrderDate', 'Order Date', 'Status', 'Remarks', 'shipTotal', 'Ship Total'
    ];

    keys.forEach(key => {
      const lowerKey = key.toLowerCase();
      if (standardBasic.some(b => lowerKey === b.toLowerCase())) {
        basicFields.push(key);
        assignedKeys.add(key);
      }
    });

    const orderNamePrefix = mapping?.orderProductNamePrefix || 'OrderProductName';
    const orderQtyPrefix = mapping?.orderProductQtyPrefix || 'OrderProductQTY';
    const orderUnitPrefix = mapping?.orderProductUnitPrefix || 'OrderProductUnit';

    keys.forEach(key => {
      if (assignedKeys.has(key)) return;
      const prodNameRegex = new RegExp(`^${orderNamePrefix}(\\d+)$`, 'i');
      const prodQtyRegex = new RegExp(`^${orderQtyPrefix}(\\d+)$`, 'i');
      const prodUnitRegex = new RegExp(`^${orderUnitPrefix}(\\d+)$`, 'i');
      const match = key.match(prodNameRegex) || key.match(prodQtyRegex) || key.match(prodUnitRegex);
      if (match) {
        const index = parseInt(match[1]);
        let item = orderProducts.find(p => p.index === index);
        if (!item) {
          item = { nameKey: `${orderNamePrefix}${index}`, qtyKey: `${orderQtyPrefix}${index}`, unitKey: `${orderUnitPrefix}${index}`, index } as any;
          orderProducts.push(item as any);
        }
        assignedKeys.add(key);
      }
    });

    const shipProdPrefix = mapping?.shippingProductPrefix || '{stage}shipproducts';
    const shipQtySuffix = mapping?.shippingProductQtySuffix || 'qty';
    const shipUnitSuffix = mapping?.shippingProductUnitSuffix || 'unit';
    const shipSpecialSuffix = mapping?.shippingProductSpecialSuffix || 'special';

    keys.forEach(key => {
      if (assignedKeys.has(key)) return;
      for (let sIdx = 1; sIdx <= (mapping?.maxShippingStages || 10); sIdx++) {
        const stagePrefix = shipProdPrefix.replace('{stage}', sIdx.toString());
        const match = key.match(new RegExp(`^${stagePrefix}(\\d+)$`, 'i')) || 
                      key.match(new RegExp(`^${stagePrefix}${shipQtySuffix}(\\d+)$`, 'i')) || 
                      key.match(new RegExp(`^${stagePrefix}${shipUnitSuffix}(\\d+)$`, 'i')) || 
                      key.match(new RegExp(`^${stagePrefix}${shipSpecialSuffix}(\\d+)$`, 'i'));
        if (match) {
          const pIdx = parseInt(match[1]);
          if (!shipments[sIdx]) shipments[sIdx] = { baseFields: [], products: [] };
          let item = shipments[sIdx].products.find(p => p.index === pIdx);
          if (!item) {
            item = { nameKey: `${stagePrefix}${pIdx}`, qtyKey: `${stagePrefix}${shipQtySuffix}${pIdx}`, unitKey: `${stagePrefix}${shipUnitSuffix}${pIdx}`, specialKey: `${stagePrefix}${shipSpecialSuffix}${pIdx}`, index: pIdx };
            shipments[sIdx].products.push(item);
          }
          assignedKeys.add(key);
          return;
        }
      }
      for (let sIdx = 1; sIdx <= (mapping?.maxShippingStages || 10); sIdx++) {
        const prefixes = [mapping?.shippingDatePrefix || 'shipDate', mapping?.shippingMethodPrefix || 'shipMethod', mapping?.shippingLocationPrefix || 'shipLocation', mapping?.statusPrefix || 'Status', mapping?.csNamePrefix || 'csName', mapping?.sfNumberPrefix || 'sfNumber', mapping?.shipRemainingPrefix || 'shipRemaining', 'CS'];
        let matched = false;
        for (const prefix of prefixes) {
          if (key.match(new RegExp(`^${prefix}${sIdx}$`, 'i'))) {
            if (!shipments[sIdx]) shipments[sIdx] = { baseFields: [], products: [] };
            if (!shipments[sIdx].baseFields.includes(key)) shipments[sIdx].baseFields.push(key);
            assignedKeys.add(key);
            matched = true;
            break;
          }
        }
        if (matched) return;
      }
    });

    keys.forEach(key => {
      if (assignedKeys.has(key)) return;
      if (key.toLowerCase().includes('gift')) {
        giftFields.push(key);
        assignedKeys.add(key);
      }
    });

    keys.forEach(key => {
      if (!assignedKeys.has(key)) {
        otherFields.push(key);
        assignedKeys.add(key);
      }
    });

    return {
      basicFields,
      orderProducts: orderProducts.sort((a, b) => a.index - b.index),
      shipments: Object.entries(shipments).map(([sIdx, data]) => [sIdx, { ...data, products: data.products.sort((a, b) => a.index - b.index) }] as [string, any]).sort(([a], [b]) => parseInt(a) - parseInt(b)),
      giftFields,
      otherFields
    };
  }, [record, mapping]);

  const productOptions = useMemo(() => {
    const products: { name: string; label: string; unit: string; remaining: number; type: 'product' | 'gift' }[] = [];
    
    // 1. 添加訂單產品
    for (let i = 1; i <= 20; i++) {
      const name = record[`OrderProductName${i}`];
      if (name && typeof name === 'string' && name.trim() !== '') {
        const rawQty = record[`OrderProductQTY${i}`] || '';
        const { value: qty } = parseQuantityWithUnit(rawQty);
        const unit = record[`OrderProductUnit${i}`] || getProductUnit(name);
        products.push({
          name: name.trim(),
          label: name.trim(),
          unit: unit,
          remaining: qty,
          type: 'product'
        });
      }
    }
    
    // 2. 添加贈品 (GiftList)
    const giftList = record.giftList || record.GiftList || '';
    if (typeof giftList === 'string' && giftList.trim() !== '') {
      const gifts = giftList.split(/[,\s;]+/).map(g => g.trim()).filter(g => g);
      gifts.forEach(gift => {
        if (!products.find(p => p.name === gift)) {
          products.push({
            name: gift,
            label: `[贈品] ${gift}`,
            unit: '份',
            remaining: 999,
            type: 'gift'
          });
        }
      });
    }
    
    // 3. 計算剩餘量 (扣除已發貨)
    const maxStages = mapping?.maxShippingStages || 10;
    const maxShipProds = mapping?.maxShippingProducts || 20;
    const shipPrefix = mapping?.shippingProductPrefix || '{stage}shipproducts';
    const shipQtySuffix = mapping?.shippingProductQtySuffix || 'qty';

    for (let sIdx = 1; sIdx <= maxStages; sIdx++) {
      const stagePrefix = shipPrefix.replace('{stage}', sIdx.toString());
      for (let pIdx = 1; pIdx <= maxShipProds; pIdx++) {
        const sName = record[`${stagePrefix}${pIdx}`];
        const sQty = record[`${stagePrefix}${shipQtySuffix}${pIdx}`];
        if (sName && sQty) {
          const { value: qty } = parseQuantityWithUnit(sQty);
          const prod = products.find(p => p.name === String(sName).trim());
          if (prod) prod.remaining -= qty;
        }
      }
    }

    return products;
  }, [record, mapping]);

  const handleUpdateWithRecalc = useCallback(async (key: string, value: any) => {
    let finalValue = value;
    if (key === 'countryCode' && typeof value === 'string' && value.trim() !== '') {
      const trimmed = value.trim();
      finalValue = trimmed.startsWith('+') ? trimmed : `+${trimmed}`;
    }

    stableOnUpdate(key, finalValue);
    
    // Sync first shipment date fields if this is the first stage date
    const datePrefix = mapping?.shippingDatePrefix || 'shipDate';
    const isFirstShipDate = key === `${datePrefix}1` || key === 'shipDate1' || key === 'ShipDate1' || key === 'shipdate1' || key === 'deliveryDate';
    
    if (isFirstShipDate && finalValue) {
      const syncedFields = {
        shipDate1: finalValue,
        ShipDate1: finalValue,
        shipdate1: finalValue,
        deliveryDate: finalValue,
        deliverydate: finalValue
      };
      Object.entries(syncedFields).forEach(([k, v]) => {
        if (k !== key) stableOnUpdate(k, v);
      });
    }
    
    // Log edit
    if (record?.id) {
      logOrderEdit(record.orderId || record.id, key, record[key], finalValue);
    }

    // Immediate save for date fields to ensure persistence
    const isDateField = key.toLowerCase().includes('date') || key.toLowerCase().includes('shipdate');
    if (isDateField && record?.id && finalValue) {
      try {
        const docRef = doc(db, 'invoices', record.id);
        await updateDoc(docRef, { 
          [key]: finalValue,
          [`${key}_modifiedAt`]: serverTimestamp(),
          [`${key}_modifiedBy`]: auth.currentUser?.email || 'unknown'
        });
        console.log(`Auto-saved date field: ${key} = ${finalValue}`);
      } catch (err) {
        console.error(`Auto-save failed for ${key}:`, err);
      }
    }

    const isShipmentChange = /^(\d+)shipproducts(qty|special|unit)?(\d+)$/i.test(key) || /^OrderProduct(Name|QTY|Unit|Special)(\d+)$/i.test(key) || /^shipTotal$/i.test(key);
    if (isShipmentChange) {
      setTimeout(() => {
        const updates = calculateRemaining({ ...record, [key]: finalValue }, productUnitMapping);
        if (onBulkUpdate) onBulkUpdate(updates);
      }, 100);
    }
  }, [stableOnUpdate, record, onBulkUpdate, productUnitMapping]);

  // Auto-initialize empty shipment stages on mount
  useEffect(() => {
    if (!record || !onBulkUpdate || !record.id) return;
    
    const updates: any = {};
    let hasUpdates = false;
    const maxStages = mapping?.maxShippingStages || 10;
    const datePrefix = mapping?.shippingDatePrefix || 'shipDate';
    const prodPrefixTemplate = mapping.shippingProductPrefix || '{stage}shipproducts';
    
    for (let s = 1; s <= maxStages; s++) {
      // If stage exists (has date) but has no products (never initialized)
      if (record[`${datePrefix}${s}`]) {
        const prefix = prodPrefixTemplate.replace('{stage}', s.toString());
        const qtyKey = `${prefix}${mapping.shippingProductQtySuffix || 'qty'}1`;
        const hasProducts = record[`${prefix}1`] !== undefined || record[qtyKey] !== undefined;
        
        if (!hasProducts) {
          // 使用新的 initializeShipmentProducts 邏輯
          initializeShipmentProducts(record, s);
        }
      }
    }
  }, [record.id, onBulkUpdate, mapping, initializeShipmentProducts]);

  const handleAddProduct = useCallback(() => {
    // 獲取當前最大產品索引（不論是否為空）
    let maxIdx = 0;
    const namePrefix = mapping?.orderProductNamePrefix || 'OrderProductName';
    const qtyPrefix = mapping?.orderProductQtyPrefix || 'OrderProductQTY';
    
    for (let i = 1; i <= 20; i++) {
      if (record[`${namePrefix}${i}`] !== undefined || record[`${qtyPrefix}${i}`] !== undefined) {
        maxIdx = i;
      }
    }
    
    const nextIndex = maxIdx + 1;
    if (nextIndex > 20) {
      alert('最多只能新增 20 個產品');
      return;
    }
    
    const updates: any = {
      [`${namePrefix}${nextIndex}`]: '',
      [`${qtyPrefix}${nextIndex}`]: '',
      [`OrderProductUnit${nextIndex}`]: '包',
      [`OrderProductSpecial${nextIndex}`]: false
    };
    
    if (onBulkUpdate) onBulkUpdate(updates);
    else {
      stableOnUpdate(`${namePrefix}${nextIndex}`, '');
      stableOnUpdate(`${qtyPrefix}${nextIndex}`, '');
    }
  }, [onBulkUpdate, stableOnUpdate, record, mapping]);

  const getCurrentShipmentStages = (rec: any): number => {
    let count = 0;
    const datePrefix = mapping?.shippingDatePrefix || 'shipDate';
    for (let i = 1; i <= 10; i++) {
      if (rec[`${datePrefix}${i}`]) {
        count++;
      }
    }
    return count;
  };

  const handleAddShipment = useCallback(() => {
    const currentStages = getCurrentShipmentStages(record);
    const nextStage = currentStages + 1;
    
    if (nextStage > (mapping?.maxShippingStages || 10)) {
      alert('已達到最大發貨階段限制');
      return;
    }
    
    const shipmentUpdates = getShipmentProductsUpdates(record, nextStage);
    const updates: any = {
      ...shipmentUpdates,
      [`shipDate${nextStage}`]: new Date().toISOString().split('T')[0],
      [`shipMethod${nextStage}`]: nextStage === 1 ? 'SF 包運' : '',
      [`shipLocation${nextStage}`]: '',
      [`shipRemaining${nextStage}`]: '',
      [`status${nextStage}`]: 'pending',
      [`shipTotal`]: nextStage.toString()
    };

    // 更新本地狀態以確保 UI 即時反應
    setShipmentStages(nextStage);
    
    if (onBulkUpdate) onBulkUpdate(updates);
  }, [record, mapping, onBulkUpdate, getShipmentProductsUpdates]);

  const handleAddShipProduct = useCallback((sIdx: number) => {
    const ship = groups.shipments.find(([idx]) => parseInt(idx) === sIdx);
    const currentProducts = ship?.[1].products || [];
    const maxIdx = currentProducts.reduce((max: number, p: any) => Math.max(max, p.index), 0);
    const nextIdx = (maxIdx || 0) + 1;
    
    const prefix = (mapping.shippingProductPrefix || '{stage}shipproducts').replace('{stage}', sIdx.toString());
    const updates: any = {
      [`${prefix}${nextIdx}`]: '',
      [`${prefix}${mapping.shippingProductQtySuffix || 'qty'}${nextIdx}`]: '',
      [`${prefix}${mapping.shippingProductUnitSuffix || 'unit'}${nextIdx}`]: '包',
      [`${prefix}${mapping.shippingProductSpecialSuffix || 'special'}${nextIdx}`]: false
    };
    
    if (onBulkUpdate) onBulkUpdate(updates);
    else {
      stableOnUpdate(`${prefix}${nextIdx}`, '');
      stableOnUpdate(`${prefix}${mapping.shippingProductQtySuffix || 'qty'}${nextIdx}`, '');
      stableOnUpdate(`${prefix}${mapping.shippingProductUnitSuffix || 'unit'}${nextIdx}`, '包');
      stableOnUpdate(`${prefix}${mapping.shippingProductSpecialSuffix || 'special'}${nextIdx}`, false);
    }
  }, [groups.shipments, mapping, onBulkUpdate, stableOnUpdate]);

  const handleAutoSync = useCallback(async () => {
    const updates = calculateRemaining(record, productUnitMapping);
    if (onBulkUpdate) onBulkUpdate(updates);
  }, [record, onBulkUpdate, productUnitMapping]);

  const reindexShipmentStages = useCallback((currentRecord: any, deletedIdx: number) => {
    const updates: any = {};
    const maxStages = mapping.maxShippingStages || 10;
    const maxProds = mapping.maxShippingProducts || 20;
    
    // 1. Identify all fields that belong to shipment stages
    const stagePrefixes = [
      mapping.shippingDatePrefix || 'shipDate',
      mapping.shippingMethodPrefix || 'shipMethod',
      mapping.shippingLocationPrefix || 'shipLocation',
      mapping.statusPrefix || 'status',
      mapping.csNamePrefix || 'csName',
      mapping.sfNumberPrefix || 'sfNumber',
      mapping.shipRemainingPrefix || 'shipRemaining',
      'packedStatus'
    ];
    
    const prodPrefixTemplate = mapping.shippingProductPrefix || '{stage}shipproducts';
    const prodSuffixes = [
      '', // name
      mapping.shippingProductQtySuffix || 'qty',
      mapping.shippingProductUnitSuffix || 'unit',
      mapping.shippingProductSpecialSuffix || 'special'
    ];

    // 2. Shift data from higher stages to lower stages
    for (let s = deletedIdx; s < maxStages; s++) {
      const nextS = s + 1;
      
      // Shift base fields
      stagePrefixes.forEach(prefix => {
        updates[`${prefix}${s}`] = currentRecord[`${prefix}${nextS}`] || '';
      });
      
      // Shift products
      const currentProdPrefix = prodPrefixTemplate.replace('{stage}', s.toString());
      const nextProdPrefix = prodPrefixTemplate.replace('{stage}', nextS.toString());
      
      for (let p = 1; p <= maxProds; p++) {
        prodSuffixes.forEach(suffix => {
          updates[`${currentProdPrefix}${suffix}${p}`] = currentRecord[`${nextProdPrefix}${suffix}${p}`] || '';
        });
      }
    }

    // 3. Clear the last stage
    stagePrefixes.forEach(prefix => {
      updates[`${prefix}${maxStages}`] = '';
    });
    const lastProdPrefix = prodPrefixTemplate.replace('{stage}', maxStages.toString());
    for (let p = 1; p <= maxProds; p++) {
      prodSuffixes.forEach(suffix => {
        updates[`${lastProdPrefix}${suffix}${p}`] = '';
      });
    }

    // 4. Update shipTotal
    const currentTotal = parseInt(currentRecord.shipTotal || '1');
    updates['shipTotal'] = Math.max(1, currentTotal - 1).toString();

    return updates;
  }, [mapping]);

  const handleDeleteShipment = useCallback((sIdx: number) => {
    const confirm = window.confirm(`確定要刪除發貨詳情 (${sIdx}) 嗎？此動作無法復原。`);
    if (!confirm) return;

    const updates = reindexShipmentStages(record, sIdx);
    if (onBulkUpdate) onBulkUpdate(updates);
  }, [record, onBulkUpdate, reindexShipmentStages]);

  const handleStatusChange = async (stage: number, newStatus: string) => {
    if (!onUpdate) return;
    onUpdate(`${mapping.statusPrefix || 'Status'}${stage}`, newStatus);
    
    // 如果所有發貨階段都完成，更新整體狀態
    const shipTotal = parseInt(record.shipTotal || '1');
    let allDone = true;
    const currentStatusPrefix = mapping.statusPrefix || 'Status';
    
    // Create a temporary object to check statuses including the one just changed
    const tempRecord = { ...record, [`${currentStatusPrefix}${stage}`]: newStatus };
    
    for (let i = 1; i <= shipTotal; i++) {
      if (tempRecord[`${currentStatusPrefix}${i}`] !== 'done') {
        allDone = false;
        break;
      }
    }
    
    if (allDone) {
      onUpdate('status', 'done');
    } else {
      onUpdate('status', 'pending');
    }
  };

  const parseRemainingProducts = (remainingStr: string) => {
    if (!remainingStr) return [];
    // 用 | 分割（假設格式為「產品A: 3盒 | 產品B: 2包」）
    return remainingStr.split('|').map(p => p.trim()).filter(p => p);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4 pb-12">
      {/* 1. 基本資料 - 按新順序排列 */}
      <Card title="基本資料" icon={UserIcon}>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            { key: 'orderDate', label: '訂單日期', type: 'date' },
            { key: 'channel', label: '渠道' },
            { key: 'orderId', label: '訂單編號' },
            { key: 'name', label: '客戶姓名' },
            { key: 'countryCode', label: '國家代碼' },
            { key: 'phone', label: '電話' },
            { key: 'address', label: '地址', fullWidth: true, type: 'textarea' },
            { key: 'remarks', label: '備註', fullWidth: true, type: 'textarea' }
          ].map(field => (
            <Field 
              key={field.key} 
              fieldKey={field.key}
              label={field.label} 
              value={record[field.key] !== undefined ? record[field.key] : getFieldValue(field.key)} 
              onChange={handleUpdateWithRecalc}
              isEditable={isEditable}
              fullWidth={field.fullWidth}
              type={field.type || 'text'}
              onRepair={onRepair}
            />
          ))}
        </div>
      </Card>

      {/* 2. 訂單產品內容 */}
      <Card 
        title="訂單產品內容" 
        icon={Package}
        footer={isEditable && (
          <div className="flex items-center justify-between w-full">
            <button 
              type="button"
              onClick={handleAddProduct}
              className="flex items-center gap-2 text-xs font-bold text-[#5A5A40] hover:text-[#4A4A30] transition-colors"
            >
              <Plus className="w-4 h-4" /> 增加產品項目
            </button>
            <button 
              type="button"
              onClick={handleAutoSync}
              className="flex items-center gap-2 text-xs font-bold text-emerald-600 hover:text-emerald-700 transition-colors bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-100"
            >
              <RefreshCw className="w-3 h-3" /> 自動同步剩餘數量
            </button>
          </div>
        )}
      >
        <div className="grid grid-cols-1 gap-4">
          {getOrderProducts().map((item: any, pIdx: number) => (
            <ProductItem 
              key={`order-prod-${item.index}-${pIdx}`}
              index={item.index}
              nameKey={`${mapping.orderProductNamePrefix}${item.index}`}
              qtyKey={`${mapping.orderProductQtyPrefix}${item.index}`}
              unitKey={`OrderProductUnit${item.index}`}
              specialKey={`OrderProductSpecial${item.index}`}
              nameValue={item.name}
              qtyValue={item.qty}
              unitValue={item.unit}
              isSpecial={item.isSpecial}
              onChange={handleUpdateWithRecalc}
              isEditable={isEditable}
            />
          ))}
        </div>
      </Card>

      {/* 3. 贈品資訊 */}
      <Card title="贈品資訊" icon={Gift}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Field 
            fieldKey={mapping.giftField}
            label="贈品清單" 
            value={record[mapping.giftField]} 
            onChange={handleUpdateWithRecalc}
            isEditable={isEditable}
            fullWidth={true}
            type="textarea"
            onRepair={onRepair}
          />
        </div>
      </Card>

      {/* 4. 發貨詳情 */}
      {Array.from({ length: mapping.maxShippingStages }, (_, i) => i + 1).map(sIdx => {
        const hasData = record[`${mapping.shippingDatePrefix}${sIdx}`] || record[`${mapping.shippingMethodPrefix}${sIdx}`] || record[`${mapping.shippingLocationPrefix}${sIdx}`] || getShipmentProducts(sIdx).length > 0;
        if (!hasData && sIdx > 1) return null;
        const shipmentProducts = getShipmentProducts(sIdx);
        const shipmentHasSpecial = shipmentProducts.some(p => p.isSpecial);

        return (
          <Card 
            key={`shipment-card-${sIdx}`} 
            title={
              <div className="flex items-center gap-4">
                <span>發貨詳情 {sIdx}</span>
                <label className="flex items-center gap-2 px-3 py-1 bg-emerald-50 rounded-full border border-emerald-100 cursor-pointer hover:bg-emerald-100 transition-colors">
                  <input 
                    type="checkbox"
                    disabled={!isEditable}
                    checked={!!record[`packedStatus${sIdx}`]}
                    onChange={(e) => stableOnUpdate(`packedStatus${sIdx}`, e.target.checked)}
                    className="w-4 h-4 rounded border-emerald-200 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest">已打包 (Packed)</span>
                </label>
              </div>
            } 
            icon={Truck}
            action={isEditable && (
              <button
                onClick={() => handleDeleteShipment(sIdx)}
                className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all"
                title="刪除此發貨階段"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            footer={isEditable && (
              <button 
                type="button"
                onClick={() => handleAddShipProduct(sIdx)}
                className="flex items-center gap-2 text-xs font-bold text-emerald-600 hover:text-emerald-700 transition-colors"
              >
                <Plus className="w-4 h-4" /> 增加發貨產品
              </button>
            )}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 mb-6">
              {(() => {
                const methodKey = `${mapping.shippingMethodPrefix}${sIdx}`;
                const isStorePickup = (record[methodKey] || '').includes('門市');
                const fields = [
                  { key: `${mapping.shippingDatePrefix}${sIdx}`, label: '發貨日期', type: 'date' },
                  { key: methodKey, label: '發貨方式', options: shippingMethods.length > 0 ? shippingMethods : ['SF包運', 'SF乾貨', 'SF(冰鮮)', 'SF(急凍)', 'SF到付', 'Lalamove', '門市自取', '其他'] },
                  { key: `${mapping.shippingLocationPrefix}${sIdx}`, label: '發貨地點', options: finalStoreLocations, allowCustom: true },
                  { key: `${mapping.statusPrefix || 'Status'}${sIdx}`, label: '狀態', hasStar: shipmentHasSpecial },
                  { key: `${mapping.csNamePrefix || 'csName'}${sIdx}`, label: 'CS', options: finalCsNames, forceSelection: true },
                ];
                const currentStatus = record[`${mapping.statusPrefix || 'Status'}${sIdx}`];
                
                return (
                  <>
                    {fields.map(field => {
                      let val = record[field.key];
                      // Use unified getter for first shipment date
                      if (field.key === `${mapping.shippingDatePrefix}1` || 
                          field.key === 'shipDate1' || 
                          field.key === 'ShipDate1' || 
                          field.key === 'shipdate1' || 
                          field.key === 'deliveryDate' ||
                          field.key === 'deliverydate') {
                        val = getFirstShipmentDate(record);
                      }
                      
                      return (
                        <Field 
                          key={field.key} 
                          fieldKey={field.key}
                          label={field.label} 
                          value={val} 
                          onChange={handleUpdateWithRecalc}
                          isEditable={isEditable}
                          type={field.type || 'text'}
                          hasStar={field.hasStar}
                          options={field.options}
                          onRepair={onRepair}
                        />
                      );
                    })}
                    <div className="col-span-full flex items-center gap-3 mt-2">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">快速切換狀態：</span>
                      <div className="flex gap-2">
                        <button
                          key={`status-pending-${sIdx}`}
                          type="button"
                          onClick={() => handleStatusChange(sIdx, 'pending')}
                          className={cn(
                            "px-3 py-1.5 rounded-xl text-xs font-bold transition-all",
                            currentStatus === 'pending' || !currentStatus 
                              ? "bg-amber-100 text-amber-600 border border-amber-200" 
                              : "bg-gray-100 text-gray-400 border border-transparent hover:bg-gray-200"
                          )}
                        >
                          待處理
                        </button>
                        <button
                          key={`status-checked-${sIdx}`}
                          type="button"
                          onClick={() => handleStatusChange(sIdx, 'checked')}
                          className={cn(
                            "px-3 py-1.5 rounded-xl text-xs font-bold transition-all",
                            currentStatus === 'checked' 
                              ? "bg-blue-100 text-blue-600 border border-blue-200" 
                              : "bg-gray-100 text-gray-400 border border-transparent hover:bg-gray-200"
                          )}
                        >
                          ✓ 已對貨
                        </button>
                        <button
                          key={`status-done-${sIdx}`}
                          type="button"
                          onClick={() => handleStatusChange(sIdx, 'done')}
                          className={cn(
                            "px-3 py-1.5 rounded-xl text-xs font-bold transition-all",
                            currentStatus === 'done' 
                              ? "bg-emerald-100 text-emerald-600 border border-emerald-200" 
                              : "bg-gray-100 text-gray-400 border border-transparent hover:bg-gray-200"
                          )}
                        >
                          ✔ 已完成
                        </button>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h4 className="text-[10px] font-bold uppercase tracking-widest text-gray-400">發貨產品清單</h4>
                <div className="flex items-center gap-4 text-[10px] font-bold uppercase tracking-widest text-gray-400">
                  <span className="w-20 text-center">數量</span>
                  <span className="w-12 text-center">單位</span>
                  <span className="w-8 text-center">特</span>
                </div>
              </div>
              <div className="space-y-2">
                {shipmentProducts.map((p, pIdx) => (
                  <ShipmentProductItem 
                    key={`ship-item-${sIdx}-${p.index}-${pIdx}`}
                    index={pIdx + 1}
                    nameKey={`${(mapping.shippingProductPrefix || '{stage}shipproducts').replace('{stage}', sIdx.toString())}${pIdx + 1}`}
                    qtyKey={`${(mapping.shippingProductPrefix || '{stage}shipproducts').replace('{stage}', sIdx.toString())}${mapping.shippingProductQtySuffix || 'qty'}${pIdx + 1}`}
                    unitKey={`${(mapping.shippingProductPrefix || '{stage}shipproducts').replace('{stage}', sIdx.toString())}${mapping.shippingProductUnitSuffix || 'unit'}${pIdx + 1}`}
                    specialKey={`${(mapping.shippingProductPrefix || '{stage}shipproducts').replace('{stage}', sIdx.toString())}${mapping.shippingProductSpecialSuffix || 'special'}${pIdx + 1}`}
                    nameValue={p.name}
                    qtyValue={p.qty}
                    unitValue={p.unit}
                    specialValue={p.isSpecial}
                    onChange={handleUpdateWithRecalc}
                    isEditable={isEditable}
                    productOptions={productOptions}
                    onDelete={() => {
                      const prefix = (mapping.shippingProductPrefix || '{stage}shipproducts').replace('{stage}', sIdx.toString());
                      onBulkUpdate?.({ [`${prefix}${pIdx + 1}`]: '', [`${prefix}${mapping.shippingProductQtySuffix || 'qty'}${pIdx + 1}`]: '' });
                    }}
                  />
                ))}
              </div>
            </div>
            <div className="mt-6 pt-6 border-t border-gray-100">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-50">發貨後尚餘</label>
                <div className="bg-[#F5F5F0] rounded-2xl p-4 min-h-[60px]">
                  {(() => {
                    const remainingStr = record[`${mapping.shipRemainingPrefix || 'shipRemaining'}${sIdx}`] || '';
                    const products = parseRemainingProducts(remainingStr);
                    if (products.length === 0) return <span className="text-sm text-gray-400 italic">無尚餘產品</span>;
                    return (
                      <div className="space-y-1">
                        {products.map((p, idx) => (
                          <div key={`rem-prod-${sIdx}-${idx}`} className="text-sm font-medium text-[#5A5A40] flex items-center gap-2">
                            <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                            {p}
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          </Card>
        );
      })}

      {isEditable && groups.shipments.length < mapping.maxShippingStages && (
        <div className="flex justify-center mb-6">
          <button 
            type="button"
            onClick={handleAddShipment}
            className="w-full py-4 border-2 border-dashed border-gray-200 rounded-2xl text-gray-400 hover:text-[#5A5A40] hover:border-[#5A5A40] hover:bg-gray-50 transition-all flex items-center justify-center gap-2 font-bold text-sm"
          >
            {(() => {
              const currentStages = getCurrentShipmentStages(record);
              const nextStage = currentStages + 1;
              return (
                <>
                  <Plus className="w-5 h-5" /> 增加發貨詳情 ({nextStage})
                </>
              );
            })()}
          </button>
        </div>
      )}

      {/* 5. 其他資訊 */}
      {groups.otherFields.length > 0 && (
        <CollapsibleSection title="其他資訊" icon={Settings} defaultOpen={false}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
            {groups.otherFields.map(key => (
              <OtherFieldItem key={key} fieldKey={key} value={record[key]} onChange={stableOnUpdate} isEditable={isEditable} />
            ))}
          </div>
        </CollapsibleSection>
      )}
    </div>
  );
});
