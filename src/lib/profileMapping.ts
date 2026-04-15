import { doc, getDoc, Timestamp } from 'firebase/firestore';
import { db } from '../firebase';

export interface ProfileMapping {
  enabled: boolean;
  sourceType: string;
  lastUsedColumns?: string[];
  basicFields: Record<string, string>;
  orderProductNamePrefix: string;
  orderProductQtyPrefix: string;
  orderProductUnitPrefix?: string;
  maxOrderProducts: number;
  shippingDatePrefix: string;
  shippingMethodPrefix: string;
  shippingLocationPrefix: string;
  shipRemainingPrefix?: string;
  csNamePrefix?: string;
  sfNumberPrefix?: string;
  shippingProductPrefix: string;
  shippingProductQtySuffix: string;
  shippingProductUnitSuffix?: string;
  shippingProductSpecialSuffix?: string;
  maxShippingStages: number;
  maxShippingProducts: number;
  giftField: string;
  statusField?: string;
  statusPrefix?: string;
  shipRemainingField?: string;
  csNameField?: string;
  sfNumberField?: string;
  updatedAt: any;
  updatedBy: string;
}

export const detectSourceType = (record: any): string => {
  if (!record) return 'default';
  // 根據欄位特徵判斷數據來源
  if (record['Order No.'] !== undefined || record['OrderID'] !== undefined) return '91app';
  if (record['Receipt No.'] !== undefined || record['receiptNo'] !== undefined) return 'offline';
  if (record['Event Name'] !== undefined || record['eventName'] !== undefined) return 'timetree';
  if (record['orderId'] !== undefined && record['uid'] !== undefined) return 'manual';
  return 'default';
};

export const fetchMapping = async (sourceType: string): Promise<ProfileMapping | null> => {
  try {
    // 優先讀取特定來源的映射
    const specificRef = doc(db, 'settings/profileMapping', sourceType);
    const specificSnap = await getDoc(specificRef);
    if (specificSnap.exists()) {
      return specificSnap.data() as ProfileMapping;
    }
    
    // 備用：讀取預設映射
    const defaultRef = doc(db, 'settings/profileMapping', 'default');
    const defaultSnap = await getDoc(defaultRef);
    if (defaultSnap.exists()) {
      return defaultSnap.data() as ProfileMapping;
    }
    
    return null;
  } catch (error) {
    console.error('Failed to fetch mapping:', error);
    return null;
  }
};

export const parseGiftList = (giftList: any): string[] => {
  if (!giftList || typeof giftList !== 'string') return [];
  if (giftList.trim() === '') return [];
  
  // 按逗號分割
  return giftList.split(',').map(g => g.trim()).filter(g => g !== '');
};

export const getProductOptions = (record: any, maxOrderProducts: number = 20) => {
  const options: { value: string; label: string; source: string }[] = [];
  
  if (!record) return options;

  // 1. 安全獲取訂單產品
  for (let i = 1; i <= maxOrderProducts; i++) {
    try {
      const productName = record[`OrderProductName${i}`] || record[`orderProductName${i}`];
      if (productName && typeof productName === 'string' && productName.trim() !== '') {
        // 嘗試多種可能的數量欄位名稱
        const qty = record[`OrderProductQTY${i}`] || record[`orderProductQTY${i}`] || record[`OrderProductQty${i}`] || record[`orderProductQty${i}`] || '';
        
        options.push({
          value: productName.trim(),
          label: `${productName.trim()} ${qty}`.trim(),
          source: 'product'
        });
      }
    } catch (e) {
      console.warn(`Error reading OrderProductName${i}:`, e);
    }
  }
  
  // 2. 安全獲取贈品
  try {
    const giftList = record.giftList || record.GiftList || record.giftlist || '';
    if (typeof giftList === 'string' && giftList.trim() !== '') {
      // 支援多種分隔符
      const gifts = giftList.split(/[,\s;]+/)
        .map(g => g.trim())
        .filter(g => g !== '' && g.length < 50);
        
      gifts.forEach(gift => {
        if (!options.find(o => o.value === gift)) {
          options.push({
            value: gift,
            label: `[贈品] ${gift}`,
            source: 'gift'
          });
        }
      });
    }
  } catch (e) {
    console.warn('Error parsing giftList:', e);
  }
  
  return options;
};
