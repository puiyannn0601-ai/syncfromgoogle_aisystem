import { Timestamp } from 'firebase/firestore';

export interface DataConflict {
  id?: string;
  orderId: string;        // 關聯訂單號
  orderName: string;      // 客戶姓名（方便辨識）
  field: string;          // 衝突欄位名稱
  currentValue: any;      // 系統目前的值
  excelValue: any;        // Excel 中的新值
  source: string;         // 來源（如 'Batch_Repair_20240410'）
  isManuallyModified: boolean;  // 系統值是否被人手修改過
  status: 'pending' | 'resolved' | 'ignored';
  detectedAt: Timestamp;
  resolvedAt?: Timestamp;
  resolvedBy?: string;
  resolvedAction?: 'use_excel' | 'keep_current' | 'manual_input';
  manualInputValue?: any;
}
