/**
 * 提取所有不重複的門市地點
 */
export const getUniqueStoreLocations = (orders: any[]): string[] => {
  const locations = new Set<string>();
  
  orders.forEach(order => {
    for (let i = 1; i <= 10; i++) {
      const location = order[`shipLocation${i}`] || order[`ShipLocation${i}`];
      const method = (order[`shipMethod${i}`] || order[`ShipMethod${i}`] || '').toLowerCase();
      
      // 判斷是否為門市自取
      const isStore = method.includes('store') || method.includes('門市');
      
      if (isStore && location && typeof location === 'string') {
        const trimmed = location.trim();
        if (trimmed) {
          locations.add(trimmed);
        }
      }
    }
  });
  
  return Array.from(locations).sort();
};

/**
 * 標準化日期格式 (YYYY-MM-DD)
 */
export const normalizeDate = (date: any): string | null => {
  if (!date) return null;
  
  // 處理 Excel 序列號
  if (typeof date === 'number' && date > 40000 && date < 60000) {
    const d = new Date(Math.round((date - 25569) * 86400 * 1000));
    return d.toISOString().split('T')[0];
  }

  if (typeof date !== 'string') return null;
  
  // 處理 YYYY/MM/DD 或 YYYY-MM-DD
  const cleanDate = date.trim().replace(/\//g, '-');
  
  // 處理 ISO 格式 (例如 2024-04-01T00:00:00.000Z)
  const isoMatch = cleanDate.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) {
    return isoMatch[1];
  }
  
  // 處理其他可能的格式 (例如 2024-4-1)
  const parts = cleanDate.split('-');
  if (parts.length === 3) {
    const y = parts[0];
    const m = parts[1].padStart(2, '0');
    const d = parts[2].padStart(2, '0');
    if (y.length === 4 && m.length === 2 && d.length === 2) {
      return `${y}-${m}-${d}`;
    }
  }
  
  return null;
};

/**
 * 標準化產品名稱 (用於統計分組)
 * 支援關鍵字模糊匹配：移除常見的後綴如 (新), (舊), (New), (Old) 等
 */
export const normalizeProductName = (name: string, fuzzy: boolean = true): string => {
  if (!name) return '';
  let normalized = name.trim().replace(/\s+/g, ' ').toLowerCase();
  
  if (fuzzy) {
    // 移除括號及其內容，例如 (新), (舊), (New), (Old), (盒), (包)
    normalized = normalized
      .replace(/\s*[\(\（][^）\)]*[\)\）]\s*/g, '') 
      .replace(/[\s\-_]+/g, ' ')
      .trim();
  }
  
  return normalized;
};

/**
 * 獲取原始顯示名稱 (保留第一個遇到的名稱)
 */
export const getDisplayName = (name: string): string => {
  if (!name) return '';
  return name.trim().replace(/\s+/g, ' ');
};

export interface DailyStats {
  totalShipments: number;
  totalSpecial: number;
  productCounts: Record<string, {
    displayName: string;
    qty: number;
  }>;
}

/**
 * 從訂單中提取特定索引的產品數據 (支援多種欄位名稱變體)
 */
export const extractProductData = (order: any, pIdx: number, sIdx?: number) => {
  let name = '';
  let qtyVal: any = null;
  let unit = '';
  let isSpecial = false;

  if (sIdx !== undefined) {
    // 優先從發貨階段提取
    name = order[`${sIdx}shipproducts${pIdx}`] || order[`${sIdx}shiproducts${pIdx}`];
    qtyVal = order[`${sIdx}shipproductsqty${pIdx}`] || order[`${sIdx}shiproductsqty${pIdx}`] || 
             order[`${sIdx}shipproductsQTY${pIdx}`] || order[`${sIdx}shiproductsQTY${pIdx}`];
    unit = order[`${sIdx}shipproductsunit${pIdx}`] || order[`${sIdx}shiproductsunit${pIdx}`] || '';
    isSpecial = (order[`${sIdx}shipproductsspecial${pIdx}`] === true) || (order[`${sIdx}shiproductsspecial${pIdx}`] === true);
  } else {
    // 從訂單詳情提取
    name = order[`OrderProductName${pIdx}`] || order[`orderProductName${pIdx}`];
    qtyVal = order[`OrderProductQty${pIdx}`] || order[`orderProductQTY${pIdx}`] || 
             order[`OrderProductQTY${pIdx}`] || order[`orderProductQty${pIdx}`];
    unit = order[`OrderProductUnit${pIdx}`] || order[`orderProductUnit${pIdx}`] || '';
    isSpecial = (order[`OrderProductSpecial${pIdx}`] === true) || (order[`orderProductSpecial${pIdx}`] === true);
  }

  return { name, qty: parseInt(qtyVal) || 0, unit, isSpecial };
};

