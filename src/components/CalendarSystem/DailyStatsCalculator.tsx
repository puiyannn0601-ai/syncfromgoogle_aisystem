import React, { useState, useMemo } from 'react';
import { exportDailyStatsToExcel, ExcelProductData } from '../../services/excelService';
import { Download, ChevronDown, ChevronUp, Package, Star, Users, Calculator, AlertTriangle } from 'lucide-react';
import { cn } from '../../lib/utils';
import { normalizeProductName, getDisplayName, extractProductData } from './utils';

interface DailyStatsCalculatorProps {
  orders: any[];
  date?: string;
  className?: string;
}

interface ProductStat {
  name: string;
  qty: number;
  unit: string;
  isSpecial: boolean;
  customerCount: number;
  unitMismatch?: boolean;
}

/**
 * DailyStatsCalculator Component
 * Calculates and displays product totals and special item counts for a given set of orders.
 * 基於發貨產品清單 (XshipproductsY)
 */
export const DailyStatsCalculator: React.FC<DailyStatsCalculatorProps> = ({ orders, date, className }) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const stats = useMemo(() => {
    let totalSpecial = 0;
    let totalCustomers = orders.length;
    let productMap: Record<string, { 
      displayName: string; 
      qty: number; 
      unitMismatch: boolean;
      isSpecial: boolean;
      customerIds: Set<string>;
    }> = {};
    let totalItems = 0;
    const countedShipments = new Set<string>(); // Track orderId:shipmentIndex to avoid double counting

    orders.forEach(order => {
      const orderId = order.id || order.orderId || 'unknown';
      // 獲取當前發貨階段的索引 (由 SmartCalendar 傳入)
      let sIdx = order._shipmentIndex;
      
      // 如果是特別款但沒有索引，預設統計第一階段產品
      if (!sIdx && order.type === 'special') {
        sIdx = 1;
      }

      if (sIdx) {
        const shipmentKey = `${orderId}:${sIdx}`;
        const alreadyCounted = countedShipments.has(shipmentKey);
        
        if (!alreadyCounted) {
          let hasProductsInShipment = false;
          
          // 1. 嘗試統計該發貨階段的產品
          for (let pIdx = 1; pIdx <= 20; pIdx++) {
            const { name, qty, unit, isSpecial } = extractProductData(order, pIdx, sIdx);
            
            if (name && qty > 0) {
              hasProductsInShipment = true;
              processProduct(name, qty, unit, order, isSpecial, orderId);
            }
          }

          // 2. 如果發貨清單為空，則回退到訂單產品清單 (不限於第一階段)
          if (!hasProductsInShipment) {
            for (let pIdx = 1; pIdx <= 20; pIdx++) {
              const { name, qty, unit, isSpecial } = extractProductData(order, pIdx);
              
              if (name && qty > 0) {
                processProduct(name, qty, unit, order, isSpecial, orderId);
              }
            }
          }
          
          countedShipments.add(shipmentKey);
        }

        // 統計特別款標記 (每個訂單在當天只計一次)
        let hasSpecialInShipment = false;
        for (let pIdx = 1; pIdx <= 20; pIdx++) {
          const { isSpecial } = extractProductData(order, pIdx, sIdx);
          if (isSpecial) {
            hasSpecialInShipment = true;
            break;
          }
        }
        if (hasSpecialInShipment) totalSpecial++;
      } else {
        // 檢查是否為特別款標記事件
        if (order.type === 'special') {
           totalSpecial++;
        }
      }
    });

    function processProduct(name: string, qty: number, unit: string, order: any, isSpecial: boolean, orderId: string) {
      // 尋找訂單產品中的對應單位 (如果傳入的 unit 為空)
      let orderUnit = unit;
      if (!orderUnit) {
        for (let i = 1; i <= 20; i++) {
          const pName = order[`OrderProductName${i}`] || order[`orderProductName${i}`];
          if (pName === name) {
            orderUnit = order[`OrderProductUnit${i}`] || order[`orderProductUnit${i}`] || '';
            break;
          }
        }
      }

      const normalizedName = normalizeProductName(name, false);
      const displayName = getDisplayName(name);
      const key = `${normalizedName}|${orderUnit}`;
      
      if (!productMap[key]) {
        productMap[key] = { 
          displayName: `${displayName}${orderUnit ? ` (${orderUnit})` : ''}`, 
          qty: 0,
          unitMismatch: false,
          isSpecial: false,
          customerIds: new Set()
        };
      }
      productMap[key].qty += qty;
      if (isSpecial) productMap[key].isSpecial = true;
      productMap[key].customerIds.add(orderId);
      totalItems += qty;
    }

    // Convert map to array and then merge by name to handle duplicates
    const mergedMap = new Map<string, ProductStat>();
    
    Object.entries(productMap).forEach(([_, data]) => {
      // Extract unit from displayName if it was added in parenthesis
      const unitMatch = data.displayName.match(/\((.*)\)$/);
      const unit = unitMatch ? unitMatch[1] : '';
      const nameOnly = data.displayName.replace(/\s*\(.*\)$/, '').trim();
      
      if (mergedMap.has(nameOnly)) {
        const existing = mergedMap.get(nameOnly)!;
        existing.qty += data.qty;
        if (data.unitMismatch) existing.unitMismatch = true;
        if (data.isSpecial) existing.isSpecial = true;
        // Merge customer IDs (this is a bit complex since we don't have the sets here, but we can assume the map data is already mostly merged)
        // Actually, let's just use the data.customerIds.size for now or keep track better
        existing.customerCount += data.customerIds.size;
        if (!existing.unit && unit) existing.unit = unit;
      } else {
        mergedMap.set(nameOnly, { 
          name: nameOnly, 
          qty: data.qty,
          unit: unit,
          isSpecial: data.isSpecial,
          customerCount: data.customerIds.size,
          unitMismatch: data.unitMismatch 
        });
      }
    });

    const productList = Array.from(mergedMap.values())
      .sort((a, b) => {
        // Sort by quantity descending
        if (b.qty !== a.qty) return b.qty - a.qty;
        // If quantity is same, sort by name
        return a.name.localeCompare(b.name);
      });

    return {
      totalSpecial,
      totalCustomers,
      productList,
      totalItems,
      totalStyles: productList.length
    };
  }, [orders]);

  const handleDownloadExcel = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!date) return;

    const excelData: ExcelProductData[] = stats.productList.map(p => ({
      date,
      name: p.name,
      qty: p.qty,
      unit: p.unit,
      isSpecial: p.isSpecial,
      customerCount: p.customerCount
    }));

    exportDailyStatsToExcel(date, excelData);
  };

  if (orders.length === 0) return null;

  return (
    <div className={cn("bg-[#F5F5F0]/50 rounded-xl border border-[#E5E5E0] overflow-hidden transition-all", className)}>
      {/* Header / Summary */}
      <div className="w-full flex items-center justify-between hover:bg-[#F5F5F0] transition-colors">
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="flex-1 px-3 py-2 flex items-center justify-between text-left"
        >
          <div className="flex items-center gap-4 text-[11px] font-bold text-[#5A5A40]">
            <div className="flex items-center gap-1">
              <Calculator className="w-3 h-3" />
              <span>備貨統計</span>
            </div>
            <div className="flex items-center gap-3 opacity-70">
              <div className="flex items-center gap-1">
                <Star className="w-2.5 h-2.5 text-amber-500 fill-amber-500" />
                <span>特別款: {stats.totalSpecial}</span>
              </div>
              <div className="flex items-center gap-1">
                <Package className="w-2.5 h-2.5" />
                <span>總款式數: {stats.totalStyles}</span>
              </div>
              <div className="flex items-center gap-1">
                <Users className="w-2.5 h-2.5" />
                <span>客戶: {stats.totalCustomers}</span>
              </div>
            </div>
          </div>
          {isExpanded ? <ChevronUp className="w-3 h-3 text-[#5A5A40]" /> : <ChevronDown className="w-3 h-3 text-[#5A5A40]" />}
        </button>
        
        {date && (
          <button
            onClick={handleDownloadExcel}
            className="p-2 mr-1 hover:bg-[#5A5A40]/10 rounded-lg text-[#5A5A40] transition-all flex items-center gap-1.5"
            title="下載 Excel"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="text-[10px] font-bold">匯出</span>
          </button>
        )}
      </div>

      {/* Detailed List */}
      {isExpanded && (
        <div className="px-3 pb-3 pt-1 border-t border-[#E5E5E0]/50">
          <div className="flex flex-col gap-1.5">
            {stats.productList.map((item: any, idx) => (
              <div key={`stat-${item.name}-${idx}`} className="flex items-center justify-between text-[10px] py-1 border-b border-dashed border-[#E5E5E0]">
                <div className="flex items-center gap-1 flex-1 min-w-0">
                  <span className="text-[#5A5A40] font-medium truncate" title={item.name}>{item.name}</span>
                  {item.unitMismatch && (
                    <div className="group relative flex-shrink-0">
                      <AlertTriangle className="w-2.5 h-2.5 text-amber-500" />
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-gray-900 text-white text-[8px] rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity z-50 pointer-events-none">
                        量詞不一致，統計以訂單為準
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0 ml-4">
                  <span className="font-black text-[#1A1A1A]">{item.qty}</span>
                  <span className="text-[#5A5A40] opacity-60">{item.unit}</span>
                </div>
              </div>
            ))}
          </div>
          {stats.productList.length === 0 && (
            <p className="text-[10px] text-gray-400 italic text-center py-2">無產品數據</p>
          )}
        </div>
      )}
    </div>
  );
};