/**
 * 計算指定日期的統計數據
 * 基於發貨產品清單 (XshipproductsY)
 */
export const getDailyStats = (orders: any[], date: string, storeFilter?: string): DailyStats => {
  let totalShipments = 0;
  let totalSpecial = 0;
  const productCounts: Record<string, { displayName: string; qty: number }> = {};
  
  const targetDate = normalizeDate(date);
  if (!targetDate) return { totalShipments: 0, totalSpecial: 0, productCounts: {} };

  orders.forEach(order => {
    // 遍歷 10 個發貨階段
    for (let i = 1; i <= 10; i++) {
      const rawShipDate = order[`shipDate${i}`] || order[`ShipDate${i}`];
      const shipDate = normalizeDate(rawShipDate);
      
      // 只處理日期匹配的發貨階段
      if (shipDate === targetDate) {
        const shipLocation = order[`shipLocation${i}`] || order[`ShipLocation${i}`] || '';
        const shipMethod = (order[`shipMethod${i}`] || order[`ShipMethod${i}`] || '').toLowerCase();
        const isStore = shipMethod.includes('store') || shipMethod.includes('門市');

        // 如果有門市過濾，檢查是否匹配
        if (storeFilter && storeFilter !== 'all') {
          if (!isStore || shipLocation.trim() !== storeFilter.trim()) {
            continue;
          }
        }

        totalShipments++;

        // 檢查該發貨階段是否有特別款
        let hasSpecial = false;
        let hasProductsInShipment = false;
        
        // 統計該階段的產品
        for (let j = 1; j <= 20; j++) {
          const { name, qty, unit, isSpecial } = extractProductData(order, j, i);

          if (isSpecial) hasSpecial = true;

          if (name && qty > 0) {
            hasProductsInShipment = true;
            const normalized = normalizeProductName(name, false);
            const display = getDisplayName(name);
            // 使用名稱 + 單位作為 Key，避免不同單位的產品被錯誤合併
            const statsKey = `${normalized}|${unit}`;

            if (!productCounts[statsKey]) {
              productCounts[statsKey] = { 
                displayName: `${display}${unit ? ` (${unit})` : ''}`, 
                qty: 0 
              };
            }
            productCounts[statsKey].qty += qty;
          }
        }

        // 如果發貨清單為空，回退到訂單產品清單 (不限於第一階段，只要該階段沒填產品就嘗試回退)
        if (!hasProductsInShipment) {
          for (let j = 1; j <= 20; j++) {
            const { name, qty, unit } = extractProductData(order, j);
            
            if (name && qty > 0) {
              const normalized = normalizeProductName(name, false);
              const display = getDisplayName(name);
              const statsKey = `${normalized}|${unit}`;

              if (!productCounts[statsKey]) {
                productCounts[statsKey] = { 
                  displayName: `${display}${unit ? ` (${unit})` : ''}`, 
                  qty: 0 
                };
              }
              productCounts[statsKey].qty += qty;
            }
          }
        }

        if (hasSpecial) {
          totalSpecial++;
        }
      }
    }
  });

  return {
    totalShipments,
    totalSpecial,
    productCounts
  };
};
