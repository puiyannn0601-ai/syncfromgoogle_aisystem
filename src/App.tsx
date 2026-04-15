/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import Dashboard from './pages/Dashboard';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import * as XLSX from 'xlsx';
import React, { useState, useEffect, useRef, useMemo, useCallback, memo, useContext } from 'react';
import { BrowserRouter, Routes, Route, Navigate, NavLink } from 'react-router-dom';
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged, 
  signOut,
  type User
} from 'firebase/auth';
import { 
  collection, 
  addDoc, 
  query, 
  where, 
  onSnapshot, 
  orderBy,
  Timestamp,
  getDocs,
  limit,
  getDoc,
  setDoc,
  getDocFromServer,
  getCountFromServer,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp,
  writeBatch,
  runTransaction
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL, uploadBytesResumable } from 'firebase/storage';
import { auth, db, storage } from './firebase';
import { 
  FileText, 
  Upload, 
  Search, 
  Download, 
  Zap,
  Plus, 
  LogOut, 
  Loader2, 
  CheckCircle2, 
  AlertCircle,
  AlertTriangle,
  Filter,
  XCircle,
  Table as TableIcon,
  History,
  User as UserIcon,
  Package,
  Truck,
  Gift,
  Camera,
  Pencil,
  Edit3,
  Trash2,
  X,
  Calendar,
  Check,
  Clock,
  Shield,
  Users,
  Globe,
  Settings2,
  Save,
  FileSpreadsheet,
  RefreshCw,
  ChevronRight,
  Store,
  Brain,
} from 'lucide-react';

import { ProfileMappingSettings, DEFAULT_MAPPING, type ProfileMapping } from './components/ProfileMappingSettings';
import { CANONICAL_INVOICE_FIELDS, FIELD_ALIAS } from './constants/schema';
import { cn, parseDateToYYYYMMDD } from './lib/utils';
import { ProfileMappingModal } from './components/ProfileMappingModal';
import { AbbreviationModal } from './components/AbbreviationModal';
import { runFullDiagnosis } from './diagnostics';
import Sidebar from './components/Sidebar';
import FirstOrderFlow from './pages/FirstOrderFlow';
import MonitoringCenter from './pages/MonitoringCenter';
import Invoices from './pages/Invoices';
import SmartCalendarPage from './pages/SmartCalendar';
import Waybill from './pages/Waybill';
import Admin from './pages/Admin';
import UploadHistory from './pages/UploadHistory';
import KnownIssues from './pages/KnownIssues';
import SystemSettings from './pages/SystemSettings';

import { DailyReportHistory } from './components/DailyReportHistory';
import { WaybillTemplateEditor } from './components/CalendarSystem/WaybillTemplateEditor';
import { CustomerProfileModal } from './components/CustomerProfileModal';
import { getFirstShipmentDate, applyFirstShipmentDate } from './utils/shipmentDate';

import { Step1Upload } from './components/FlowSteps/Step1Upload';
import { Step2AutoSchedule } from './components/FlowSteps/Step2AutoSchedule';
import { Step3EditablePreview } from './components/FlowSteps/Step3EditablePreview';
import { Step4FinalConfirm } from './components/FlowSteps/Step4FinalConfirm';

const uploadExcelToStorage = async (file: File, uploadId: string) => {
  try {
    const storageRef = ref(storage, `excel_backups/${uploadId}_${file.name}`);
    await uploadBytes(storageRef, file);
    const downloadUrl = await getDownloadURL(storageRef);
    
    // 記錄到 Firestore
    await addDoc(collection(db, 'excel_backups'), {
      uploadId,
      fileName: file.name,
      fileUrl: downloadUrl,
      uploadedAt: serverTimestamp(),
      uploadedBy: auth.currentUser?.uid,
      recordCount: 0 
    });
    
    return { downloadUrl, fileName: file.name };
  } catch (error) {
    console.error('Error uploading excel to storage:', error);
    return null;
  }
};

// Provider-agnostic AI helper: prefers n1n.ai when `n1n_api_key` is set,
// Uses n1n.ai as the sole AI provider.
async function generateAIContent(params: any) {
  const n1nKey = localStorage.getItem('n1n_api_key') || (import.meta as any).env?.VITE_N1N_API_KEY || (process.env as any).N1N_API_KEY;

  if (!n1nKey) {
    throw new Error('No n1n.ai API key configured. Please set `manual_n1n_api_key` in System Settings or VITE_N1N_API_KEY in env.');
  }

  let messages: any[] = [];
  let hasImage = false;

  if (params.messages) {
    messages = params.messages;
  } else if (params.contents) {
    for (const c of params.contents) {
      const role = c.role === 'model' ? 'assistant' : 'user';
      const contentParts: any[] = [];

      if (Array.isArray(c.parts)) {
        for (const p of c.parts) {
          if (p.text) {
            contentParts.push({ type: 'text', text: p.text });
          }
          if (p.inlineData) {
            contentParts.push({
              type: 'image_url',
              image_url: {
                url: `data:${p.inlineData.mimeType};base64,${p.inlineData.data}`
              }
            });
            hasImage = true;
          }
        }
      }

      if (contentParts.length > 0) {
        if (contentParts.length === 1 && contentParts[0].type === 'text') {
          messages.push({ role, content: contentParts[0].text });
        } else {
          messages.push({ role, content: contentParts });
        }
      }
    }
  } else {
    messages = [{ role: 'user', content: String(params) }];
  }

  const model = params.model && !params.model.startsWith('gemini') && !params.model.startsWith('gpt') /* legacy guard */
    ? params.model
    : 'gpt-4o-mini';

  const body: any = {
    model,
    messages,
    max_tokens: params.max_tokens || 4096
  };

  const res = await fetch('https://api.n1n.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${n1nKey}`
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`n1n.ai error ${res.status}: ${txt}`);
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content ?? data?.choices?.[0]?.text ?? '';
  return { text, raw: data };
}



export const getStableRecordKey = (record: any): string => {
  if (!record) return `empty-${Math.random()}`;
  
  // 1. Firestore ID (most stable)
  if (record.id) return record.id;
  
  // 2. Original Index (stable within a batch)
  if (typeof record.__original_index === 'number') return `idx-${record.__original_index}`;
  
  // 3. Business Key (OrderId + Phone + Date)
  const orderId = record.orderId || record.orderid || '';
  const phone = record.phone || record.Phone || '';
  const date = record.orderDate || record.orderdate || record.OrderDate || '';
  
  if (orderId || phone || date) {
    return `biz-${orderId}-${phone}-${date}`.replace(/\s+/g, '');
  }
  
  // 4. Fallback to _uiKey if it exists
  if (record._uiKey) return record._uiKey;
  
  // 5. Last resort (should be avoided)
  return `fallback-${Math.random()}`;
};

export const formatDate = (value: any): string => {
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

export const formatDateForDisplay = (value: any): string => {
  if (typeof value === 'number' && value > 40000 && value < 60000) {
    const date = new Date((value - 25569) * 86400000);
    return date.toISOString().split('T')[0];
  }
  if (typeof value === 'string' && value.match(/^\d{4}-\d{2}-\d{2}/)) {
    return value;
  }
  if (value?.toDate) {
    return value.toDate().toISOString().split('T')[0];
  }
  return value || '';
};

interface ProblemLog {
  id?: string;
  number: number;
  description: string;
  status: 'pending' | 'solved';
  createdAt: Timestamp;
  updatedAt?: Timestamp;
}

interface TimeTreeRecord {
  id?: string;
  phone: string;
  phoneRaw: string;
  eventName: string;
  description: string;
  startDate: Timestamp;
  createdAt: Timestamp;
  uploadedBy: string;
}

interface UploadHistory {
  id?: string;
  uid: string;
  timestamp: any;
  channel: string;
  fileCount: number;
  successCount: number;
  duplicateCount: number;
  errorCount: number;
  uploadId?: string;
  fileName?: string;
  fileUrl?: string;
  batchName?: string;
}

// AI Extraction Schema
const invoiceSchema = {
  type: "object",
  properties: {
    invoiceNumber: { type: "string", description: "The invoice number" },
    date: { type: "string", description: "The date of the invoice in YYYY-MM-DD format" },
    
    vendor: { type: "string", description: "The name of the vendor" },
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          productName: { type: "string", description: "The name of the product" },
          quantity: { type: "number", description: "The quantity of the product" },
          unitPrice: { type: "number", description: "The unit price of the product" },
          totalPrice: { type: "number", description: "The total price for this item" }
        },
        required: ["productName", "quantity"]
      }
    },
    totalAmount: { type: "number", description: "The total amount of the invoice" }
  },
  required: ["invoiceNumber", "date", "vendor", "items", "totalAmount"]
};

// 定義 Order Profile & Details 頁面的所有 UI 文字
const ORDER_PROFILE_UI_TEXTS = {
  basicFields: [
    { key: 'orderId', label: '訂單編號' },
    { key: 'name', label: '客戶姓名' },
    { key: 'phone', label: '電話' },
    { key: 'address', label: '地址' },
    { key: 'remarks', label: '備註' },
    { key: 'countryCode', label: '國家代碼' },
    { key: 'channel', label: '渠道' },
    { key: 'orderDate', label: '訂單日期' },
    { key: 'description', label: '描述' },
    { key: 'shipTotal', label: '總發貨次數' }
  ],
  orderProducts: [
    { key: 'orderProductName', label: '產品名稱', suffix: '1-20' },
    { key: 'orderProductQTY', label: '數量', suffix: '1-20' }
  ],
  shipping: [
    { key: 'shipDate', label: '發貨日期', suffix: '1-10' },
    { key: 'shipMethod', label: '發貨方式', suffix: '1-10' },
    { key: 'shipLocation', label: '發貨地點/順豐單號', suffix: '1-10' }
  ],
  shippingProducts: [
    { key: 'shipproducts', label: '發貨產品', suffix: '{stage}1-20' },
    { key: 'shipproductsqty', label: '數量', suffix: '{stage}1-20' }
  ],
  gift: [
    { key: 'giftList', label: '贈品清單' }
  ]
};

// Types
interface OOSItem {
  name: string;
  period?: string;
}

interface MaxOrderItem {
  productName: string;
  maxOrders: number;
}

interface GiftMapping {
  sku: string;
  productName: string;
}

interface ValueMappingRule {
  targetAttributes: string[];
  mappingRules: { oldWord: string, newWord: string }[];
  outputFormat?: string;
  isCustomFormat?: boolean;
}

import { MultiOrderManager } from './components/MultiOrderManager';

export interface InvoiceData {
  id?: string;
  uid: string;
  uploadId?: string;
  uploadid?: string;
  name: string;
  __source_indices?: number[];
  countryCode: string;
  phone: string;
  allowCampaign: boolean | string;
  allowSMS: boolean | string;
  attribute1: string;
  attribute2: string;
  attribute3?: string;
  channel: string;
  sfNumber?: string;
  address: string;
  orderId: string;
  orderid?: string;
  orderDate: string;
  orderdate?: string;
  shiptotal?: number;
  sourcetype?: string;
  createdat?: Timestamp;
  updatedat?: Timestamp;
  
  // PascalCase fields for Merger Output
  Name?: string;
  CountryCode?: string;
  Phone?: string;
  AllowCampaign?: string;
  AllowSMS?: string;
  Attribute1?: string;
  Attribute2?: string;
  Attribute3?: string;
  Channel?: string;
  Address?: string;
  OrderID?: string;
  OrderDate?: string;
  Status?: string;
  ShipTotal?: number | string;
  
  [key: string]: any;
  
  OrderProductName1?: string;
  OrderProductQTY1?: string | number;
  OrderProductName2?: string;
  OrderProductQTY2?: string | number;
  OrderProductName3?: string;
  OrderProductQTY3?: string | number;
  OrderProductName4?: string;
  OrderProductQTY4?: string | number;
  OrderProductName5?: string;
  OrderProductQTY5?: string | number;
  OrderProductName6?: string;
  OrderProductQTY6?: string | number;
  OrderProductName7?: string;
  OrderProductQTY7?: string | number;
  OrderProductName8?: string;
  OrderProductQTY8?: string | number;
  OrderProductName9?: string;
  OrderProductQTY9?: string | number;
  OrderProductName10?: string;
  OrderProductQTY10?: string | number;
  OrderProductName11?: string;
  OrderProductQTY11?: string | number;
  OrderProductName12?: string;
  OrderProductQTY12?: string | number;
  OrderProductName13?: string;
  OrderProductQTY13?: string | number;
  OrderProductName14?: string;
  OrderProductQTY14?: string | number;
  OrderProductName15?: string;
  OrderProductQTY15?: string | number;
  OrderProductName16?: string;
  OrderProductQTY16?: string | number;
  OrderProductName17?: string;
  OrderProductQTY17?: string | number;
  OrderProductName18?: string;
  OrderProductQTY18?: string | number;
  OrderProductName19?: string;
  OrderProductQTY19?: string | number;
  OrderProductName20?: string;
  OrderProductQTY20?: string | number;
  OrderProductUnit1?: string;
  OrderProductUnit2?: string;
  OrderProductUnit3?: string;
  OrderProductUnit4?: string;
  OrderProductUnit5?: string;
  OrderProductUnit6?: string;
  OrderProductUnit7?: string;
  OrderProductUnit8?: string;
  OrderProductUnit9?: string;
  OrderProductUnit10?: string;
  OrderProductUnit11?: string;
  OrderProductUnit12?: string;
  OrderProductUnit13?: string;
  OrderProductUnit14?: string;
  OrderProductUnit15?: string;
  OrderProductUnit16?: string;
  OrderProductUnit17?: string;
  OrderProductUnit18?: string;
  OrderProductUnit19?: string;
  OrderProductUnit20?: string;
  
  GiftList?: string;
  GiftDelivery?: string;
  Remarks?: string;
  
  // Dynamic Shipping Fields (PascalCase)
  [key: `ShipDate${number}`]: string | undefined;
  [key: `ShipQtyProducts${number}`]: string | undefined;
  [key: `ShipMethod${number}`]: string | undefined;
  [key: `ShipAddress${number}`]: string | undefined;
  [key: `ShipProducts${number}`]: string | undefined;
  [key: `ShipLocation${number}`]: string | undefined;
  [key: `ShipRemaining${number}`]: string | undefined;
  [key: `shipRemaining${number}`]: string | undefined;
  [key: `shipRemainingQty${number}`]: string | undefined;
  [key: `ProductRemaining${number}`]: string | undefined;
  [key: `Status${number}`]: string | undefined;
  [key: `status${number}`]: string | undefined;
  [key: `CS${number}`]: string | undefined;
  [key: `cs${number}`]: string | undefined;
  [key: `ShipRemarks${number}`]: string | undefined;

  // Legacy fields (kept for compatibility)
  orderProductName1?: string;
  orderProductQTY1?: string;
  orderProductSKU1?: string;
  orderProductPartNo1?: string;
  orderProductName2?: string;
  orderProductQTY2?: string;
  orderProductSKU2?: string;
  orderProductPartNo2?: string;
  orderProductName3?: string;
  orderProductQTY3?: string;
  orderProductSKU3?: string;
  orderProductPartNo3?: string;
  orderProductName4?: string;
  orderProductQTY4?: string;
  orderProductSKU4?: string;
  orderProductPartNo4?: string;
  orderProductName5?: string;
  orderProductQTY5?: string;
  orderProductSKU5?: string;
  orderProductPartNo5?: string;
  giftList?: string;
  giftDelivery?: string;
  shipTotal?: number;
  remarks?: string;
  deliveryDate?: string;
  totalAmount?: number;
  orderTime?: number;
  shipMethod1?: string;
  shipLocation1?: string;
  shipDate1?: string;
  shipProducts1?: string;
  ship_qty_products1?: string;
  shipdate1?: string;
  ship_method1?: string;
  ship_address1?: string;
  ship_remarks1?: string;
  productRemaining1?: string;
  shipRemaining1?: string;
  status1?: 'done' | 'pending' | 'checked';
  cs1?: string;
  
  // New fields for multiple products per shipping group
  [key: `${number}shipproducts${number}`]: string | undefined;
  [key: `${number}shipproductsqty${number}`]: string | number | undefined;
  [key: `${number}shipproductsunit${number}`]: string | undefined;
  [key: `${number}shipproductsspecial${number}`]: boolean | undefined;
  
  shipMethod2?: string;
  shipLocation2?: string;
  shipDate2?: string;
  shipProducts2?: string;
  ship_qty_products2?: string;
  shipdate2?: string;
  ship_method2?: string;
  ship_address2?: string;
  ship_remarks2?: string;
  productRemaining2?: string;
  shipRemaining2?: string;
  status2?: 'done' | 'pending' | 'checked';
  cs2?: string;
  shipMethod3?: string;
  shipLocation3?: string;
  shipDate3?: string;
  shipQTYProducts3?: string;
  ship_qty_products3?: string;
  shipdate3?: string;
  ship_method3?: string;
  ship_address3?: string;
  ship_remarks3?: string;
  productRemaining3?: string;
  shipRemaining3?: string;
  status3?: 'done' | 'pending' | 'checked';
  cs3?: string;
  noReply?: boolean;
  cs?: string;
  invoiceUrl?: string;
  status: 'done' | 'pending' | 'checked';
  createdAt: any;
  isDuplicate?: boolean;
  duplicateType?: 'existing' | 'batch';
  giftDeliveryStatus1?: 'done' | 'pending';
  giftDeliveryStatus2?: 'done' | 'pending';
  giftDeliveryStatus3?: 'done' | 'pending';
  gift1?: string;
  gift2?: string;
  gift3?: string;
  description?: string;
  _raw?: any;
}

const ALLOWED_INVOICE_FIELDS = [
  'id', 'uid', 'uploadId', 'name', 'countryCode', 'phone', 'allowCampaign', 'allowSMS',
  'attribute1', 'attribute2', 'attribute3', 'channel', 'sfNumber', 'address', 'description',
  'orderId', 'orderDate', 'orderProductName1', 'orderProductQTY1',
  'orderProductName2', 'orderProductQTY2', 'orderProductName3', 'orderProductQTY3',
  'orderProductName4', 'orderProductQTY4', 'orderProductName5', 'orderProductQTY5',
  'orderProductName6', 'orderProductQTY6', 'orderProductName7', 'orderProductQTY7',
  'orderProductName8', 'orderProductQTY8', 'orderProductName9', 'orderProductQTY9',
  'orderProductName10', 'orderProductQTY10', 'orderProductName11', 'orderProductQTY11',
  'orderProductName12', 'orderProductQTY12', 'orderProductName13', 'orderProductQTY13',
  'orderProductName14', 'orderProductQTY14', 'orderProductName15', 'orderProductQTY15',
  'orderProductName16', 'orderProductQTY16', 'orderProductName17', 'orderProductQTY17',
  'orderProductName18', 'orderProductQTY18', 'orderProductName19', 'orderProductQTY19',
  'orderProductName20', 'orderProductQTY20',
  'OrderProductUnit1', 'OrderProductUnit2', 'OrderProductUnit3', 'OrderProductUnit4', 'OrderProductUnit5',
  'OrderProductUnit6', 'OrderProductUnit7', 'OrderProductUnit8', 'OrderProductUnit9', 'OrderProductUnit10',
  'OrderProductUnit11', 'OrderProductUnit12', 'OrderProductUnit13', 'OrderProductUnit14', 'OrderProductUnit15',
  'OrderProductUnit16', 'OrderProductUnit17', 'OrderProductUnit18', 'OrderProductUnit19', 'OrderProductUnit20',
  'giftList', 'giftDelivery', 'shipTotal', 'productRemaining', 'createdAt', 'status', 'remarks', 'deliveryDate', 'cs', 'csName', 
  'totalAmount', 'orderTime',
  'status1', 'status2', 'status3', 'status4', 'status5', 'status6', 'status7', 'status8', 'status9', 'status10',
  'invoiceUrl', 'imagePath',
  'shipMethod1', 'shipLocation1', 'shipDate1', 'shipProducts1', 'productRemaining1', 'shipRemaining1', 'shipQtyProducts1', 'shipQTYProducts1', 'shipRemarks1', 'shipAddress1', 'cs1',
  'shipMethod2', 'shipLocation2', 'shipDate2', 'shipProducts2', 'productRemaining2', 'shipRemaining2', 'shipQtyProducts2', 'shipQTYProducts2', 'shipRemarks2', 'shipAddress2', 'cs2',
  'shipMethod3', 'shipLocation3', 'shipDate3', 'shipProducts3', 'productRemaining3', 'shipRemaining3', 'shipQtyProducts3', 'shipQTYProducts3', 'shipRemarks3', 'shipAddress3', 'cs3',
  'shipMethod4', 'shipLocation4', 'shipDate4', 'shipProducts4', 'productRemaining4', 'shipRemaining4', 'shipQtyProducts4', 'shipQTYProducts4', 'shipRemarks4', 'shipAddress4', 'cs4',
  'shipMethod5', 'shipLocation5', 'shipDate5', 'shipProducts5', 'productRemaining5', 'shipRemaining5', 'shipQtyProducts5', 'shipQTYProducts5', 'shipRemarks5', 'shipAddress5', 'cs5',
  'shipMethod6', 'shipLocation6', 'shipDate6', 'shipProducts6', 'productRemaining6', 'shipRemaining6', 'shipQtyProducts6', 'shipQTYProducts6', 'shipRemarks6', 'shipAddress6', 'cs6',
  'shipMethod7', 'shipLocation7', 'shipDate7', 'shipProducts7', 'productRemaining7', 'shipRemaining7', 'shipQtyProducts7', 'shipQTYProducts7', 'shipRemarks7', 'shipAddress7', 'cs7',
  'shipMethod8', 'shipLocation8', 'shipDate8', 'shipProducts8', 'productRemaining8', 'shipRemaining8', 'shipQtyProducts8', 'shipQTYProducts8', 'shipRemarks8', 'shipAddress8', 'cs8',
  'shipMethod9', 'shipLocation9', 'shipDate9', 'shipProducts9', 'productRemaining9', 'shipRemaining9', 'shipQtyProducts9', 'shipQTYProducts9', 'shipRemarks9', 'shipAddress9', 'cs9',
  'shipMethod10', 'shipLocation10', 'shipDate10', 'shipProducts10', 'productRemaining10', 'shipRemaining10', 'shipQtyProducts10', 'shipQTYProducts10', 'shipRemarks10', 'shipAddress10', 'cs10',
  'noReply', 'isDuplicate', 'duplicateType',
  'giftDeliveryStatus1', 'giftDeliveryStatus2', 'giftDeliveryStatus3',
  'gift1', 'gift2', 'gift3',
  'description',
  '__original_index', '__source_indices',
  // PascalCase versions
  'Name', 'CountryCode', 'Phone', 'AllowCampaign', 'AllowSMS', 'Attribute1', 'Attribute2', 'Attribute3', 'Channel', 'Address', 'OrderID', 'OrderDate', 'Description',
  'OrderProductName1', 'OrderProductQTY1', 'OrderProductName2', 'OrderProductQTY2', 'OrderProductName3', 'OrderProductQTY3', 'OrderProductName4', 'OrderProductQTY4', 'OrderProductName5', 'OrderProductQTY5',
  'OrderProductName6', 'OrderProductQTY6', 'OrderProductName7', 'OrderProductQTY7', 'OrderProductName8', 'OrderProductQTY8', 'OrderProductName9', 'OrderProductQTY9', 'OrderProductName10', 'OrderProductQTY10',
  'OrderProductName11', 'OrderProductQTY11', 'OrderProductName12', 'OrderProductQTY12', 'OrderProductName13', 'OrderProductQTY13', 'OrderProductName14', 'OrderProductQTY14', 'OrderProductName15', 'OrderProductQTY15',
  'OrderProductName16', 'OrderProductQTY16', 'OrderProductName17', 'OrderProductQTY17', 'OrderProductName18', 'OrderProductQTY18', 'OrderProductName19', 'OrderProductQTY19', 'OrderProductName20', 'OrderProductQTY20',
  'GiftList', 'GiftDelivery', 'ShipTotal', 'Remarks',
  'ShipDate1', 'ShipDate2', 'ShipDate3', 'ShipDate4', 'ShipDate5', 'ShipDate6', 'ShipDate7', 'ShipDate8', 'ShipDate9', 'ShipDate10',
  'ShipMethod1', 'ShipMethod2', 'ShipMethod3', 'ShipMethod4', 'ShipMethod5', 'ShipMethod6', 'ShipMethod7', 'ShipMethod8', 'ShipMethod9', 'ShipMethod10',
  'ShipAddress1', 'ShipAddress2', 'ShipAddress3', 'ShipAddress4', 'ShipAddress5', 'ShipAddress6', 'ShipAddress7', 'ShipAddress8', 'ShipAddress9', 'ShipAddress10',
  'CS1', 'CS2', 'CS3', 'CS4', 'CS5', 'CS6', 'CS7', 'CS8', 'CS9', 'CS10',
  'ShipRemarks1', 'ShipRemarks2', 'ShipRemarks3', 'ShipRemarks4', 'ShipRemarks5', 'ShipRemarks6', 'ShipRemarks7', 'ShipRemarks8', 'ShipRemarks9', 'ShipRemarks10',
  'ShipQtyProducts1', 'ShipQtyProducts2', 'ShipQtyProducts3', 'ShipQtyProducts4', 'ShipQtyProducts5', 'ShipQtyProducts6', 'ShipQtyProducts7', 'ShipQtyProducts8', 'ShipQtyProducts9', 'ShipQtyProducts10',
  'ProductRemaining1', 'ProductRemaining2', 'ProductRemaining3', 'ProductRemaining4', 'ProductRemaining5', 'ProductRemaining6', 'ProductRemaining7', 'ProductRemaining8', 'ProductRemaining9', 'ProductRemaining10',
  'ShipRemaining1', 'ShipRemaining2', 'ShipRemaining3', 'ShipRemaining4', 'ShipRemaining5', 'ShipRemaining6', 'ShipRemaining7', 'ShipRemaining8', 'ShipRemaining9', 'ShipRemaining10',
  'ShipLocation1', 'ShipLocation2', 'ShipLocation3', 'ShipLocation4', 'ShipLocation5', 'ShipLocation6', 'ShipLocation7', 'ShipLocation8', 'ShipLocation9', 'ShipLocation10',
  'ShipProducts1', 'ShipProducts2', 'ShipProducts3', 'ShipProducts4', 'ShipProducts5', 'ShipProducts6', 'ShipProducts7', 'ShipProducts8', 'ShipProducts9', 'ShipProducts10',
  'shipRemaining1', 'shipRemaining2', 'shipRemaining3', 'shipRemaining4', 'shipRemaining5', 'shipRemaining6', 'shipRemaining7', 'shipRemaining8', 'shipRemaining9', 'shipRemaining10',
  'shipRemainingQty1', 'shipRemainingQty2', 'shipRemainingQty3', 'shipRemainingQty4', 'shipRemainingQty5', 'shipRemainingQty6', 'shipRemainingQty7', 'shipRemainingQty8', 'shipRemainingQty9', 'shipRemainingQty10'
];

interface Memo {
  id?: string;
  uid: string;
  text: string;
  status: 'done' | 'pending';
  csName: string;
  createdAt: any;
}

interface UserProfile {
  uid: string;
  email: string;
  role: 'admin' | 'user';
  status: 'approved' | 'pending' | 'denied';
  createdAt: any;
}

interface AuditLog {
  id: string;
  timestamp: any;
  operator: string;
  operatorUid: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'BATCH_REPAIR' | 'AUTO_SCHEDULE';
  targetId: string;
  targetType: 'invoice' | 'profile' | 'setting';
  changes?: Record<string, { old: any, new: any }>;
  details?: string;
  ipAddress?: string;
  userAgent?: string;
}

const CS_NAMES = ["Helen", "Myrna", "Tammy", "Issac", "Jenny", "Marcus"];

/**
 * 全自動大小寫相容的欄位讀取工具
 * 支援：直接讀取、不分大小寫讀取、從 _raw 讀取
 */
export const getCaseInsensitiveValue = (obj: any, key: string): any => {
  if (!obj) return undefined;
  
  // 1. 嘗試直接匹配 (最快)
  if (obj[key] !== undefined && obj[key] !== null) return obj[key];
  
  // 2. 嘗試不分大小寫匹配
  const lowerKey = key.toLowerCase();
  const allKeys = Object.keys(obj);
  const foundKey = allKeys.find(k => k.toLowerCase() === lowerKey);
  if (foundKey && obj[foundKey] !== undefined && obj[foundKey] !== null) return obj[foundKey];
  
  // 3. 嘗試從 _raw 原始數據中讀取 (相容手動新增或未標準化的數據)
  if (obj._raw) {
    if (obj._raw[key] !== undefined && obj._raw[key] !== null) return obj._raw[key];
    const rawKeys = Object.keys(obj._raw);
    const foundRawKey = rawKeys.find(k => k.toLowerCase() === lowerKey);
    if (foundRawKey && obj._raw[foundRawKey] !== undefined && obj._raw[foundRawKey] !== null) return obj._raw[foundRawKey];
  }
  
  return undefined;
};

export const calculateRemaining = (record: InvoiceData, mapping: any = {}) => {
  const totals: Record<string, { qty: number; unit: string }> = {};
  
  // Get prefixes from mapping or use defaults
  const namePrefix = mapping.orderProductNamePrefix || 'OrderProductName';
  const qtyPrefix = mapping.orderProductQtyPrefix || 'OrderProductQTY';
  const unitPrefix = mapping.orderProductUnitPrefix || 'OrderProductUnit';
  const maxProducts = mapping.maxOrderProducts || 20;

  // 1. Get total quantities from OrderProduct fields
  for (let i = 1; i <= maxProducts; i++) {
    const name = getCaseInsensitiveValue(record, `${namePrefix}${i}`);
    let qty = getCaseInsensitiveValue(record, `${qtyPrefix}${i}`);
    let unit = getCaseInsensitiveValue(record, `${unitPrefix}${i}`);

    if (name && qty !== undefined) {
      const productName = String(name).trim();
      const productQty = typeof qty === 'number' ? qty : parseFloat(String(qty)) || 0;
      
      if (!unit) {
        unit = (String(productName).includes('盒') ? '盒' : '包');
      }

      const key = `${productName}|${unit}`;
      if (!totals[key]) {
        totals[key] = { qty: 0, unit: String(unit) };
      }
      totals[key].qty += productQty;
    }
  }

  // 1.1 Add Gifts to totals
  for (let i = 1; i <= 3; i++) {
    const giftName = getCaseInsensitiveValue(record, `gift${i}`);
    if (giftName) {
      const name = String(giftName).trim();
      const unit = '份'; // Default unit for gifts
      const key = `${name}|${unit}`;
      if (!totals[key]) {
        totals[key] = { qty: 0, unit };
      }
      totals[key].qty += 1; // Gifts are usually 1 per order
    }
  }

  // 2. Calculate remaining after each shipment
  const updatedFields: any = {};
  const currentRemaining: Record<string, number> = {};
  Object.entries(totals).forEach(([key, data]) => {
    currentRemaining[key] = data.qty;
  });

  const maxStages = mapping.maxShippingStages || 10;
  const maxShippingProducts = mapping.maxShippingProducts || 20;
  const shippingProductPrefix = mapping.shippingProductPrefix || '{stage}shipproducts';
  const shippingQtySuffix = mapping.shippingProductQtySuffix || 'qty';
  const shippingUnitSuffix = mapping.shippingProductUnitSuffix || 'unit';
  const shipRemainingPrefix = mapping.shipRemainingPrefix || 'shipRemaining';

  for (let sIdx = 1; sIdx <= maxStages; sIdx++) {
    const stagePrefix = shippingProductPrefix.replace('{stage}', sIdx.toString());
    for (let pIdx = 1; pIdx <= maxShippingProducts; pIdx++) {
      const sName = record[`${stagePrefix}${pIdx}` as keyof InvoiceData];
      const sQty = record[`${stagePrefix}${shippingQtySuffix}${pIdx}` as keyof InvoiceData];
      let sUnit = record[`${stagePrefix}${shippingUnitSuffix}${pIdx}` as keyof InvoiceData];

      if (sName && sQty) {
        const productName = String(sName).trim();
        const qtyValue = typeof sQty === 'number' ? sQty : parseFloat(String(sQty)) || 0;
        
        if (!sUnit) {
          const matchingKey = Object.keys(totals).find(k => k.startsWith(`${productName}|`));
          if (matchingKey) {
            sUnit = totals[matchingKey].unit;
          } else {
            sUnit = (String(productName).includes('盒') ? '盒' : '包');
          }
        }

        const key = `${productName}|${sUnit}`;
        if (currentRemaining[key] !== undefined) {
          currentRemaining[key] -= qtyValue;
        }
      }
    }

    const remainingList = Object.entries(currentRemaining)
      .filter(([_, qty]) => qty > 0)
      .map(([key, qty]) => {
        const [name, unit] = key.split('|');
        return { productName: name, remaining: qty, unit };
      });

    const remainingText = remainingList
      .map(item => `${item.productName}: ${item.remaining}${item.unit}`)
      .join(' | ');

    const canonicalRemainingKey = `shipremaining${sIdx}`;
    updatedFields[canonicalRemainingKey] = remainingText;
    // Also keep the prefix-based one for UI compatibility if needed, 
    // but ensure canonical is present
    if (`${shipRemainingPrefix}${sIdx}`.toLowerCase() !== canonicalRemainingKey) {
      updatedFields[`${shipRemainingPrefix}${sIdx}`] = remainingText;
    }
    updatedFields[`${shipRemainingPrefix}qty${sIdx}`] = JSON.stringify(remainingList);
  }

  // 3. Global productRemaining (for list view)
  const globalRemaining = Object.entries(currentRemaining)
    .map(([key, qty]) => {
      const [name, unit] = key.split('|');
      return `${name}: ${qty}${unit}`;
    })
    .join(' | ');
  updatedFields.productremaining = globalRemaining;
  updatedFields.productRemaining = globalRemaining; // Keep legacy for UI

  return updatedFields;
};

export const updateAllRemainingFields = async (orderId: string, mapping: Record<string, string> = {}) => {
  try {
    const orderRef = doc(db, 'invoices', orderId);
    const snap = await getDoc(orderRef);
    if (!snap.exists()) return;
    
    const orderData = snap.data() as InvoiceData;
    const updates = calculateRemaining(orderData, mapping);
    await updateDoc(orderRef, updates);
  } catch (error) {
    console.error("Error updating remaining fields:", error);
  }
};

const EXCEL_COLUMNS = [
  "Name", "CountryCode", "Phone", "AllowCampaign", "AllowSMS", "Attribute1", "Attribute2", "Channel", "Address", "OrderID", "OrderDate", 
  "OrderProductName1", "OrderProductQTY1", "OrderProductSKU1", "OrderProductPartNo1",
  "OrderProductName2", "OrderProductQTY2", "OrderProductSKU2", "OrderProductPartNo2",
  "OrderProductName3", "OrderProductQTY3", "OrderProductSKU3", "OrderProductPartNo3",
  "OrderProductName4", "OrderProductQTY4", "OrderProductSKU4", "OrderProductPartNo4",
  "OrderProductName5", "OrderProductQTY5", "OrderProductSKU5", "OrderProductPartNo5",
  "GiftList", "GiftDelivery", "Remarks", "Description",
  "noReply", "cs", "csName", "Status"
];

const COLUMN_TO_KEY: Record<string, string> = {
  "Name": "name",
  "CountryCode": "countryCode",
  "Phone": "phone",
  "AllowCampaign": "allowCampaign",
  "AllowSMS": "allowSMS",
  "Attribute1": "attribute1",
  "Attribute2": "attribute2",
  "Channel": "channel",
  "Address": "address",
  "OrderID": "orderId",
  "Order ID": "orderId",
  "OrderDate": "orderDate",
  "Order Date": "orderDate",
  "OrderProductName1": "orderProductName1",
  "OrderProductQTY1": "orderProductQTY1",
  "OrderProductSKU1": "orderProductSKU1",
  "OrderProductPartNo1": "orderProductPartNo1",
  "OrderProductName2": "orderProductName2",
  "OrderProductQTY2": "orderProductQTY2",
  "OrderProductSKU2": "orderProductSKU2",
  "OrderProductPartNo2": "orderProductPartNo2",
  "OrderProductName3": "orderProductName3",
  "OrderProductQTY3": "orderProductQTY3",
  "OrderProductSKU3": "orderProductSKU3",
  "OrderProductPartNo3": "orderProductPartNo3",
  "OrderProductName4": "orderProductName4",
  "OrderProductQTY4": "orderProductQTY4",
  "OrderProductSKU4": "orderProductSKU4",
  "OrderProductPartNo4": "orderProductPartNo4",
  "OrderProductName5": "orderProductName5",
  "OrderProductQTY5": "orderProductQTY5",
  "OrderProductSKU5": "orderProductSKU5",
  "OrderProductPartNo5": "orderProductPartNo5",
  "GiftList": "giftList",
  "Gift Selection": "giftList",
  "GiftDelivery": "giftDelivery",
  "Remarks": "remarks",
  "Description": "description",
  "noReply": "noReply",
  "cs": "cs",
  "csName": "csName",
  "CS Name": "csName",
  "Status": "status",
  "shipMethod1": "shipMethod1",
  "shipLocation1": "shipLocation1",
  "shipDate1": "shipDate1",
  "shipProducts1": "shipProducts1",
  "productRemaining1": "productRemaining1",
  "shipRemaining1": "shipRemaining1",
  "status1": "status1",
  "shipMethod2": "shipMethod2",
  "shipLocation2": "shipLocation2",
  "shipDate2": "shipDate2",
  "shipProducts2": "shipProducts2",
  "productRemaining2": "productRemaining2",
  "shipRemaining2": "shipRemaining2",
  "status2": "status2",
  "shipMethod3": "shipMethod3",
  "shipLocation3": "shipLocation3",
  "shipDate3": "shipDate3",
  "shipQTYProducts3": "shipQTYProducts3",
  "productRemaining3": "productRemaining3",
  "shipRemaining3": "shipRemaining3",
  "status3": "status3"
};

const TARGET_ATTRIBUTES = [
  "Name", "Phone", "OrderID", "Address", "Remarks", "CS Name", "Gift Selection", "Channel", "Order Date", "Status",
  "shipMethod1", "shipLocation1", "shipDate1", "shipProducts1",
  "shipMethod2", "shipLocation2", "shipDate2", "shipProducts2",
  "shipMethod3", "shipLocation3", "shipDate3", "shipQTYProducts3"
];

const HARDCODED_FIELDS = [
  'name', 'phone', 'orderId', 'address', 'channel', 'countryCode', 'allowCampaign', 'allowSMS',
  'attribute1', 'attribute2', 'attribute3', 'giftList', 'remarks', 'shipTotal', 'deliveryDate',
  'totalAmount', 'orderTime', 'invoiceUrl', 'status', 'createdAt', 'isDuplicate', 'duplicateType',
  'uploadId', '__original_index', '__source_indices'
];

// Add product and shipping fields to hardcoded list
for (let i = 1; i <= 20; i++) {
  HARDCODED_FIELDS.push(`OrderProductName${i}`, `OrderProductQTY${i}`, `orderProductName${i}`, `orderProductQTY${i}`);
}
for (let i = 1; i <= 10; i++) {
  HARDCODED_FIELDS.push(
    `shipDate${i}`, `shipMethod${i}`, `shipLocation${i}`, `shipProducts${i}`, 
    `productRemaining${i}`, `shipRemaining${i}`, `status${i}`, 
    `CS${i}`, `ShipDate${i}`, `ShipMethod${i}`, `ShipAddress${i}`, 
    `ShipRemarks${i}`, `ShipQtyProducts${i}`, `ShipRemaining${i}`, `ProductRemaining${i}`,
    `ShipLocation${i}`, `ShipProducts${i}`
  );
}

// --- UI Components moved to OrderDetailsRenderer.tsx ---




export const createEmptyOrder = (uid: string, customerInfo?: Partial<InvoiceData>): InvoiceData => {
  const now = new Date();
  const base: any = {
    uid,
    name: customerInfo?.name || '',
    phone: customerInfo?.phone || '',
    countryCode: customerInfo?.countryCode || '+852',
    address: customerInfo?.address || '',
    orderId: `NEW-${Date.now()}`,
    orderDate: now.toISOString().split('T')[0],
    status: 'pending',
    createdAt: Timestamp.now(),
    allowCampaign: false,
    allowSMS: false,
    attribute1: '',
    attribute2: '',
    channel: 'manual',
    description: '',
    remarks: '',
  };

  // Initialize all product fields to empty/false to avoid undefined
  for (let i = 1; i <= 20; i++) {
    base[`OrderProductName${i}`] = '';
    base[`OrderProductQTY${i}`] = '';
    base[`OrderProductUnit${i}`] = '';
    base[`OrderProductSpecial${i}`] = false;
  }
  
  return base as InvoiceData;
};

/**
 * 解析帶量詞的數量字串 (例如 "5包" -> { value: 5, unit: "包" })
 */
export const parseQuantityWithUnit = (qtyStr: string | number): { value: number, unit: string } => {
  if (typeof qtyStr === 'number') return { value: qtyStr, unit: '包' };
  if (!qtyStr) return { value: 0, unit: '包' };
  
  const match = String(qtyStr).match(/^(\d+(\.\d+)?)\s*(.*)$/);
  if (match) {
    return {
      value: parseFloat(match[1]),
      unit: match[3] || '包'
    };
  }
  return { value: 0, unit: '包' };
};

/**
 * 為現有訂單遷移量詞
 */
export const migrateOrderUnits = (record: InvoiceData): InvoiceData => {
  const newRecord = { ...record };
  for (let i = 1; i <= 20; i++) {
    const nameKey = `OrderProductName${i}` as keyof InvoiceData;
    const unitKey = `OrderProductUnit${i}` as keyof InvoiceData;
    
    if (newRecord[nameKey] && !newRecord[unitKey]) {
      const name = String(newRecord[nameKey]);
      (newRecord as any)[unitKey] = name.includes('盒') ? '盒' : '包';
    }
  }
  return newRecord;
};

/**
 * 重新計算所有發貨組的剩餘數量
 */
/**
 * 計算尚餘量並返回更新後的訂單數據
 * 尚餘量 = 訂單產品總量 - SUM(所有發貨階段中該產品 + 該量詞的已發貨數量)
 */



const PRODUCT_PACKAGE_OPTIONS: Record<string, string[]> = {
  '白': [
    '#1 【試飲級】一箱共7包（平均70元一包｜順豐到付或門市自取）',
    '#2 【2星期療程】兩箱14包裝｜平均63元一包｜已包含1次點對點運費',
    '#3 【1個月療程】四箱共28包裝｜平均約50元一包（包含1次順豐免運）',
    '#4 【2個月療程】八箱共56包裝｜平均約48元一包（包含2次順豐免運',
    '#5 【3個月療程】十二箱共84包裝｜平均約47元一包（包含3次順豐免運）',
    '#6 【限定升級滋潤版本｜加入雪梨及銀耳】無論7包至3個月套餐，只需一次性加80元即可升級！'
  ],
  '黑': [
    '#1 【試飲級】一箱共7包（平均55元一包｜順豐到付或門市自取）',
    '#2 【2星期療程】兩箱14包裝｜平均49元一包｜已包含1次點對點運費',
    '#3 【1個月療程】四箱共28包裝｜平均約42元一包（包含1次順豐免運）',
    '#4 【2個月療程】八箱共56包裝｜平均約40.6元一包（包含2次順豐免運',
    '#5 【3個月療程】十二箱共84包裝｜平均約38元一包（包含3次順豐免運）',
    '#6 【升級25g高蛋白健身版本】無論7包至3個月套餐，只需一次性加80元即可升級！'
  ],
  '健': [
    '#1 【試飲級】一箱共7包｜平均66元一包｜順豐到付或門市自取',
    '#2 【2星期療程】兩箱14包裝｜平均54.8元一包｜包含1次點對點運費',
    '#3 【1個月療程】四箱共28包裝｜平均約45.3元一包｜包含1次順豐免運',
    '#4 【2個月療程】八箱共56包裝｜平均約42元一包｜包含2次順豐免運',
    '#5 【3個月療程】十二箱共84包裝｜平均約38.9元一包｜包含3次順豐免運'
  ],
  '胸': [
    '#1 7包試飲裝（平均72元一包｜到付或門市自取）',
    '#2 14包裝｜平均65元一包｜已包含1次點對點運費',
    '#3 1個月療程28包裝｜平均約60元一包（包含1次順豐免運費）',
    '#4 2個月療程56包裝｜平均約56元一包（包含2次順豐免運費）',
    '#5 3個月療程84包裝｜平均約53元一包（包含3次順豐免運費）'
  ],
  '紫': [
    '#1 【試飲級】一箱共7包（平均70元一包｜順豐到付或門市自取）',
    '#2 【2星期療程】兩箱14包裝｜平均63元一包｜已包含1次點對點運費',
    '#3 【1個月療程】四箱共28包裝｜平均約50元一包（包含1次順豐免運）',
    '#4 【2個月療程】八箱共56包裝｜平均約48元一包（包含2次順豐免運',
    '#5 【3個月療程】十二箱共84包裝｜平均約47元一包（包含3次順豐免運）'
  ],
  '紅': [
    '#1 【試飲級｜姨媽前】一箱共7包（疏肝解鬱｜平均47元一包｜到付或自取）',
    '#2 【試飲級｜姨媽中】一箱共7包（排走殘留｜平均47元一包｜到付或自取）',
    '#3 【試飲級｜日常補】一箱共7包（養宮補血｜平均55元一包｜到付或自取）',
    '#4 【試飲級｜暖宮三步曲】3款一箱共7包（姨媽前2包｜姨媽中2包｜日常補3包｜到付或自取）',
    '#5 【1個月療程】四箱共28包裝｜平均約42元一包｜包含1次順豐免運）',
    '#6 【2個月療程】八箱共56包裝｜平均約40.6元一包｜包含2次順豐免運',
    '#7 【3個月療程】十二箱共84包裝｜平均約38元一包｜包含3次順豐免運）'
  ]
};

const getPackageOptions = (productName: string) => {
  if (!productName) return null;
  if (productName.includes('白') || productName.includes('美白')) return PRODUCT_PACKAGE_OPTIONS['白'];
  if (productName.includes('健')) return PRODUCT_PACKAGE_OPTIONS['健'];
  if (productName.includes('黑') || productName.includes('生髮')) return PRODUCT_PACKAGE_OPTIONS['黑'];
  if (productName.includes('胸') || productName.includes('漲杯')) return PRODUCT_PACKAGE_OPTIONS['胸'];
  if (productName.includes('紫') || productName.includes('逆齡')) return PRODUCT_PACKAGE_OPTIONS['紫'];
  if (productName.includes('紅') || productName.includes('暖宮')) return PRODUCT_PACKAGE_OPTIONS['紅'];
  return null;
};

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

// --- Time Tree Modal ---
const handleFirestoreError = (error: unknown, operationType: OperationType, path: string | null) => {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
};

interface TimeTreeRecord {
  phone: string;
  phoneRaw: string;
  eventName: string;
  description: string;
  startDate: Timestamp;
  createdAt: Timestamp;
  uploadedBy: string;
}

interface MappingRule {
  id?: string;
  name: string;
  fieldMapping: Record<string, string>;
  fixedValues: Record<string, string>;
  ignoredFields: string[];
  createdAt: any;
  updatedAt?: any;
  createdBy: string;
}

interface TimeTreeMappingModalProps {
  isOpen: boolean;
  onClose: () => void;
  templateColumns: string[];
  timeTreeColumns: string[];
  onSave: (rule: MappingRule) => void;
  initialRule?: MappingRule;
  user: User | null;
}

const TimeTreeMappingModal: React.FC<TimeTreeMappingModalProps> = ({ 
  isOpen, 
  onClose, 
  templateColumns, 
  timeTreeColumns, 
  onSave,
  initialRule,
  user
}) => {
  const [ruleName, setRuleName] = useState(initialRule?.name || 'New Mapping Rule');
  const [fieldMapping, setFieldMapping] = useState<Record<string, string>>(initialRule?.fieldMapping || {});
  const [fixedValues, setFixedValues] = useState<Record<string, string>>(initialRule?.fixedValues || {});
  const [ignoredFields, setIgnoredFields] = useState<string[]>(initialRule?.ignoredFields || []);
  const [saving, setSaving] = useState(false);

  const handleAutoMatch = () => {
    const newMapping = { ...fieldMapping };
    let newIgnored = [...ignoredFields];
    const newFixed = { ...fixedValues };

    templateColumns.forEach(tCol => {
      // Look for exact match in timeTreeColumns
      const match = timeTreeColumns.find(sCol => sCol.trim() === tCol.trim());
      if (match) {
        newMapping[tCol] = match;
        // Ensure it's not in ignored or fixed
        delete newFixed[tCol];
        newIgnored = newIgnored.filter(f => f !== tCol);
      }
    });

    setFieldMapping(newMapping);
    setIgnoredFields(newIgnored);
    setFixedValues(newFixed);
  };

  const handleSave = async () => {
    if (!ruleName.trim()) {
      alert('Please enter a rule name');
      return;
    }
    setSaving(true);
    try {
      const rule: MappingRule = {
        name: ruleName,
        fieldMapping,
        fixedValues,
        ignoredFields,
        createdAt: initialRule?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: user?.uid || 'anonymous'
      };
      
      let ruleId = initialRule?.id;
      if (ruleId) {
        await setDoc(doc(db, 'timetree_mapping_rules', ruleId), rule);
      } else {
        const docRef = await addDoc(collection(db, 'timetree_mapping_rules'), rule);
        ruleId = docRef.id;
      }
      
      onSave({ ...rule, id: ruleId });
      onClose();
    } catch (error) {
      console.error('Error saving mapping rule:', error);
      alert('Failed to save mapping rule');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-white rounded-[32px] w-full max-w-4xl shadow-2xl flex flex-col max-h-[90vh]"
      >
        <div className="px-8 py-6 border-b border-gray-100 flex items-center justify-between bg-[#5A5A40] text-white shrink-0">
          <div className="flex items-center gap-3">
            <Settings2 className="w-6 h-6" />
            <h2 className="text-xl font-serif font-bold">Field Mapping Configuration</h2>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-full transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-8 space-y-6 overflow-y-auto">
          <div className="flex items-end gap-4">
            <div className="flex-1 space-y-2">
              <label className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-60">
                Rule Name
              </label>
              <input 
                type="text"
                value={ruleName}
                onChange={(e) => setRuleName(e.target.value)}
                className="w-full p-4 rounded-2xl bg-[#F5F5F0] border-none focus:ring-2 focus:ring-[#5A5A40] font-bold text-sm"
                placeholder="e.g., Default TimeTree Mapping"
              />
            </div>
            <button
              onClick={handleAutoMatch}
              className="px-6 py-4 bg-emerald-50 text-emerald-600 rounded-2xl font-bold text-sm hover:bg-emerald-100 transition-all flex items-center gap-2"
              title="Automatically match fields with identical names"
            >
              <Zap className="w-4 h-4" /> Auto Match
            </button>
          </div>

          <div className="overflow-hidden rounded-2xl border border-gray-100">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#F5F5F0]">
                <tr>
                  <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-60">Template Field (Target)</th>
                  <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-60">Mapping Type</th>
                  <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-60">Source / Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {templateColumns.map((col, idx) => {
                  const isIgnored = ignoredFields.includes(col);
                  const hasFixedValue = fixedValues[col] !== undefined;
                  const type = isIgnored ? 'ignore' : (hasFixedValue ? 'fixed' : 'map');

                  return (
                    <tr key={`${col}-${idx}`} className="hover:bg-gray-50/50 transition-colors">
                      <td className="p-4">
                        <span className="text-sm font-bold text-[#5A5A40]">{col}</span>
                      </td>
                      <td className="p-4">
                        <select 
                          value={type}
                          onChange={(e) => {
                            const newType = e.target.value;
                            if (newType === 'ignore') {
                              setIgnoredFields(prev => [...prev, col]);
                              setFixedValues(prev => { const n = {...prev}; delete n[col]; return n; });
                              setFieldMapping(prev => { const n = {...prev}; delete n[col]; return n; });
                            } else if (newType === 'fixed') {
                              setIgnoredFields(prev => prev.filter(f => f !== col));
                              setFixedValues(prev => ({ ...prev, [col]: '' }));
                              setFieldMapping(prev => { const n = {...prev}; delete n[col]; return n; });
                            } else {
                              setIgnoredFields(prev => prev.filter(f => f !== col));
                              setFixedValues(prev => { const n = {...prev}; delete n[col]; return n; });
                              setFieldMapping(prev => ({ ...prev, [col]: timeTreeColumns[0] || '' }));
                            }
                          }}
                          className="text-xs p-2 rounded-lg bg-white border border-gray-200 focus:ring-1 focus:ring-[#5A5A40]"
                        >
                          <option value="map">Map from Excel</option>
                          <option value="fixed">Fixed Value</option>
                          <option value="ignore">Ignore</option>
                        </select>
                      </td>
                      <td className="p-4">
                        {type === 'map' && (
                          <select 
                            value={fieldMapping[col] || ''}
                            onChange={(e) => setFieldMapping(prev => ({ ...prev, [col]: e.target.value }))}
                            className="w-full text-xs p-2 rounded-lg bg-white border border-gray-200 focus:ring-1 focus:ring-[#5A5A40]"
                          >
                            <option value="">-- Select Column --</option>
                            {timeTreeColumns.map((tc, tcIdx) => (
                              <option key={`${tc}-${tcIdx}`} value={tc}>{tc}</option>
                            ))}
                          </select>
                        )}
                        {type === 'fixed' && (
                          <input 
                            type="text"
                            value={fixedValues[col] || ''}
                            onChange={(e) => setFixedValues(prev => ({ ...prev, [col]: e.target.value }))}
                            className="w-full text-xs p-2 rounded-lg bg-white border border-gray-200 focus:ring-1 focus:ring-[#5A5A40]"
                            placeholder="Enter fixed value"
                          />
                        )}
                        {type === 'ignore' && (
                          <span className="text-[10px] italic text-gray-400">Field will be empty</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="p-8 border-t border-gray-100 flex gap-3 shrink-0">
          <button 
            onClick={onClose}
            className="flex-1 py-4 bg-[#F5F5F0] text-[#5A5A40] rounded-2xl font-bold uppercase tracking-widest hover:bg-[#E5E5E0] transition-all"
          >
            Cancel
          </button>
          <button 
            onClick={handleSave}
            disabled={saving}
            className="flex-[2] py-4 bg-[#5A5A40] text-white rounded-2xl font-bold uppercase tracking-widest hover:bg-[#4A4A30] transition-all shadow-lg shadow-[#5A5A40]/20 flex items-center justify-center gap-2"
          >
            {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
            {saving ? 'Saving...' : 'Save Mapping Rule'}
          </button>
        </div>
      </motion.div>
    </div>
  );
};

const TimeTreeModal = ({ isOpen, onClose, user, records, profileMapping, onSuccess, onDataChange }: { 
  isOpen: boolean; 
  onClose: () => void; 
  user: User | null;
  records: InvoiceData[];
  profileMapping: ProfileMapping | null;
  onSuccess?: () => void;
  onDataChange?: (importData: any[], exportData: any[]) => void;
}) => {
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<{ type: 'success' | 'error' | 'info' | 'warning', message: string } | null>(null);

  // New states for TimeTree Merger
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importData, setImportData] = useState<any[]>([]);
  const [importColumns, setImportColumns] = useState<string[]>([]);
  
  const [exportFile, setExportFile] = useState<File | null>(null);
  const [exportData, setExportData] = useState<any[]>([]);
  const [exportColumns, setExportColumns] = useState<string[]>([]);
  const [mergedData, setMergedData] = useState<any[]>([]);
  const [timetreeUploadInfo, setTimetreeUploadInfo] = useState<{ downloadUrl: string, fileName: string } | null>(null);

  // Notify parent of data changes
  useEffect(() => {
    if (onDataChange) {
      onDataChange(importData, exportData);
    }
  }, [importData, exportData, onDataChange]);

  // Mapping Rule States
  const [mappingRules, setMappingRules] = useState<MappingRule[]>([]);
  const [selectedRule, setSelectedRule] = useState<MappingRule | null>(null);
  const [showMappingModal, setShowMappingModal] = useState(false);

  // Fetch mapping rules on mount
  useEffect(() => {
    const fetchRules = async () => {
      try {
        const q = query(collection(db, 'timetree_mapping_rules'), orderBy('createdAt', 'desc'));
        const snapshot = await getDocs(q);
        const rules = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as MappingRule));
        setMappingRules(rules);
        if (rules.length > 0) {
          setSelectedRule(rules[0]);
        }
      } catch (error) {
        console.error('Error fetching mapping rules:', error);
      }
    };
    if (isOpen) fetchRules();
  }, [isOpen]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>, type: 'import' | 'export') => {
    const file = e.target.files?.[0];
    if (!file) return;

    // 自動備份到 Storage
    const uploadId = `timetree_${type}_${Date.now()}`;
    const uploadResult = await uploadExcelToStorage(file, uploadId);
    if (type === 'import' && uploadResult) {
      setTimetreeUploadInfo(uploadResult);
    }

    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      
      // Robust header extraction: Read the first row explicitly
      const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[][];
      const columns = rows.length > 0 
        ? Array.from(new Set(rows[0].map(cell => String(cell || '').trim()).filter(cell => cell !== '')))
        : [];
      
      // Get data using the headers found in the first row, ensuring all keys are present
      const rawJsonData = XLSX.utils.sheet_to_json(worksheet, { defval: '' }) as any[];

      // Method C: Trim all keys in the data to prevent mismatch due to hidden spaces
      const jsonData = rawJsonData.map(row => {
        const newRow: any = {};
        Object.keys(row).forEach(key => {
          const trimmedKey = String(key).trim();
          newRow[trimmedKey] = row[key];
        });
        return newRow;
      });

      console.log(`[TimeTree] Extracted ${type} columns:`, columns);

      if (type === 'import') {
        setImportFile(file);
        setImportData(jsonData);
        setImportColumns(columns);
      } else {
        setExportFile(file);
        // PURE TEMPLATE: Ignore all data rows, only keep columns/attributes
        setExportData([]); 
        setExportColumns(columns);
      }
      const recordCount = type === 'import' ? jsonData.length : 0;
      setStatus({ type: 'warning', message: `${type === 'import' ? 'Import' : 'Export'} file loaded: ${file.name} ${type === 'import' ? `(${recordCount} records)` : '(headers only)'}` });
    } catch (error: any) {
      console.error(`[TimeTree] Failed to load ${type} file:`, error);
      setStatus({ type: 'error', message: `Failed to load ${type} file: ${error.message}` });
    } finally {
      // Clear the input value so the same file can be re-uploaded if edited
      e.target.value = '';
    }
  };

  const handleConfirm = async () => {
    console.log('[TimeTree] Confirm clicked. Import data length:', importData.length, 'Export columns count:', exportColumns.length);
    
    if (!importData.length || !exportColumns.length) {
      const missing = !importData.length && !exportColumns.length ? 'Both Import and Export' : (!importData.length ? 'Import (TimeTree)' : 'Export (Template)');
      setStatus({ 
        type: 'error', 
        message: `${missing} file data is empty or columns not recognized. Please ensure files are loaded correctly.` 
      });
      return;
    }

    if (!selectedRule) {
      setStatus({ type: 'error', message: 'Please select or create a mapping rule first.' });
      return;
    }

    setImporting(true);
    setProgress(0);
    setStatus({ type: 'warning', message: 'Starting TimeTree Records Upload...' });

    // Method 5: Debug Logs
    console.log('=== TIMETREE DEBUG START ===');
    console.log('Import (TimeTree) Columns:', importColumns);
    console.log('Export (Template) Columns:', exportColumns);
    console.log('Selected Rule Mapping:', selectedRule.fieldMapping);
    console.log('Sample TimeTree Row:', importData[0]);

    try {
      // 1. Perform mapping and conversion based on TimeTree data (Source of Truth)
      setStatus({ type: 'warning', message: 'Converting TimeTree data based on mapping rules...' });
      
      const results: any[] = [];
      
      // Shipping product key pattern (e.g., 1shipproducts1, 1shipproductsqty1, etc.)
      const shipProductPattern = /^(\d+)shipproducts(qty|special|unit)?(\d+)$/i;

      // Iterate over TimeTree data (Import) to transform each record
      importData.forEach((sourceRow, iIdx) => {
        const convertedRow: any = {};
        
        // Special logic: Extract 8-digit HK phone number from Description for record matching
        const description = String(sourceRow['Description'] || sourceRow['描述'] || sourceRow['description'] || '');
        const phoneMatch = description.match(/\d{8}/);
        const extractedPhone = phoneMatch ? phoneMatch[0] : '';

        if (iIdx === 0) {
          console.log('[TimeTree] Processing first row. Extracted phone:', extractedPhone);
        }

        // Build row strictly based on Export Template columns and order
        exportColumns.forEach(col => {
          const isPhoneCol = col.toLowerCase().includes('phone') || col.includes('電話');
          
          if (selectedRule.ignoredFields.includes(col)) {
            convertedRow[col] = '';
          } else if (selectedRule.fixedValues[col] !== undefined) {
            convertedRow[col] = selectedRule.fixedValues[col];
          } else if (selectedRule.fieldMapping[col]) {
            const sourceCol = selectedRule.fieldMapping[col];
            let val = sourceRow[sourceCol] || '';
            // If mapped value is empty but it's a phone column, try the extracted phone
            if (!val && isPhoneCol && extractedPhone) val = extractedPhone;
            convertedRow[col] = val;
          } else {
            // Fallback: try same name in sourceRow or extracted phone
            let val = sourceRow[col] || '';
            if (!val && isPhoneCol && extractedPhone) val = extractedPhone;
            
            // NEW: Also try one-'p' version fallback for shipment products
            if (!val && col.includes('shipproducts')) {
              const onePKey = col.replace('shipproducts', 'shiproducts');
              val = sourceRow[onePKey] || '';
            }
            convertedRow[col] = val;
          }
        });

        // NEW: Also include any shipping product fields from sourceRow that might not be in exportColumns
        Object.keys(sourceRow).forEach(key => {
          if (shipProductPattern.test(key)) {
            const normalizedKey = key.replace(/shipproducts/i, 'shipproducts');
            convertedRow[normalizedKey] = sourceRow[key];
          }
        });
        
        results.push(convertedRow);
      });

      setMergedData(results);

      // 2. Write to invoices (Sync to All Records)
      setStatus({ type: 'warning', message: `Writing ${results.length} records to Firestore...` });
      
      const uploadId = `timetree-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      const batchSize = 500;
      for (let i = 0; i < results.length; i += batchSize) {
        const batch = writeBatch(db);
        const chunk = results.slice(i, i + batchSize);
        chunk.forEach((row) => {
          const normalized = normalizeToInvoiceData({ ...row, uploadId }, user?.uid || 'anonymous', profileMapping);
          
          // Try to find an existing record to update
          // Match by Order ID first, then by Phone + Name
          const existingRecord = records.find(r => 
            (normalized.orderId && r.orderId === normalized.orderId) ||
            (normalized.phone && normalized.name && r.phone === normalized.phone && r.name === normalized.name)
          );

          if (existingRecord && existingRecord.id) {
            const recordRef = doc(db, 'invoices', existingRecord.id);
            // Merge existing data with new data
            batch.update(recordRef, {
              ...normalized,
              updatedAt: serverTimestamp(),
              syncType: 'timetree_update'
            });
          } else {
            const recordRef = doc(collection(db, 'invoices'));
            batch.set(recordRef, {
              ...normalized,
              syncType: 'timetree_import',
              mappingRuleId: selectedRule.id,
              mappingRuleName: selectedRule.name
            });
          }
        });
        try {
          await batch.commit();
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, 'invoices');
        }
        setProgress(Math.round(((i + chunk.length) / results.length) * 100));
      }

      setStatus({ 
        type: 'success', 
        message: `已成功同步 ${results.length} 筆資料到 Firestore` 
      });
      
      if (onSuccess) onSuccess();
      
      // Save upload history for TimeTree import
      try {
        await addDoc(collection(db, 'uploadHistory'), {
          uid: user!.uid,
          timestamp: serverTimestamp(),
          channel: 'website', // TimeTree is usually website channel
          fileCount: 1,
          successCount: results.length,
          duplicateCount: 0,
          errorCount: 0,
          uploadId: uploadId,
          type: 'timetree',
          fileName: importFile?.name || 'timetree_import.xlsx',
          fileUrl: timetreeUploadInfo?.downloadUrl || '',
          batchName: `TimeTree 同步 - ${new Date().toLocaleDateString()}`
        });
      } catch (err) {
        console.error("Failed to save upload history for TimeTree:", err);
      }

      // Log the action
      try {
        await addDoc(collection(db, 'problemLogs'), {
          number: Date.now(),
          description: `[TIMETREE IMPORT] Synced ${results.length} records using rule: ${selectedRule.name}.`,
          status: 'solved',
          createdAt: serverTimestamp()
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'problemLogs');
      }

    } catch (error: any) {
      console.error('Time Tree Upload Error:', error);
      setStatus({ type: 'error', message: error.message || 'Failed to upload Time Tree records.' });
    } finally {
      setImporting(false);
    }
  };

  const handleDownloadMerged = () => {
    if (!mergedData.length) return;
    const ws = XLSX.utils.json_to_sheet(mergedData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "TimeTree Records");
    XLSX.writeFile(wb, `TimeTree_Records_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const handleExport = async () => {
    try {
      setStatus({ type: 'warning', message: 'Fetching records from Firestore...' });
      const q = query(collection(db, 'timetree_records'), orderBy('createdAt', 'desc'), limit(5000));
      const snapshot = await getDocs(q);
      const data = snapshot.docs.map(doc => {
        const d = doc.data();
        const { createdAt, ...rest } = d;
        return {
          ...rest,
          'Created At': createdAt?.toDate()?.toLocaleString() || '',
        };
      });

      if (data.length === 0) {
        throw new Error('No records found to export');
      }

      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "TimeTreeRecords");
      XLSX.writeFile(wb, `TimeTree_Export_${new Date().toISOString().split('T')[0]}.xlsx`);
      setStatus({ type: 'success', message: 'Export successful!' });
    } catch (error: any) {
      console.error('Time Tree Export Error:', error);
      setStatus({ type: 'error', message: error.message || 'Failed to export records.' });
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="bg-white rounded-[32px] w-full max-w-lg shadow-2xl flex flex-col max-h-[90vh]"
          >
        <div className="px-8 py-6 border-b border-gray-100 flex items-center justify-between bg-[#5A5A40] text-white shrink-0">
          <div className="flex items-center gap-3">
            <Calendar className="w-6 h-6" />
            <h2 className="text-xl font-serif font-bold">Time Tree Data Processor</h2>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-full transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-8 space-y-6 overflow-y-auto">
          {status && (
            <div className={cn(
              "p-4 rounded-2xl flex items-start gap-3 text-sm",
              status.type === 'success' ? "bg-emerald-50 text-emerald-700 border border-emerald-100" :
              status.type === 'error' ? "bg-red-50 text-red-700 border border-red-100" :
              "bg-blue-50 text-blue-700 border border-blue-100"
            )}>
              {status.type === 'success' ? <CheckCircle2 className="w-5 h-5 shrink-0" /> :
               status.type === 'error' ? <AlertCircle className="w-5 h-5 shrink-0" /> :
               <Loader2 className="w-5 h-5 shrink-0 animate-spin" />}
              <p>{status.message}</p>
            </div>
          )}

          {importing && (
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-bold text-gray-400 uppercase">
                <span>Processing...</span>
                <span>{progress}%</span>
              </div>
              <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                <motion.div 
                  className="h-full bg-[#5A5A40]"
                  initial={{ width: 0 }}
                  animate={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4">
            {/* Import File Section */}
            <div className="space-y-2">
              <label className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-60">
                1. Upload Import Excel (TimeTree Data)
              </label>
              <div className="relative group">
                <input 
                  type="file" 
                  accept=".xlsx,.xls"
                  onChange={(e) => handleFileChange(e, 'import')}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                />
                <div className={cn(
                  "p-4 rounded-2xl border-2 border-dashed transition-all flex items-center gap-3",
                  importFile ? "border-emerald-200 bg-emerald-50" : "border-[#E5E5E0] hover:border-[#5A5A40]/30"
                )}>
                  <div className={cn(
                    "w-10 h-10 rounded-xl flex items-center justify-center",
                    importFile ? "bg-emerald-100 text-emerald-600" : "bg-[#F5F5F0] text-[#5A5A40]"
                  )}>
                    <Upload className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold truncate">
                      {importFile ? importFile.name : 'Select Import File'}
                    </p>
                    <p className="text-[10px] text-[#5A5A40] opacity-50">
                      {importFile ? `${importData.length} records found` : 'Excel format required'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Export Template Section */}
            <div className="space-y-2">
              <label className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-60">
                2. Upload Export Excel (Template)
              </label>
              <div className="relative group">
                <input 
                  type="file" 
                  accept=".xlsx,.xls"
                  onChange={(e) => handleFileChange(e, 'export')}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                />
                <div className={cn(
                  "p-4 rounded-2xl border-2 border-dashed transition-all flex items-center gap-3",
                  exportFile ? "border-emerald-200 bg-emerald-50" : "border-[#E5E5E0] hover:border-[#5A5A40]/30"
                )}>
                  <div className={cn(
                    "w-10 h-10 rounded-xl flex items-center justify-center",
                    exportFile ? "bg-emerald-100 text-emerald-600" : "bg-[#F5F5F0] text-[#5A5A40]"
                  )}>
                    <FileSpreadsheet className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold truncate">
                      {exportFile ? exportFile.name : 'Select Template File'}
                    </p>
                    <p className="text-[10px] text-[#5A5A40] opacity-50">
                      {exportFile ? `${exportData.length} rows found` : 'Excel format required'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Mapping Rule Selection */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-60">
                  3. Field Mapping Rule
                </label>
                <button 
                  onClick={() => setShowMappingModal(true)}
                  disabled={!importFile || !exportFile}
                  className="text-[10px] font-bold uppercase text-blue-600 hover:underline disabled:opacity-50"
                >
                  {selectedRule ? 'Edit Rule' : 'Create New Rule'}
                </button>
              </div>
              <select 
                value={selectedRule?.id || ''}
                onChange={(e) => {
                  const rule = mappingRules.find(r => r.id === e.target.value);
                  setSelectedRule(rule || null);
                }}
                className="w-full p-4 rounded-2xl bg-[#F5F5F0] border-none focus:ring-2 focus:ring-[#5A5A40] font-bold text-sm"
              >
                <option value="">-- Select a Mapping Rule --</option>
                {mappingRules.map(rule => (
                  <option key={rule.id} value={rule.id}>{rule.name}</option>
                ))}
              </select>
            </div>

            <div className="pt-4 flex flex-col gap-3">
              {!status || status.type !== 'success' ? (
                <button 
                  onClick={handleConfirm}
                  disabled={importing || !importFile || !exportFile}
                  className="w-full py-4 bg-[#5A5A40] text-white rounded-2xl font-bold uppercase tracking-widest hover:bg-[#4A4A30] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-[#5A5A40]/20 flex items-center justify-center gap-2"
                >
                  {importing ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
                  {importing ? 'Processing...' : 'Confirm & Sync to Firestore'}
                </button>
              ) : (
                <div className="flex flex-col gap-3">
                  <button 
                    onClick={handleDownloadMerged}
                    className="w-full py-4 bg-emerald-600 text-white rounded-2xl font-bold uppercase tracking-widest hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2"
                  >
                    <Download className="w-5 h-5" /> 下載 Excel 記錄
                  </button>
                  <button 
                    onClick={onClose}
                    className="w-full py-4 bg-[#F5F5F0] text-[#5A5A40] rounded-2xl font-bold uppercase tracking-widest hover:bg-[#E5E5E0] transition-all flex items-center justify-center gap-2"
                  >
                    <X className="w-5 h-5" /> Close
                  </button>
                </div>
              )}
              
              {!importing && (!status || status.type !== 'success') && (
                <div className="flex items-center gap-3">
                  <button 
                    onClick={handleExport}
                    className="flex-1 py-3 bg-[#F5F5F0] text-[#5A5A40] rounded-xl font-bold text-[10px] uppercase tracking-widest hover:bg-[#E5E5E0] transition-all flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4" /> Export History
                  </button>
                  <button 
                    onClick={() => {
                      setImportFile(null);
                      setImportData([]);
                      setExportFile(null);
                      setExportData([]);
                      setStatus(null);
                      setProgress(0);
                    }}
                    className="flex-1 py-3 bg-[#F5F5F0] text-[#5A5A40] rounded-xl font-bold text-[10px] uppercase tracking-widest hover:bg-[#E5E5E0] transition-all flex items-center justify-center gap-2"
                  >
                    <RefreshCw className="w-4 h-4" /> Reset
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
        
        {showMappingModal && (
          <TimeTreeMappingModal 
            key={`mapping-${exportColumns.join(',')}-${importColumns.join(',')}-${selectedRule?.id || 'new'}`}
            isOpen={showMappingModal}
            onClose={() => setShowMappingModal(false)}
            templateColumns={exportColumns}
            timeTreeColumns={importColumns}
            user={user}
            initialRule={selectedRule || undefined}
            onSave={(newRule) => {
              setMappingRules(prev => {
                const exists = prev.find(r => r.id === newRule.id);
                if (exists) return prev.map(r => r.id === newRule.id ? newRule : r);
                return [newRule, ...prev];
              });
              setSelectedRule(newRule);
            }}
          />
        )}
      </motion.div>
    </div>
  )}
</AnimatePresence>
  );
};

// --- Global Normalization Utility ---
const convertExcelDate = (value: any): string => {
  if (typeof value === 'number' && value > 40000 && value < 60000) {
    // Excel's epoch starts at Dec 30, 1899. 25569 is the offset to Unix epoch.
    const date = new Date((value - 25569) * 86400000);
    return date.toISOString().split('T')[0];
  }
  return value;
};

const normalizeToInvoiceData = (row: any, userId: string, mapping: ProfileMapping | null = null, sourceType: string = 'manual'): InvoiceData => {
  const normalized: any = {};
  
  // 1. Initial Mappings (Legacy support for common variations)
  const mappings: {[key: string]: string} = {
    'Name': 'name',
    '姓名': 'name',
    'Phone': 'phone',
    '電話': 'phone',
    'Mobile': 'phone',
    'Tel': 'phone',
    'Contact': 'phone',
    'Address': 'address',
    '地址': 'address',
    'OrderID': 'orderid',
    'Order ID': 'orderid',
    'orderId': 'orderid',
    'OrderDate': 'orderdate',
    'Order Date': 'orderdate',
    'orderDate': 'orderdate',
    'Channel': 'channel',
    'CountryCode': 'countrycode',
    'Country Code': 'countrycode',
    'AllowCampaign': 'allowcampaign',
    'AllowSMS': 'allowsms',
    'Attribute1': 'attribute1',
    'Attribute2': 'attribute2',
    'Attribute3': 'attribute3',
    'GiftList': 'giftlist',
    'Remarks': 'remarks',
    'Remark': 'remarks',
    'deliveryDate': 'deliverydate',
    'DeliveryDate': 'deliverydate',
    'ShipTotal': 'shiptotal',
    'shipTotal': 'shiptotal',
    'Description': 'description',
    '描述': 'description'
  };
  
  for (let i = 1; i <= 20; i++) {
    mappings[`OrderProductName${i}`] = `orderproductname${i}`;
    mappings[`OrderProductQTY${i}`] = `orderproductqty${i}`;
    mappings[`OrderProductQty${i}`] = `orderproductqty${i}`;
    mappings[`orderProductQty${i}`] = `orderproductqty${i}`;
    mappings[`OrderProductUnit${i}`] = `orderproductunit${i}`;
  }
  for (let i = 1; i <= 10; i++) {
    const shipDateVariations = [
      `ShipDate${i}`, `Ship Date ${i}`, `ship date ${i}`, 
      `shipdate${i}`, `Shipdate${i}`,
      `${i}shipDate${i}`, `${i}ShipDate${i}`,
      `第一次發貨日期`, `第二次發貨日期`, `第三次發貨日期`, `第四次發貨日期`, `第五次發貨日期`
    ];
    
    const chineseLabels = ['第一次發貨日期', '第二次發貨日期', '第三次發貨日期', '第四次發貨日期', '第五次發貨日期', '第六次發貨日期', '第七次發貨日期', '第八次發貨日期', '第九次發貨日期', '第十次發貨日期'];
    if (i <= chineseLabels.length) {
      mappings[chineseLabels[i-1]] = `shipdate${i}`;
    }

    shipDateVariations.forEach(v => {
      mappings[v] = `shipdate${i}`;
    });

    mappings[`ShipMethod${i}`] = `shipmethod${i}`;
    mappings[`shipmethod${i}`] = `shipmethod${i}`;
    mappings[`ShipRemaining${i}`] = `shipremaining${i}`;
    mappings[`ProductRemaining${i}`] = `productremaining${i}`;
    mappings[`ShipAddress${i}`] = `shipaddress${i}`;
    mappings[`CS${i}`] = `cs${i}`;
    mappings[`ShipRemarks${i}`] = `shipremarks${i}`;
    mappings[`ShipQtyProducts${i}`] = `shipqtyproducts${i}`;
    mappings[`sfNumber${i}`] = `sfnumber${i}`;
    
    for (let j = 1; j <= 10; j++) {
      const key = `${i}shipproducts${j}`;
      const qtyKey = `${i}shipproductsqty${j}`;
      mappings[key] = key;
      mappings[qtyKey] = qtyKey;
      
      const keyOneP = `${i}shiproducts${j}`;
      const qtyKeyOneP = `${i}shiproductsqty${j}`;
      mappings[keyOneP] = key;
      mappings[qtyKeyOneP] = qtyKey;
    }
  }

  // 2. Apply Custom Profile Mapping
  if (mapping && mapping.enabled) {
    Object.entries(mapping.basicFields).forEach(([systemField, excelField]) => {
      const canonicalField = systemField.toLowerCase();
      if (excelField && row[excelField] !== undefined) {
        normalized[canonicalField] = row[excelField];
      }
    });

    for (let i = 1; i <= (mapping.maxShippingStages || 10); i++) {
      const dateKey = `${mapping.shippingDatePrefix || 'shipDate'}${i}`;
      if (row[dateKey] !== undefined) normalized[`shipdate${i}`] = row[dateKey];
      
      const methodKey = `${mapping.shippingMethodPrefix || 'shipMethod'}${i}`;
      if (row[methodKey] !== undefined) normalized[`shipmethod${i}`] = row[methodKey];

      const locationKey = `${mapping.shippingLocationPrefix || 'shipLocation'}${i}`;
      if (row[locationKey] !== undefined) normalized[`shiplocation${i}`] = row[locationKey];
    }
  }

  // 3. Apply Legacy Mappings & Clean Data
  Object.entries(mappings).forEach(([sourceKey, targetKey]) => {
    let val = row[sourceKey] !== undefined ? row[sourceKey] : row[targetKey];
    if (val !== undefined && val !== null) {
      // Clean phone
      if (targetKey === 'phone') {
        val = String(val || '').replace(/'/g, '').replace(/\s/g, '').replace(/[^\d+]/g, '').trim();
      }
      // Parse dates
      if (targetKey.includes('date')) {
        val = parseDateToYYYYMMDD(val);
      }
      normalized[targetKey] = val;
      
      // Explicitly sync camelCase and PascalCase for shipping dates and methods
      if (targetKey.startsWith('shipdate')) {
        const index = targetKey.replace('shipdate', '');
        normalized[`shipDate${index}`] = val;
        normalized[`ShipDate${index}`] = val;
        if (index === '1') {
          normalized.deliveryDate = val;
          normalized.deliverydate = val;
        }
      }
      if (targetKey.startsWith('shipmethod')) {
        const index = targetKey.replace('shipmethod', '');
        normalized[`shipMethod${index}`] = val;
        normalized[`ShipMethod${index}`] = val;
      }
      if (targetKey === 'deliverydate') {
        normalized.deliveryDate = val;
        // If shipdate1 is not yet set, set it from deliverydate
        if (!normalized.shipdate1) {
          normalized.shipdate1 = val;
          normalized.shipDate1 = val;
          normalized.ShipDate1 = val;
        }
      }
    }
  });

  // 4. Set Technical Fields
  normalized.uid = userId;
  normalized.sourcetype = sourceType;
  normalized.status = row.status || 'pending';
  if (row.uploadId) normalized.uploadid = row.uploadId;
  
  // Set timestamps
  if (row.createdAt) {
    normalized.createdat = row.createdAt;
    normalized.updatedat = Timestamp.now();
  } else {
    normalized.createdat = Timestamp.now();
    normalized.updatedat = Timestamp.now();
  }

  // 5. Whitelist Filter
  const filtered: any = {};
  CANONICAL_INVOICE_FIELDS.forEach(field => {
    if (normalized[field] !== undefined) {
      filtered[field] = normalized[field];
    }
  });

  // 6. Preserve Raw Data
  filtered._raw = { ...row };
  filtered.raw_snapshot = { ...row };
  
  // 7. Add UI Key for React rendering stability
  // Use a combination of stable fields to generate a deterministic key if id is missing
  const orderId = filtered.orderid || filtered.orderId || '';
  const phone = filtered.phone || filtered.Phone || '';
  const date = filtered.orderdate || filtered.orderDate || '';
  const name = filtered.name || filtered.Name || '';
  
  filtered._uiKey = row._uiKey || row.id || (orderId && phone ? `ui-${orderId}-${phone}` : `ui-${name}-${date}-${row.__original_index || Math.random().toString(36).substr(2, 9)}`);
  
  return filtered as InvoiceData;
};



export default function App() {
  const [apiStatus, setApiStatus] = useState<'checking' | 'ready' | 'invalid' | 'missing' | 'quota_exceeded' | 'error'>('checking');
  const [apiErrorMessage, setApiErrorMessage] = useState('');

  const saveApiKey = (key: string) => {
    localStorage.setItem('n1n_api_key', key);
  };

  const loadApiKey = (): string | null => {
    // Migration logic: if old key exists but new one doesn't, migrate it
    const oldKey = localStorage.getItem('manual_n1n_api_key');
    const newKey = localStorage.getItem('n1n_api_key');
    
    if (oldKey && !newKey) {
      console.log('[API_KEY] Migrating manual_n1n_api_key to n1n_api_key');
      localStorage.setItem('n1n_api_key', oldKey);
      return oldKey;
    }
    
    return newKey;
  };

  const checkApiKey = async (manualKey?: string) => {
    setApiStatus('checking');
    setApiErrorMessage('');

    // Read n1n.ai key from manual input, localStorage, or env.
    let key = manualKey || loadApiKey() || (import.meta as any).env?.VITE_N1N_API_KEY || (process.env as any).N1N_API_KEY || '';

    console.log('[API_KEY] Checking key source:', {
      origin: window.location.origin,
      isAIStudio: !!(window as any).aistudio,
      source: manualKey ? 'manual' : (loadApiKey() ? 'localStorage' : 'env'),
      keyExists: !!key,
      keyLength: key.length
    });

    if (!key) {
      setApiStatus('missing');
      setApiErrorMessage('No n1n.ai API key configured');
      return;
    }

    try {
      // Perform REAL validation via backend
      const response = await fetch('/api/check-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key })
      });

      const data = await response.json();
      console.log('[API_KEY] Validation result:', data);

      if (data.status === 'ready') {
        setApiStatus('ready');
        setApiErrorMessage('');
        if (manualKey) saveApiKey(manualKey);
      } else if (data.status === 'invalid') {
        setApiStatus('invalid');
        setApiErrorMessage(data.message || 'Invalid API Key');
      } else if (data.status === 'quota_exceeded') {
        setApiStatus('quota_exceeded');
        setApiErrorMessage(data.message || 'API Quota Exceeded');
      } else {
        setApiStatus('error');
        setApiErrorMessage(data.message || 'Verification failed');
      }
    } catch (err) {
      console.error('[API_KEY] Verification error:', err);
      setApiStatus('error');
      setApiErrorMessage('Failed to connect to verification server');
    }
  };

  useEffect(() => {
    checkApiKey();
  }, []);

  const handleOpenKeySelector = () => {
    if ((window as any).aistudio) {
      (window as any).aistudio.openSelectKey();
    }
  };

  const loadingRecordIdRef = useRef<string | null>(null);
  const isModalOpenRef = useRef<boolean>(false);
  // ========== Group 7: 頁面欄位映射 ==========
  const [enableProfileMapping, setEnableProfileMapping] = useState<boolean>(false);
  const [profileMapping, setProfileMapping] = useState<ProfileMapping | null>(null);
  const [showMappingModal, setShowMappingModal] = useState(false);
  const [isRepairingMapping, setIsRepairingMapping] = useState(false);
  const [showAbbreviationModal, setShowAbbreviationModal] = useState(false);
  const [availableColumns, setAvailableColumns] = useState<string[]>([]);
  // ========== 結束 ==========
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Diagnostic and Repair Utilities
  useEffect(() => {
    (window as any).runDiagnostics = async () => {
      console.log("%c--- 1. 檢查 Order Merge 後的數據結構 ---", "color: blue; font-weight: bold");
      const q = query(collection(db, 'invoices'), orderBy('createdAt', 'desc'), limit(1));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const docData = snap.docs[0].data();
        console.log("最近一筆訂單:", docData);
        const essentialFields = ['name', 'phone', 'orderId', 'orderDate', 'channel', 'address'];
        essentialFields.forEach(f => {
          const val = docData[f];
          const status = val !== undefined && val !== '' ? '✅ ' + val : '❌ 缺失';
          console.log(`${f}: ${status}`);
        });
      }

      console.log("\n%c--- 2. 檢查 Profile Mapping 配置 ---", "color: blue; font-weight: bold");
      const mappingSnap = await getDoc(doc(db, 'settings', 'profileMapping'));
      if (mappingSnap.exists()) {
        console.log("Profile Mapping:", mappingSnap.data());
      } else {
        console.log("Profile Mapping 不存在");
      }

      console.log("\n%c--- 3. 檢查 Order Merge 的欄位映射配置 ---", "color: blue; font-weight: bold");
      const mergerRules = localStorage.getItem('merger_default_rules');
      if (mergerRules) {
        console.log("Merger Rules:", JSON.parse(mergerRules));
      } else {
        console.log("Merger Rules (localStorage) 不存在");
      }

      console.log("\n%c--- 4. 檢查 Firestore 中訂單的原始數據 ---", "color: blue; font-weight: bold");
      const q3 = query(collection(db, 'invoices'), orderBy('createdAt', 'desc'), limit(3));
      const snap3 = await getDocs(q3);
      let idx = 1;
      snap3.forEach((d) => {
        console.log(`訂單 ${idx++}:`, d.data());
      });
    };

    (window as any).batchFixOrders = async () => {
      if (!user) return console.error("Please login first");
      console.log("Starting batch fix for orders...");
      const q = query(collection(db, 'invoices'), limit(100));
      const snap = await getDocs(q);
      const batch = writeBatch(db);
      let count = 0;

      snap.forEach(docSnap => {
        const data = docSnap.data();
        // If essential fields are missing but _raw exists, try to recover
        if ((!data.name || !data.phone) && (data._raw || Object.keys(data).length > 5)) {
          const normalized = normalizeToInvoiceData(data._raw || data, user.uid, profileMapping);
          const { id: _, ...updates } = normalized;
          batch.update(docSnap.ref, updates);
          count++;
        }
      });

      if (count > 0) {
        await batch.commit();
        console.log(`Successfully fixed ${count} orders!`);
      } else {
        console.log("No orders needed fixing.");
      }
    };

    (window as any).fixProfileMapping = async () => {
      console.log("Auto-fixing Profile Mapping based on common fields...");
      const q = query(collection(db, 'invoices'), limit(5));
      const snap = await getDocs(q);
      if (snap.empty) return console.log("No data to analyze.");
      
      const allKeys = new Set<string>();
      snap.forEach(d => Object.keys(d.data()).forEach(k => allKeys.add(k)));
      
      const newMapping: any = { enabled: true, basicFields: { ...profileMapping?.basicFields } };
      const keys = Array.from(allKeys);
      
      if (keys.includes('姓名') && !newMapping.basicFields.name) newMapping.basicFields.name = '姓名';
      if (keys.includes('Name') && !newMapping.basicFields.name) newMapping.basicFields.name = 'Name';
      if (keys.includes('電話') && !newMapping.basicFields.phone) newMapping.basicFields.phone = '電話';
      if (keys.includes('Phone') && !newMapping.basicFields.phone) newMapping.basicFields.phone = 'Phone';
      if (keys.includes('訂單編號') && !newMapping.basicFields.orderId) newMapping.basicFields.orderId = '訂單編號';
      if (keys.includes('OrderID') && !newMapping.basicFields.orderId) newMapping.basicFields.orderId = 'OrderID';
      
      await setDoc(doc(db, 'settings', 'profileMapping'), newMapping, { merge: true });
      console.log("Profile Mapping updated:", newMapping);
    };
  }, [user, db, profileMapping]);
  const [processing, setProcessing] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number, total: number, startTime: number, totalEstimatedSeconds?: number } | null>(null);
  const [batchFileStatuses, setBatchFileStatuses] = useState<{[key: string]: string}>({});
  const [currentBatchSubStatus, setCurrentBatchSubStatus] = useState<string>('');
  const [elapsedTime, setElapsedTime] = useState(0);

  useEffect(() => {
    const testConnection = async () => {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if (error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration. The client is offline.");
        }
      }
    };
    testConnection();
  }, []);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (processing && batchProgress) {
      interval = setInterval(() => {
        setElapsedTime(Math.floor((Date.now() - batchProgress.startTime) / 1000));
      }, 1000);
    } else {
      setElapsedTime(0);
    }
    return () => clearInterval(interval);
  }, [processing, batchProgress?.startTime]);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isDailyReportHistoryOpen, setIsDailyReportHistoryOpen] = useState(false);
  const [showWaybillEditor, setShowWaybillEditor] = useState(false);
  const [autoArchiveEnabled, setAutoArchiveEnabled] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'settings', 'dailyReport'), (doc) => {
      if (doc.exists()) {
        setAutoArchiveEnabled(doc.data().autoArchiveEnabled || false);
      }
    });
    return () => unsub();
  }, []);
  const [showBulkStatusModal, setShowBulkStatusModal] = useState(false);
  const [bulkStatus, setBulkStatus] = useState<'pending' | 'done' | 'checked'>('pending');
  const [isUpdatingBulk, setIsUpdatingBulk] = useState(false);

  const handleBulkStatusUpdate = async () => {
    if (selectedOrderIds.size === 0) return;
    
    setIsUpdatingBulk(true);
    try {
      const batch = writeBatch(db);
      const selectedIds = Array.from(selectedOrderIds);
      
      // Update each selected record
      selectedIds.forEach(id => {
        const docRef = doc(db, 'invoices', id as string);
        batch.set(docRef, { 
          status: bulkStatus,
          updatedAt: serverTimestamp()
        }, { merge: true });
      });
      
      await batch.commit();
      
      // Clear selection and close modal
      setSelectedOrderIds(new Set());
      setShowBulkStatusModal(false);
      
      // Optional: show success message
      alert(`Successfully updated ${selectedIds.length} records to ${bulkStatus}`);
    } catch (error) {
      console.error('Error updating bulk status:', error);
      alert('Failed to update status. Please try again.');
    } finally {
      setIsUpdatingBulk(false);
    }
  };
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [records, setRecords] = useState<InvoiceData[]>([]);
  const [memos, setMemos] = useState<Memo[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [appliedSearchQuery, setAppliedSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [specialFilter, setSpecialFilter] = useState(false);
  const [view, setView] = useState<'list' | 'today' | 'followup' | 'uploadHistory' | 'knownIssues' | 'calendar' | 'waybillTemplate' | 'monitor' | 'admin' | 'audit'>('list');
  const [filters, setFilters] = useState({
    name: '',
    phone: '',
    deliveryDate: '',
    orderId: '',
    status: '',
    productName: '',
    channel: ''
  });
  const [showFilters, setShowFilters] = useState(false);
  const [problemLogs, setProblemLogs] = useState<ProblemLog[]>([]);
  const [newProblemDesc, setNewProblemDesc] = useState('');
  const [isAddingProblem, setIsAddingProblem] = useState(false);
  const [subFilter, setSubFilter] = useState<'all' | 'first' | 'second' | 'third' | 'completed'>('all');
  const [status, setStatus] = useState<{ type: 'success' | 'error' | 'warning' | 'info', message: string } | null>(null);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(new Set());
  const [selectedRecord, setSelectedRecord] = useState<InvoiceData | null>(null);
  const [showCustomerProfile, setShowCustomerProfile] = useState(false);
  const [editableRecord, setEditableRecord] = useState<InvoiceData | null>(null);
  const [hasChanges, setHasChanges] = useState(false);

  // Sync editableRecord with records from Firestore
  useEffect(() => {
    if (editableRecord && records.length > 0) {
      const updated = records.find(r => r.id === editableRecord.id);
      if (updated) {
        // We only update if the Firestore version is newer or has different shipDates
        // To avoid overwriting local edits, we could be more selective, 
        // but the requirement is "立即更新"
        setEditableRecord(prev => {
          if (!prev) return null;
          // Check if there's an actual change to avoid infinite loops
          const hasDateChange = JSON.stringify(prev) !== JSON.stringify({ ...prev, ...updated });
          if (hasDateChange) {
            return { ...prev, ...updated };
          }
          return prev;
        });
      }
    }
  }, [records]);
  const [isSaving, setIsSaving] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [totalRecordsCount, setTotalRecordsCount] = useState<number>(0);
  const [todayRecordsCount, setTodayRecordsCount] = useState<number>(0);

  // Flow State Management
  const [currentStep, setCurrentStep] = useState(1);
  const [hasSavedState, setHasSavedState] = useState(false);
  const flowSuccessRef = useRef<(show: boolean) => void>(null);

  const saveFlowState = async (overrides?: any) => {
    if (!user) return;
    try {
      // Use overrides if provided, otherwise use current state
      const currentMergedData = overrides?.mergedData !== undefined ? overrides.mergedData : mergedData;
      const currentEditedMergedData = overrides?.editedMergedData !== undefined ? overrides.editedMergedData : editedMergedData;
      const stepToSave = overrides?.currentStep !== undefined ? overrides.currentStep : currentStep;

      // To prevent exceeding Firestore's 1MB limit, we only save essential metadata
      // and a subset of data if it's not too large.
      const stateToSave: any = {
        currentStep: stepToSave,
        updatedAt: serverTimestamp(),
        hasData: (currentMergedData.length > 0 || currentEditedMergedData.length > 0),
        mergedCount: currentMergedData.length,
        editedCount: currentEditedMergedData.length
      };

      // Only save data if it's reasonably small (rough estimate)
      const dataString = JSON.stringify({ mergedData: currentMergedData, editedMergedData: currentEditedMergedData });
      if (dataString.length < 800000) { // Keep it under 800KB to be safe
        stateToSave.mergedData = currentMergedData;
        stateToSave.editedMergedData = currentEditedMergedData;
      } else {
        console.warn('Flow state data too large to save to Firestore (>800KB). Saving metadata only.');
        stateToSave.dataTooLarge = true;
      }

      await setDoc(doc(db, 'flowStates', user.uid), stateToSave);
      setStatus({ type: 'success', message: '流程進度已保存' });
    } catch (error) {
      console.error('Error saving flow state:', error);
      setStatus({ type: 'error', message: '保存進度失敗' });
    }
  };

  const restoreFlowState = async () => {
    if (!user) return;
    try {
      const snap = await getDoc(doc(db, 'flowStates', user.uid));
      if (snap.exists()) {
        const data = snap.data();
        setCurrentStep(data.currentStep || 1);
        setMergedData(data.mergedData || []);
        setEditedMergedData(data.editedMergedData || []);
        setHasSavedState(false);
        setStatus({ type: 'success', message: '已恢復上次的流程進度' });
      }
    } catch (error) {
      console.error('Error restoring flow state:', error);
    }
  };

  const abandonFlowState = async () => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'flowStates', user.uid));
      setHasSavedState(false);
      setCurrentStep(1);
      setMergedData([]);
      setEditedMergedData([]);
      setStatus({ type: 'info', message: '已放棄流程並重新開始' });
    } catch (error) {
      console.error('Error abandoning flow state:', error);
    }
  };

  const completeFlow = async () => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'flowStates', user.uid));
      setHasSavedState(false);
      // Show success screen in FirstOrderFlow
      if (flowSuccessRef.current) {
        flowSuccessRef.current(true);
      } else {
        // Fallback if not on the flow page
        resetFlow();
      }
    } catch (error) {
      console.error('Error completing flow:', error);
    }
  };

  const resetFlow = () => {
    setCurrentStep(1);
    setMergedData([]);
    setEditedMergedData([]);
  };

  useEffect(() => {
    if (user) {
      const checkSavedState = async () => {
        const snap = await getDoc(doc(db, 'flowStates', user.uid));
        if (snap.exists()) {
          setHasSavedState(true);
        }
      };
      checkSavedState();
    }
  }, [user]);

  // Sequential Confirmation for Step 4
  const [confirmingProfileIndex, setConfirmingProfileIndex] = useState<number | null>(null);
  
  const handleConfirmSequential = async (index: number) => {
    setConfirmingProfileIndex(index);
    // Logic for confirming a single profile
    // ...
    setConfirmingProfileIndex(null);
  };

  // Diagnosis function to check for data inconsistency
  const diagnoseDataInconsistency = useCallback(async () => {
    console.log('=== 數據不一致診斷開始 ===');
    try {
      // 1. 檢查 Firestore 中的實際文檔數量
      const invoicesSnapshot = await getDocs(collection(db, 'invoices'));
      console.log('Firestore invoices 總筆數:', invoicesSnapshot.size);
      
      // 2. 檢查前端 records state 的長度
      console.log('前端 records state 長度:', records.length);
      
      // 3. 檢查 Total Orders 的計算值
      console.log('Total Orders 計算值 (totalRecordsCount):', totalRecordsCount);
      
      // 4. 檢查是否有過濾器生效
      console.log('當前過濾條件:', { filters, view });
      
      // 5. 檢查其他集合
      const monitorSnapshot = await getDocs(collection(db, 'monitorQueue'));
      console.log('Firestore monitorQueue 總筆數:', monitorSnapshot.size);

      if (invoicesSnapshot.size !== totalRecordsCount) {
        console.warn('警告：Firestore 數量與前端統計不一致！正在嘗試同步...');
        setTotalRecordsCount(invoicesSnapshot.size);
      } else {
        console.log('診斷結論：數據一致。');
      }
    } catch (err) {
      console.error('診斷過程中出錯:', err);
    }
    console.log('=== 數據不一致診斷結束 ===');
  }, [records.length, totalRecordsCount, filters, view]);

  // Expose to window for manual trigger if needed
  useEffect(() => {
    (window as any).diagnoseDataInconsistency = diagnoseDataInconsistency;
  }, [diagnoseDataInconsistency]);

  // 記錄編輯日誌
  const logEditAction = async (orderId: string, changes: Record<string, { old: any, new: any }>, action: 'CREATE' | 'UPDATE' | 'DELETE' = 'UPDATE') => {
    const logEntry: any = {
      orderId,
      changes,
      operator: auth.currentUser?.email || 'Unknown',
      operatorUid: auth.currentUser?.uid || 'Unknown',
      timestamp: serverTimestamp(),
      action
    };

    if (action === 'DELETE') {
      logEntry.details = `Deleted order ${orderId}`;
    } else if (action === 'CREATE') {
      logEntry.details = `Created new order ${orderId}`;
    } else {
      logEntry.summary = `修改了 ${Object.keys(changes).join(', ')}`;
    }

    await addDoc(collection(db, 'order_edit_logs'), logEntry);
  };

  const handleEditOrder = (order: any) => {
    setEditableRecord({ ...order });
    setHasChanges(false);
    setShowCustomerProfile(true);
  };

  const handleDeleteOrder = (orderId: string) => {
    setEditedMergedData(prev => prev.filter(item => item.orderId !== orderId));
  };

  const saveChanges = async () => {
    if (!editableRecord) return;
    
    setIsSaving(true);
    try {
      if (editableRecord.id) {
        // Existing record in Firestore
        const originalRef = doc(db, 'invoices', editableRecord.id);
        const originalSnap = await getDoc(originalRef);
        const originalData = originalSnap.data() as any;
        
        const changes: Record<string, { old: any, new: any }> = {};
        Object.keys(editableRecord).forEach(key => {
          const k = key as keyof InvoiceData;
          if (originalData[k] !== (editableRecord as any)[k] && k !== 'id') {
            changes[k] = { old: originalData[k], new: (editableRecord as any)[k] };
          }
        });
        
        const normalizedToSave = normalizeToInvoiceData(editableRecord, user?.uid || '', profileMapping);
        await updateDoc(originalRef, normalizedToSave as any);
        
        if (Object.keys(changes).length > 0) {
          await logEditAction(editableRecord.id, changes);
        }
        
        setRecords(prev => prev.map(r => r.id === editableRecord.id ? { ...normalizedToSave, id: editableRecord.id } : r));
      } else {
        // Merged record in Step 3 (not yet in Firestore)
        const normalizedToSave = normalizeToInvoiceData(editableRecord, user?.uid || '', profileMapping);
        setEditedMergedData(prev => prev.map(r => r.orderId === editableRecord.orderId ? normalizedToSave : r));
      }
      
      // Persist the updated state to Firestore flowStates
      saveFlowState();
      
      setHasChanges(false);
      alert('儲存成功！');
    } catch (error) {
      console.error('儲存失敗:', error);
      alert('儲存失敗，請重試');
    } finally {
      setIsSaving(false);
    }
  };

  // 關閉 Modal 時檢查未儲存變更
  const handleCloseModal = () => {
    if (hasChanges) {
      if (window.confirm('有未儲存的變更，確定要離開嗎？')) {
        setShowCustomerProfile(false);
        setEditableRecord(null);
        setHasChanges(false);
        setSelectedRecordId(null);
      }
    } else {
      setShowCustomerProfile(false);
      setEditableRecord(null);
      setSelectedRecordId(null);
    }
  };

  const fetchTotalCount = useCallback(async () => {
    if (!user || userProfile?.status !== 'approved') return;
    console.log('[fetchTotalCount] Triggered. User:', user.email, 'Role:', userProfile.role);
    try {
      const coll = collection(db, 'invoices');
      const baseQ = coll;
      
      try {
        const totalSnapshot = await getCountFromServer(baseQ);
        const count = totalSnapshot.data().count;
        console.log('[fetchTotalCount] Total Records Count:', count);
        setTotalRecordsCount(count);
      } catch (totalErr) {
        console.error('[fetchTotalCount] Error fetching total count:', totalErr);
        handleFirestoreError(totalErr, OperationType.GET, 'invoices/total-count');
      }

      // Fetch Today's count
      try {
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);
        const todayQ = query(baseQ, where('createdAt', '>=', Timestamp.fromDate(startOfToday)));
        const todaySnapshot = await getCountFromServer(todayQ);
        const todayCount = todaySnapshot.data().count;
        console.log('[fetchTotalCount] Today Records Count:', todayCount);
        setTodayRecordsCount(todayCount);
      } catch (todayErr) {
        console.error('[fetchTotalCount] Error fetching today count:', todayErr);
        // Don't throw here, just log it, so total count still works if today count fails
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'invoices/count-wrapper');
    }
  }, [user, userProfile]);

  // Sync selectedRecord with selectedRecordId and records
  useEffect(() => {
    if (!selectedRecordId) {
      setSelectedRecord(null);
      loadingRecordIdRef.current = null;
      isModalOpenRef.current = false;
      return;
    }

    // Lock the current ID to prevent redundant loading or flickering
    if (loadingRecordIdRef.current === selectedRecordId && selectedRecord?.id === selectedRecordId) {
      return;
    }

    isModalOpenRef.current = true;
    const found = records.find(r => r.id === selectedRecordId);
    
    if (found) {
      // If we found it in the list and it's different from what we have, update it
      if (selectedRecord?.id !== found.id || JSON.stringify(selectedRecord) !== JSON.stringify(found)) {
        setSelectedRecord(found);
        openCustomerProfile(found);
        loadingRecordIdRef.current = selectedRecordId;
      }
    } else if (loadingRecordIdRef.current !== selectedRecordId) {
      // Fetch from Firestore if not in the current records list (due to limit)
      const fetchRecord = async () => {
        const currentId = selectedRecordId;
        loadingRecordIdRef.current = currentId;
        try {
          const docRef = doc(db, 'invoices', currentId);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists() && loadingRecordIdRef.current === currentId) {
            const data = { id: docSnap.id, ...docSnap.data() } as InvoiceData;
            setSelectedRecord(data);
            openCustomerProfile(data);
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, `invoices/${currentId}`);
          if (loadingRecordIdRef.current === currentId) {
            loadingRecordIdRef.current = null;
          }
        }
      };
      fetchRecord();
    }
  }, [selectedRecordId, records]); // Removed selectedRecord?.id to stabilize dependencies

  useEffect(() => {
    fetchTotalCount();
  }, [records, fetchTotalCount]);

  const [lastUploadedRecords, setLastUploadedRecords] = useState<InvoiceData[]>([]);
  const [showChannelSelector, setShowChannelSelector] = useState<{ files: File[] } | null>(null);
  const [offlineVerification, setOfflineVerification] = useState<{
    file: File;
    aiData: any;
    manualData: string;
    isProcessing: boolean;
    productUnits: Record<number, '盒' | '包'>;
    uploadId?: string;
  } | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ 
    title: string; 
    message: string; 
    onConfirm: () => void; 
  } | null>(null);
  const [isAddingRecord, setIsAddingRecord] = useState(false);
  const [isAddingUser, setIsAddingUser] = useState(false);
  const [newUserEmail, setNewUserEmail] = useState('');
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showTimeTreeModal, setShowTimeTreeModal] = useState(false);
  const [newMemo, setNewMemo] = useState({ text: '', csName: '' });
  const [memoView, setMemoView] = useState<'active' | 'history'>('active');
  const [adminTab, setAdminTab] = useState<'users' | 'stats'>('users');
  const [outOfStockProducts, setOutOfStockProducts] = useState<OOSItem[]>([]);
  const [deliveryQuotaRules, setDeliveryQuotaRules] = useState<Record<string, number>>({
    monday: 40, tuesday: 40, wednesday: 40, thursday: 40, friday: 40, saturday: 30, sunday: 0
  });
  const [shipmentMethods, setShipmentMethods] = useState<string[]>(['SF', 'Lalamove', 'Store Pickup', 'Other']);
  const [storeList, setStoreList] = useState<string[]>(['Yuen Long', 'North Point', 'Sha Tin', 'Tsuen Wan']);
  const [newShipmentMethod, setNewShipmentMethod] = useState('');
  const [newStoreName, setNewStoreName] = useState('');
  const [csNames, setCsNames] = useState<string[]>(CS_NAMES);
  const [shippingMethods, setShippingMethods] = useState<string[]>([]);
  const [shippingLocations, setShippingLocations] = useState<string[]>([]);
  const [storeLocations, setStoreLocations] = useState<string[]>(['元朗門市', '北角門市', '沙田門市', '荃灣門市']);
  const [shippingMethodMappings, setShippingMethodMappings] = useState<Record<string, string | null>>({});
  const [uploadHistory, setUploadHistory] = useState<UploadHistory[]>([]);
  const [mergerUploadInfo, setMergerUploadInfo] = useState<{ downloadUrl: string, fileName: string } | null>(null);
  const [maxOrderItems, setMaxOrderItems] = useState<MaxOrderItem[]>([]);
  const [giftMappings, setGiftMappings] = useState<GiftMapping[]>([]);
  const [productUnitMapping, setProductUnitMapping] = useState<Record<string, string>>({});
  const [newMappingProductName, setNewMappingProductName] = useState('');
  const [newMappingUnit, setNewMappingUnit] = useState('包');
  const [showStockManager, setShowStockManager] = useState(false);
  const [stockInput, setStockInput] = useState('');
  const [stockPeriod, setStockPeriod] = useState('');
  const [unitMappingInput, setUnitMappingInput] = useState({ name: '', unit: '包' });

  const updateProductUnitMapping = async (name: string, unit: string) => {
    if (!name || !unit) return;
    try {
      const newMapping = { ...productUnitMapping, [name.trim()]: unit };
      await setDoc(doc(db, 'settings', 'inventory'), { productUnitMapping: newMapping }, { merge: true });
      setUnitMappingInput({ name: '', unit: '包' });
      setStatus({ type: 'success', message: 'Product unit mapping updated!' });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/inventory');
    }
  };

  const deleteProductUnitMapping = async (name: string) => {
    try {
      const newMapping = { ...productUnitMapping };
      delete newMapping[name];
      await setDoc(doc(db, 'settings', 'inventory'), { productUnitMapping: newMapping }, { merge: true });
      setStatus({ type: 'success', message: 'Mapping removed.' });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/inventory');
    }
  };


  const [maxOrderInput, setMaxOrderInput] = useState('');
  const [maxOrderValue, setMaxOrderValue] = useState<number>(40);
  const [giftSkuInput, setGiftSkuInput] = useState('');
  const [giftNameInput, setGiftNameInput] = useState('');
  const [newCsName, setNewCsName] = useState('');
  const [newShippingMethod, setNewShippingMethod] = useState('');
  const [newStoreLocation, setNewStoreLocation] = useState('');
  const [newMappingField, setNewMappingField] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);
  const [recordsLimit, setRecordsLimit] = useState(100);

  const refreshRecords = async () => {
    try {
      const q = query(collection(db, 'invoices'), orderBy('createdAt', 'desc'), limit(recordsLimit));
      const snapshot = await getDocs(q);
      const data = snapshot.docs.map(doc => ({
        ...doc.data(),
        id: doc.id
      })) as InvoiceData[];
      setRecords(data);
      setStatus({ type: 'success', message: `已刷新數據，共 ${data.length} 筆訂單` });
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'invoices');
    }
  };

  const loadMore = () => {
    setRecordsLimit(prev => prev + 100);
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [filters, appliedSearchQuery, dateFilter, specialFilter, subFilter, view]);
  // Order Merger State (Replacing Value Mapping)
  const [groupingFields, setGroupingFields] = useState<string[]>([]);
  const [productNameField, setProductNameField] = useState<string>('');
  const [productQtyField, setProductQtyField] = useState<string>('');
  const [mergerChannel, setMergerChannel] = useState<'online' | 'offline'>('online');
  const [isMerging, setIsMerging] = useState(false);
  const [mergedData, setMergedData] = useState<any[]>([]);
  const [editedMergedData, setEditedMergedData] = useState<any[]>([]);

  // DIAGNOSTIC: Monitor states for duplicates
  useEffect(() => {
    const checkDuplicates = (list: any[], name: string) => {
      if (!list || list.length === 0) return;
      const keys = list.map(item => getStableRecordKey(item));
      const duplicates = keys.filter((key, index) => keys.indexOf(key) !== index);
      if (duplicates.length > 0) {
        console.error(`[App State Diagnostic] Duplicate keys in ${name}:`, duplicates);
        const duplicateItems = list.filter(item => duplicates.includes(getStableRecordKey(item)));
        console.error(`[App State Diagnostic] Sample items for ${name}:`, duplicateItems.slice(0, 2));
      }
    };

    checkDuplicates(records, 'records');
    checkDuplicates(mergedData, 'mergedData');
    checkDuplicates(editedMergedData, 'editedMergedData');
    checkDuplicates(lastUploadedRecords, 'lastUploadedRecords');
  }, [records, mergedData, editedMergedData, lastUploadedRecords]);

  const [customFieldMapping, setCustomFieldMapping] = useState<Record<string, string>>(() => {
    const saved = localStorage.getItem('merger_custom_field_mapping');
    return saved ? JSON.parse(saved) : {};
  });

  useEffect(() => {
    localStorage.setItem('merger_custom_field_mapping', JSON.stringify(customFieldMapping));
  }, [customFieldMapping]);

  const [isMappingConfigOpen, setIsMappingConfigOpen] = useState(false);
  const [galleryWidth, setGalleryWidth] = useState(400);
  const [showAllFieldsMapping, setShowAllFieldsMapping] = useState(() => {
    return localStorage.getItem('fieldMapping_showAllFields') === 'true';
  });

  useEffect(() => {
    localStorage.setItem('fieldMapping_showAllFields', showAllFieldsMapping.toString());
  }, [showAllFieldsMapping]);

  useEffect(() => {
    if (selectedRecordId && !selectedRecord?.invoiceUrl) {
      setGalleryWidth(200);
    }
  }, [selectedRecordId, selectedRecord?.invoiceUrl]);

  const [showChangesLog, setShowChangesLog] = useState(false);
  const [mergerImportFile, setMergerImportFile] = useState<File | null>(null);
  const [mergerImportColumns, setMergerImportColumns] = useState<string[]>([]);
  const [mergerImportData, setMergerImportData] = useState<any[]>([]);
  
  const [mergerExportFile, setMergerExportFile] = useState<File | null>(null);
  const [mergerExportColumns, setMergerExportColumns] = useState<string[]>([]);
  const [mergerExportData, setMergerExportData] = useState<any[]>([]);
  
  const [timeTreeImportData, setTimeTreeImportData] = useState<any[]>([]);
  const [timeTreeExportData, setTimeTreeExportData] = useState<any[]>([]);
  
  const [mergerFieldMapping, setMergerFieldMapping] = useState<{ [key: string]: string }>({});
  const [mergerFixedValues, setMergerFixedValues] = useState<{ [key: string]: string }>({});
  const [showNormalMapping, setShowNormalMapping] = useState(false);
  const [showFixedMapping, setShowFixedMapping] = useState(false);
  const [showGroupingMapping, setShowGroupingMapping] = useState(false);
  const [showImportFields, setShowImportFields] = useState(false);
  const [mergerPreviewRows, setMergerPreviewRows] = useState<any[]>([]);
  
  const DEFAULT_ABBREV_RULES = useMemo(() => [
    { keyword: "原味滴雞精", abbreviation: "原味" },
    { keyword: "石斛花旗參滴雞精", abbreviation: "石斛" }
  ], []);

  const [abbrevRules, setAbbrevRules] = useState<{ keyword: string, abbreviation: string }[]>(DEFAULT_ABBREV_RULES);

  const saveDefaultAbbrevRules = async (rules: { keyword: string, abbreviation: string }[]) => {
    try {
      await setDoc(doc(db, 'settings', 'abbrevRules'), {
        rules,
        updatedAt: serverTimestamp(),
        updatedBy: user?.email || 'unknown'
      });
      localStorage.setItem('abbrevRules_backup', JSON.stringify(rules));
      setStatus({ type: 'success', message: '已儲存為預設規則' });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/abbrevRules');
    }
  };

  const loadDefaultAbbrevRules = useCallback(async () => {
    try {
      const docRef = doc(db, 'settings', 'abbrevRules');
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.rules) {
          setAbbrevRules(data.rules);
          return;
        }
      }
      // Fallback to localStorage or default
      const saved = localStorage.getItem('abbrevRules_backup');
      if (saved) {
        setAbbrevRules(JSON.parse(saved));
      } else {
        setAbbrevRules(DEFAULT_ABBREV_RULES);
      }
    } catch (error) {
      console.error('Error loading default abbrev rules:', error);
      setAbbrevRules(DEFAULT_ABBREV_RULES);
    }
  }, [DEFAULT_ABBREV_RULES]);

  useEffect(() => {
    loadDefaultAbbrevRules();
  }, [loadDefaultAbbrevRules]);

  const [abbrevTargetCols, setAbbrevTargetCols] = useState<string[]>([]);

  const autoDetectTargetColumns = (data: any[]) => {
    if (!data || data.length === 0) {
      console.warn('沒有數據可檢測');
      return [];
    }
    
    const sample = data[0];
    const targets: string[] = [];
    
    Object.keys(sample).forEach(key => {
      const lower = key.toLowerCase();
      if (lower.includes('orderproductname') || 
          lower.includes('產品名稱') || 
          lower.includes('品名') ||
          /^\d+shipproducts\d+$/i.test(key)) {
        targets.push(key);
      }
    });
    
    console.log('自動檢測到目標欄位:', targets);
    return targets;
  };

  useEffect(() => {
    if (mergerExportColumns.length > 0 && abbrevTargetCols.length === 0) {
      const defaultCols = mergerExportColumns.filter(col => {
        const lower = col.toLowerCase();
        return lower.includes('product') ||
               lower.includes('產品') ||
               lower.includes('商品') ||
               lower.includes('shipproducts');
      });
      setAbbrevTargetCols(defaultCols);
      console.log('預設選取目標欄位:', defaultCols);
    }
  }, [mergerExportColumns]);

  useEffect(() => {
    const dataToDetect = editedMergedData.length > 0 ? editedMergedData : mergedData;
    if (dataToDetect.length > 0 && abbrevTargetCols.length === 0) {
      const detected = autoDetectTargetColumns(dataToDetect);
      setAbbrevTargetCols(detected);
    }
  }, [editedMergedData, mergedData, mergerExportColumns]);
  const abbrevUploadRef = useRef<HTMLInputElement>(null);

  const openCustomerProfile = (record: InvoiceData) => {
    setEditableRecord({ ...record });
    setHasChanges(false);
    setShowCustomerProfile(true);
    setSelectedRecordId(record.id || null);
  };

  const handleUpdateRecord = async (id: string, updates: any) => {
    try {
      const docRef = doc(db, 'invoices', id);
      await updateDoc(docRef, {
        ...updates,
        updatedAt: serverTimestamp()
      });
      // UI will update via onSnapshot
    } catch (error) {
      console.error('Error updating record:', error);
      alert('更新失敗');
    }
  };

  const handleProfileUpdate = (field: string, value: any) => {
    if (!editableRecord) return;
    let finalValue = value;
    if (field === 'countryCode' && typeof value === 'string' && value.trim() !== '') {
      const trimmed = value.trim();
      finalValue = trimmed.startsWith('+') ? trimmed : `+${trimmed}`;
    }

    setEditableRecord(prev => prev ? { 
      ...prev, 
      [field]: finalValue,
      [`${field}_modifiedAt`]: new Date(),
      [`${field}_modifiedBy`]: user?.email || 'unknown'
    } : null);
    setHasChanges(true);
  };

  const saveProfileChanges = async () => {
    if (!editableRecord || !editableRecord.id) return;
    setIsSavingProfile(true);
    try {
      const docRef = doc(db, 'invoices', editableRecord.id);
      
      // Calculate changes for audit log
      const originalSnap = await getDoc(docRef);
      const originalData = originalSnap.data() as any;
      const changes: Record<string, { old: any, new: any }> = {};
      Object.keys(editableRecord).forEach(key => {
        const k = key as keyof InvoiceData;
        if (originalData[k] !== (editableRecord as any)[k] && k !== 'id') {
          changes[k] = { old: originalData[k], new: (editableRecord as any)[k] };
        }
      });

      await updateDoc(docRef, {
        ...editableRecord,
        updatedAt: serverTimestamp()
      });

      if (Object.keys(changes).length > 0) {
        await logEditAction(editableRecord.id, changes);
      }

      setShowCustomerProfile(false);
      setHasChanges(false);
      setStatus({ type: 'success', message: 'Profile updated successfully' });
    } catch (error) {
      console.error("Error updating profile:", error);
      setStatus({ type: 'error', message: 'Failed to update profile' });
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Expose to window for calendar
  useEffect(() => {
    (window as any).openCustomerProfile = (id: string, data: any) => {
      if (data) {
        openCustomerProfile(data);
      } else {
        // Fetch if only ID provided
        const fetchAndOpen = async () => {
          const d = await getDoc(doc(db, 'invoices', id));
          if (d.exists()) {
            openCustomerProfile({ id: d.id, ...d.data() } as InvoiceData);
          }
        };
        fetchAndOpen();
      }
    };
  }, []);

  const addNewOrderForCustomer = async () => {
    if (!editableRecord || !user) return;
    
    try {
      const newOrder = createEmptyOrder(user.uid, {
        name: editableRecord.name || '',
        phone: editableRecord.phone || '',
        address: editableRecord.address || '',
        countryCode: editableRecord.countryCode || '+852'
      });
      
      const docRef = await addDoc(collection(db, 'invoices'), newOrder);
      const newRecord = { id: docRef.id, ...newOrder };
      
      // Open the new order profile
      setEditableRecord(newRecord);
      setSelectedRecordId(docRef.id);
      setHasChanges(false);
      
      setStatus({ type: 'success', message: 'New order created for customer' });
    } catch (error) {
      console.error('Error creating new order:', error);
      setStatus({ type: 'error', message: 'Failed to create new order' });
    }
  };

  const handleRemoveUser = async (email: string) => {
    if (!window.confirm(`確定要移除用戶 ${email} 嗎？`)) return;
    try {
      const q = query(collection(db, 'authorized_users'), where('email', '==', email));
      const snapshot = await getDocs(q);
      const batch = writeBatch(db);
      snapshot.docs.forEach(doc => batch.delete(doc.ref));
      await batch.commit();
    } catch (error) {
      console.error("Error removing user:", error);
      alert("移除用戶失敗");
    }
  };

  const handleAbbrevUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setStatus({ type: 'warning', message: 'Reading Abbreviation Excel file...' });
    
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet) as any[];
      
      const newRules = jsonData.map(row => {
        // Find keys case-insensitively
        const keywordKey = Object.keys(row).find(k => k.toLowerCase() === 'keyword' || k === '關鍵字');
        const abbrevKey = Object.keys(row).find(k => k.toLowerCase() === 'abbrev' || k.toLowerCase() === 'abbreviation' || k === '縮寫');
        
        return {
          keyword: String(row[keywordKey || ''] || '').trim(),
          abbreviation: String(row[abbrevKey || ''] || '').trim()
        };
      }).filter(rule => rule.keyword && rule.abbreviation);
      
      if (newRules.length === 0) {
        throw new Error('No valid rules found. Please ensure columns are named "Keyword" and "Abbrev".');
      }
      
      setAbbrevRules(prev => {
        const existingKeywords = new Set(prev.map(r => r.keyword));
        const filteredNewRules = newRules.filter(r => !existingKeywords.has(r.keyword));
        return [...prev, ...filteredNewRules];
      });
      setStatus({ type: 'success', message: `Successfully imported ${newRules.length} abbreviation rules!` });
    } catch (err) {
      console.error('Abbreviation upload error:', err);
      setStatus({ type: 'error', message: err instanceof Error ? err.message : 'Failed to parse Excel file' });
    } finally {
      if (abbrevUploadRef.current) abbrevUploadRef.current.value = '';
    }
  };
  const handleFixBatchData = async (uploadId: string) => {
    if (!uploadId) return;
    if (!window.confirm('確定要執行一鍵修復數據嗎？這將重新計算該批次所有訂單的剩餘數量及格式。')) return;

    setStatus({ type: 'warning', message: '正在修復數據 (Fixing data)...' });
    try {
      const q = query(collection(db, 'invoices'), where('uploadId', '==', uploadId));
      const snapshot = await getDocs(q);
      
      if (snapshot.empty) {
        throw new Error('找不到該批次的訂單數據');
      }

      const batch = writeBatch(db);
      let fixCount = 0;

      snapshot.docs.forEach(docSnap => {
        const data = docSnap.data() as InvoiceData;
        const updates = calculateRemaining(data, profileMapping);
        batch.update(docSnap.ref, {
          ...updates,
          updatedAt: serverTimestamp()
        });
        fixCount++;
      });

      await batch.commit();
      setStatus({ type: 'success', message: `修復完成！共處理 ${fixCount} 筆記錄。` });
      fetchTotalCount();
    } catch (error: any) {
      console.error('Fix batch error:', error);
      setStatus({ type: 'error', message: error.message || '修復失敗' });
    }
  };

  const handleDownloadOriginalFile = (fileUrl: string, fileName: string) => {
    if (!fileUrl) {
      alert('檔案連結不存在');
      return;
    }
    const a = document.createElement('a');
    a.href = fileUrl;
    a.download = fileName;
    a.target = '_blank';
    a.click();
  };

  const handleManualUploadBatch = async (file: File) => {
    if (!file) return;
    
    setStatus({ type: 'warning', message: '正在處理手動上載 (Processing manual upload)...' });
    const uploadId = `manual_${Date.now()}`;
    
    try {
      // 1. Upload to Storage
      const uploadResult = await uploadExcelToStorage(file, uploadId);
      if (!uploadResult) throw new Error('檔案上傳失敗');

      // 2. Read Excel
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      const jsonData = XLSX.utils.sheet_to_json(worksheet) as any[];

      if (jsonData.length === 0) throw new Error('Excel 檔案中沒有數據');

      // 3. Process and Sync to Firestore
      const BATCH_SIZE = 50;
      let successCount = 0;

      for (let i = 0; i < jsonData.length; i += BATCH_SIZE) {
        const chunk = jsonData.slice(i, i + BATCH_SIZE);
        const batch = writeBatch(db);
        
        chunk.forEach(row => {
          const normalized = normalizeToInvoiceData({ ...row, uploadId }, user?.uid || '', profileMapping);
          const docRef = doc(collection(db, 'invoices'));
          batch.set(docRef, normalized);
          successCount++;
        });
        
        await batch.commit();
      }

      // 4. Create Upload History
      await addDoc(collection(db, 'uploadHistory'), {
        uid: user!.uid,
        timestamp: serverTimestamp(),
        channel: 'offline',
        fileCount: 1,
        successCount: successCount,
        duplicateCount: 0,
        errorCount: 0,
        uploadId: uploadId,
        fileName: file.name,
        fileUrl: uploadResult.downloadUrl,
        batchName: `手動上載 - ${new Date().toLocaleDateString()}`
      });

      setStatus({ type: 'success', message: `手動上載成功！共匯入 ${successCount} 筆記錄。` });
      fetchTotalCount();
    } catch (error: any) {
      console.error('Manual upload error:', error);
      setStatus({ type: 'error', message: error.message || '手動上載失敗' });
    }
  };
  const [abbrevChanges, setAbbrevChanges] = useState<{ row: number, field: string, oldValue: string, newValue: string }[]>([]);
  const [showAbbrevPreview, setShowAbbrevPreview] = useState(false);
  const [pendingAbbrevChanges, setPendingAbbrevChanges] = useState<any[]>([]);
  const [selectedAbbrevChanges, setSelectedAbbrevChanges] = useState<Set<number>>(new Set());
  const [isSyncing, setIsSyncing] = useState(false);
  const [mergeProgress, setMergeProgress] = useState<{ current: number, total: number } | null>(null);
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null);
  const [showAbbrevModule, setShowAbbrevModule] = useState(false);
  const [pendingAbbrevData, setPendingAbbrevData] = useState<any[] | null>(null);

  const saveMappingRules = () => {
    const rules = {
      fieldMapping: mergerFieldMapping,
      fixedValues: mergerFixedValues,
      groupingFields,
      productNameField,
      productQtyField,
      mergerChannel
    };
    const blob = new Blob([JSON.stringify(rules, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mapping_rules_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus({ type: 'success', message: 'Mapping rules saved successfully!' });
  };

  const saveAsDefault = () => {
    const rules = {
      fieldMapping: mergerFieldMapping,
      fixedValues: mergerFixedValues,
      groupingFields,
      productNameField,
      productQtyField,
      mergerChannel,
      abbrevRules,
      abbrevTargetCols // Sync target columns too
    };
    localStorage.setItem('merger_default_rules', JSON.stringify(rules));
    setStatus({ type: 'success', message: 'Configuration saved as default!' });
  };

  const loadMappingRules = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const rules = JSON.parse(event.target?.result as string);
        applyRules(rules);
        setStatus({ type: 'success', message: 'Mapping rules loaded successfully!' });
      } catch (error) {
        console.error('Error loading mapping rules:', error);
        setStatus({ type: 'error', message: 'Failed to load mapping rules. Invalid JSON.' });
      }
    };
    reader.readAsText(file);
  };

  const applyRules = (rules: any) => {
    if (rules.fieldMapping) setMergerFieldMapping(rules.fieldMapping);
    if (rules.fixedValues) setMergerFixedValues(rules.fixedValues);
    if (rules.groupingFields) setGroupingFields(rules.groupingFields);
    if (rules.productNameField) setProductNameField(rules.productNameField);
    if (rules.productQtyField) setProductQtyField(rules.productQtyField);
    if (rules.mergerChannel) setMergerChannel(rules.mergerChannel);
    if (rules.abbrevRules) setAbbrevRules(rules.abbrevRules);
    if (rules.abbrevTargetCols) setAbbrevTargetCols(rules.abbrevTargetCols);
  };

  useEffect(() => {
    const saved = localStorage.getItem('merger_default_rules');
    if (saved) {
      try {
        const rules = JSON.parse(saved);
        applyRules(rules);
      } catch (e) {
        console.error('Failed to load default rules:', e);
      }
    }
  }, []);

  const [isDetectingColumns, setIsDetectingColumns] = useState(false);
  const [showValueMapping, setShowValueMapping] = useState(false);
  const [isSavingValueMapping, setIsSavingValueMapping] = useState(false);

  const handleMergerFileChange = async (e: React.ChangeEvent<HTMLInputElement>, type: 'import' | 'export') => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    // 自動備份到 Storage
    const uploadId = `merger_${type}_${Date.now()}`;
    const uploadResult = await uploadExcelToStorage(file, uploadId);
    if (type === 'import' && uploadResult) {
      setMergerUploadInfo(uploadResult);
    }

    if (type === 'import') setMergerImportFile(file);
    else setMergerExportFile(file);
    
    setIsDetectingColumns(true);
    setStatus({ type: 'warning', message: `Reading ${type} Excel file...` });
    
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];
      
      // Use header: 1 to get all rows as arrays to ensure precise column alignment
      const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' }) as any[][];
      
      if (rows.length > 0) {
        // The first row is treated as the header row
        const rawHeaders = rows[0];
        const cleanHeaders = rawHeaders.map((h, i) => {
          const val = String(h || '').trim();
          return val || `Column_${i + 1}`;
        });
        
        // Convert subsequent rows to objects using the cleaned headers
        const jsonData = rows.slice(1).map(row => {
          const obj: any = {};
          cleanHeaders.forEach((header, index) => {
            let val = row[index] !== undefined ? row[index] : '';
            
            // Detection and conversion for Excel date serial numbers
            if (typeof val === 'number' && val > 40000 && val < 60000) {
              const headerLower = header.toLowerCase();
              if (headerLower.includes('date') || headerLower.includes('日期') || headerLower.includes('time') || headerLower.includes('ship')) {
                val = convertExcelDate(val);
              }
            }
            
            obj[header] = val;
          });
          return obj;
        });

        // Check for date serial numbers in the data to trigger a warning
        const hasDateSerial = jsonData.some(row => 
          Object.entries(row).some(([key, val]) => {
            const k = key.toLowerCase();
            return (k.includes('date') || k.includes('日期')) && typeof val === 'number' && val >= 40000 && val <= 50000;
          })
        );

        if (hasDateSerial) {
          setStatus({ 
            type: 'warning', 
            message: '檢測到 Excel 日期序號 (如 46114)，請手動修正為 YYYY-MM-DD 格式，否則可能導致日期錯誤。' 
          });
        }
        
        if (type === 'import') {
          setMergerImportColumns(cleanHeaders);
          setMergerImportData(jsonData);
          
          // Try to keep existing/default grouping fields if they exist in the new file
          const validExistingGrouping = groupingFields.filter(f => cleanHeaders.includes(f));
          
          let finalGrouping = groupingFields;
          let finalProdName = productNameField;
          let finalProdQty = productQtyField;

          if (validExistingGrouping.length > 0) {
            setGroupingFields(validExistingGrouping);
            finalGrouping = validExistingGrouping;
          } else {
            // Fallback to auto-detection if no valid existing grouping
            const groupingTargets = ["Recipient", "Address", "Shopping Cart No.", "Shopping Cart No"];
            const autoGrouping = cleanHeaders.filter(c => groupingTargets.includes(c.trim()));
            if (autoGrouping.length > 0) {
              setGroupingFields(autoGrouping);
              finalGrouping = autoGrouping;
            }
          }
          
          // Respect existing/default product fields if valid
          if (!productNameField || !cleanHeaders.includes(productNameField)) {
            // Improved auto-detection for Product Name
            const nameTargets = ["Product Name", "Product Variants Name/Values", "Item Name", "Product"];
            const autoProdName = cleanHeaders.find(c => nameTargets.includes(c.trim()));
            if (autoProdName) {
              setProductNameField(autoProdName);
              finalProdName = autoProdName;
            }
          }
          
          if (!productQtyField || !cleanHeaders.includes(productQtyField)) {
            // Improved auto-detection for Quantity
            const realQtyTargets = ["Quantity", "Qty", "Quantity (Ordered)", "Product Quantity", "數量"];
            const autoProdQty = cleanHeaders.find(c => realQtyTargets.includes(c.trim()));
            if (autoProdQty) {
              setProductQtyField(autoProdQty);
              finalProdQty = autoProdQty;
            }
          }
          
          setMergerPreviewRows(jsonData.slice(0, 5));

          // Automatically trigger merge if we have the necessary fields
          if (jsonData.length > 0 && finalGrouping.length > 0 && finalProdName) {
            console.log("Auto-triggering merge...");
            // We need to use the local variables because state updates are async
            setTimeout(() => {
              startOrderMerge();
            }, 100);
          }
        } else {
          setMergerExportColumns(cleanHeaders);
          setMergerExportData(jsonData);
          
          // Try to load saved default rules
          const saved = localStorage.getItem('merger_default_rules');
          let initialMapping: { [key: string]: string } = {};
          let initialFixed: { [key: string]: string } = {};
          
          if (saved) {
            try {
              const rules = JSON.parse(saved);
              // Apply saved mapping only for columns that exist in the new file
              cleanHeaders.forEach(col => {
                initialMapping[col] = rules.fieldMapping?.[col] || '';
                initialFixed[col] = rules.fixedValues?.[col] || '';
              });
              setStatus({ type: 'success', message: 'Export file loaded and default mapping applied!' });
            } catch (e) {
              console.error('Failed to apply default rules:', e);
              cleanHeaders.forEach(col => {
                initialMapping[col] = '';
                initialFixed[col] = '';
              });
            }
          } else {
            cleanHeaders.forEach(col => {
              initialMapping[col] = '';
              initialFixed[col] = '';
            });
          }
          
          setMergerFieldMapping(initialMapping);
          setMergerFixedValues(initialFixed);
        }

        // Automatically trigger merge if we have the necessary fields
        if (mergerImportData.length > 0 || (type === 'import' && jsonData.length > 0)) {
          setTimeout(() => {
            startOrderMerge();
          }, 300);
        }

        setStatus({ type: 'success', message: `${type === 'import' ? 'Import' : 'Export'} file loaded successfully!` });
      } else {
        throw new Error('File is empty.');
      }
    } catch (error) {
      console.error(`Error reading ${type} merger file:`, error);
      setStatus({ type: 'error', message: `Failed to read ${type} Excel file.` });
    } finally {
      setIsDetectingColumns(false);
    }
  };

  const startOrderMerge = () => {
    // 檢查必要數據
    if (!mergerImportData.length) {
      alert('請先上載 Import Excel (源數據)');
      return;
    }
    if (!mergerExportColumns.length) {
      alert('請先上載 Export Excel (模板)');
      return;
    }
    if (groupingFields.length === 0) {
      alert('請先選擇分組欄位 (Grouping Fields)，否則無法進行合併。');
      return;
    }
    if (!productNameField || !productQtyField) {
      alert('請先選擇產品名稱及數量欄位。');
      return;
    }
    
    console.log('開始合併，源數據:', mergerImportData.length, '筆');
    console.log('模板欄位:', mergerExportColumns);
    
    setIsMerging(true);
    setStatus({ type: 'warning', message: 'Merging orders...' });

    setTimeout(() => {
      try {
        // Grouping logic - Preserve original order
        const groupOrder: string[] = [];
        const groups: { [key: string]: any[] } = {};
        mergerImportData.forEach((row, idx) => {
          // Ensure grouping keys are not empty
          const keyParts = groupingFields.map(f => String(row[f] || '').trim());
          const key = keyParts.join('|');
          
          if (!key || keyParts.every(p => !p)) {
            // Skip rows with empty grouping keys or handle them as individual?
            // For now, let's skip to avoid "40 to 1" issue if all keys are empty
            return;
          }

          if (!groups[key]) {
            groups[key] = [];
            groupOrder.push(key);
          }
          groups[key].push({ ...row, __idx: idx });
        });

        if (groupOrder.length === 0) {
          throw new Error('沒有找到有效的分組數據，請檢查分組欄位是否正確。');
        }

        const results: any[] = groupOrder.map((key, index) => {
          const groupRows = groups[key];
          const firstRow = groupRows[0];
          const mergedRow: any = {
            __original_index: index,
            __source_indices: groupRows.map(r => r.__idx)
          };
          
          // 1. Apply Field Mapping (A)
          const targetColumns = mergerExportColumns;
          
          targetColumns.forEach(exportCol => {
            const canonicalExportCol = exportCol.toLowerCase();
            // Skip pivot columns in normal mapping to avoid interference
            const isPivot = canonicalExportCol.startsWith('orderproductname') || 
                           canonicalExportCol.startsWith('orderproductqty') || 
                           ['giftlist', 'giftlists', 'remarks', 'remark'].includes(canonicalExportCol);
            
            if (isPivot) return;

            const importCol = mergerFieldMapping[exportCol];
            let value = '';
            
            if (importCol && importCol !== 'Ignore') {
              value = firstRow[importCol];
              
              // Convert Excel date serial numbers
              if (exportCol.toLowerCase().includes('date') || importCol.toLowerCase().includes('date')) {
                value = parseDateToYYYYMMDD(value) || '';
              }
              
              value = String(value || '').trim();
              
              // Special handling: Clean phone number
              if (exportCol.toLowerCase().includes('phone') || exportCol.toLowerCase().includes('mobile') || exportCol.toLowerCase().includes('tel')) {
                value = value.replace(/'/g, '').replace(/\s/g, '').replace(/[^\d+]/g, '').trim();
              }
            }
            
            mergedRow[exportCol] = value;
          });

          // 2. Apply Fixed Values (B) - Overwrites mapping if specified
          Object.entries(mergerFixedValues).forEach(([key, val]) => {
            if (val !== undefined && val !== '') {
              mergedRow[key] = val;
            }
          });

          // 3. Pivot Products (C)
          const maxProducts = 20;
          let extraProducts: string[] = [];
          let giftItems: string[] = [];
          let normalProductIdx = 0;

          groupRows.forEach((row) => {
            const prodName = String(row[productNameField] || '').trim();
            const prodQty = String(row[productQtyField] || '').trim();
            
            if (prodName) {
              if (prodName.includes('禮物') || prodName.includes('贈品')) {
                giftItems.push(`${prodName} (x${prodQty})`);
              } else {
                if (normalProductIdx < maxProducts) {
                  const nameKey = mergerExportColumns.find(c => c.toLowerCase() === `orderproductname${normalProductIdx + 1}`) || `OrderProductName${normalProductIdx + 1}`;
                  const qtyKey = mergerExportColumns.find(c => c.toLowerCase() === `orderproductqty${normalProductIdx + 1}`) || `OrderProductQTY${normalProductIdx + 1}`;
                  
                  if (mergerExportColumns.some(c => c.toLowerCase() === nameKey.toLowerCase())) {
                    mergedRow[nameKey] = prodName;
                    mergedRow[qtyKey] = prodQty;
                  } else {
                    extraProducts.push(`${prodName} (x${prodQty})`);
                  }
                  normalProductIdx++;
                } else {
                  extraProducts.push(`${prodName} (x${prodQty})`);
                }
              }
            }
          });

          // Handle gifts
          if (giftItems.length > 0) {
            const giftKey = targetColumns.find(c => 
              ['giftlist', 'giftlists'].includes(c.toLowerCase()) || 
              c.toLowerCase().includes('gift')
            ) || 'giftlist';
            mergedRow[giftKey] = giftItems.join(", ");
          }

          // Handle extra products in Remarks
          if (extraProducts.length > 0) {
            const remarksKey = targetColumns.find(c => ['remarks', 'remark'].includes(c.toLowerCase())) || 'remarks';
            const currentRemarks = mergedRow[remarksKey] || '';
            mergedRow[remarksKey] = (currentRemarks ? currentRemarks + " | Extra: " : "Extra: ") + extraProducts.join(", ");
          }

          return normalizeToInvoiceData(mergedRow, user?.uid || '', null, 'merger');
        });

        console.log('合併完成，結果:', results.length, '筆');
        
        setMergedData(results);
        setEditedMergedData(results);
        
        // Initialize abbrevTargetCols
        const targets = autoDetectTargetColumns(results);
        setAbbrevTargetCols(targets);
        
        setStatus({ type: 'success', message: `Successfully merged into ${results.length} orders!` });
      } catch (err: any) {
        console.error('Error merging orders:', err);
        setStatus({ type: 'error', message: err.message || 'Failed to merge orders.' });
      } finally {
        setIsMerging(false);
      }
    }, 500);
  };

  const handleBulkCellEdit = async (rowIndex: number, updates: {[key: string]: any}) => {
    const newData = [...editedMergedData];
    const row = newData[rowIndex];
    if (!row) return;

    const updatedRow = { ...row };
    const firestoreUpdates: {[key: string]: any} = {};

    Object.entries(updates).forEach(([field, value]) => {
      const safeValue = value === undefined ? null : value;
      updatedRow[field] = safeValue;
      
      // Also update camelCase version for Firestore
      const canonicalField = field.toLowerCase();
      updatedRow[canonicalField] = safeValue;
      firestoreUpdates[canonicalField] = safeValue;
      
      // Keep original field in UI state for compatibility if needed, 
      // but Firestore only gets canonical
      if (field !== canonicalField) {
        updatedRow[field] = safeValue;
      }
    });

    newData[rowIndex] = updatedRow;
    setEditedMergedData(newData);

    // If already synced to Firestore, update the DB too
    if (row.id) {
      try {
        await setDoc(doc(db, 'invoices', row.id), {
          ...firestoreUpdates,
          updatedAt: serverTimestamp()
        }, { merge: true });
      } catch (err) {
        console.error('Error updating Firestore from bulk cell edit:', err);
      }
    }
  };

  const getChangesLog = () => {
    const changes: any[] = [];
    editedMergedData.forEach((row, rowIndex) => {
      const originalRow = mergedData.find(m => m.__original_index === row.__original_index);
      if (!originalRow) return;
      
      Object.keys(row).forEach(key => {
        if (key === 'id' || key === '__original_index') return;
        if (String(row[key]) !== String(originalRow[key])) {
          changes.push({
            row: rowIndex + 1,
            field: key,
            oldValue: originalRow[key],
            newValue: row[key]
          });
        }
      });
    });
    return changes;
  };

  const syncMergedToLogistics = async () => {
    const dataToSync = editedMergedData.length > 0 ? editedMergedData : mergedData;
    if (!dataToSync.length) {
      setStatus({ type: 'error', message: 'No merged data to sync.' });
      return;
    }
    
    setIsMerging(true);
    setMergeProgress({ current: 0, total: dataToSync.length });
    setStatus({ type: 'warning', message: 'Syncing merged data to logistics system...' });
    
    try {
      const uploadId = `merger-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      const newEditedData = [...dataToSync];
      const syncedRecords: InvoiceData[] = [];
      
      // Process in batches of 500 (Firestore limit)
      const BATCH_SIZE = 500;
      for (let i = 0; i < dataToSync.length; i += BATCH_SIZE) {
        const chunk = dataToSync.slice(i, i + BATCH_SIZE);
        const batch = writeBatch(db);
        
        chunk.forEach((row, idx) => {
          const actualIdx = i + idx;
          const normalized = normalizeToInvoiceData({ ...row, uploadId }, user?.uid || '', profileMapping);
          
          // Clean up internal fields before saving
          const { id, ...dataToSave } = normalized;
          
          // Remove undefined values which Firestore doesn't support
          Object.keys(dataToSave).forEach(key => {
            if ((dataToSave as any)[key] === undefined) {
              delete (dataToSave as any)[key];
            }
          });

          const docRef = row.id ? doc(db, 'invoices', row.id) : doc(collection(db, 'invoices'));
          
          if (row.id) {
            batch.update(docRef, dataToSave);
          } else {
            batch.set(docRef, dataToSave);
          }
          
          syncedRecords.push({ ...normalized, id: docRef.id });
          newEditedData[actualIdx] = { ...row, ...normalized, id: docRef.id };
        });
        
        await batch.commit();
        setMergeProgress({ current: Math.min(i + BATCH_SIZE, dataToSync.length), total: dataToSync.length });
        
        // Small delay between batches to prevent rate limiting
        if (i + BATCH_SIZE < dataToSync.length) {
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      }
      
      fetchTotalCount();

      // Save upload history for merger sync
      try {
        await addDoc(collection(db, 'uploadHistory'), {
          uid: user!.uid,
          timestamp: serverTimestamp(),
          channel: 'merger',
          fileCount: dataToSync.length,
          successCount: dataToSync.length,
          duplicateCount: 0,
          errorCount: 0,
          uploadId: uploadId,
          fileName: mergerUploadInfo?.fileName || 'merged_import.xlsx',
          fileUrl: mergerUploadInfo?.downloadUrl || '',
          batchName: `數據合併 - ${new Date().toLocaleDateString()}`
        });
      } catch (err) {
        console.error("Failed to save upload history for merger:", err);
      }

      setEditedMergedData(newEditedData);
      setLastUploadedRecords(syncedRecords);
      
      // Persist the updated state to Firestore flowStates
      saveFlowState();
      
      setStatus({ type: 'success', message: `Successfully synced ${dataToSync.length} records to logistics!` });
      
      const step3 = document.getElementById('step-3-logistics');
      if (step3) {
        step3.scrollIntoView({ behavior: 'smooth' });
      }
    } catch (err) {
      console.error('Error syncing merged data:', err);
      setStatus({ type: 'error', message: 'Failed to sync data to logistics.' });
    } finally {
      setIsMerging(false);
      setMergeProgress(null);
    }
  };

  const previewAutoAbbreviation = () => {
    let currentTargetCols = abbrevTargetCols;
    
    if (!editedMergedData.length) {
      setStatus({ type: 'warning', message: 'No data to abbreviate.' });
      return;
    }

    if (currentTargetCols.length === 0) {
      // 嘗試再次自動檢測
      const detected = autoDetectTargetColumns(editedMergedData);
      if (detected.length > 0) {
        setAbbrevTargetCols(detected);
        currentTargetCols = detected;
      } else {
        setStatus({ type: 'warning', message: '沒有找到可套用縮寫的欄位（如產品名稱欄位）。請確認數據已正確加載。' });
        return;
      }
    }

    const changes: any[] = [];
    
    editedMergedData.forEach((row, rowIndex) => {
      currentTargetCols.forEach(col => {
        const originalValue = String(row[col] || '');
        if (!originalValue) return;

        let currentValue = originalValue;
        let modified = false;

        for (const rule of abbrevRules) {
          if (rule.keyword && currentValue.includes(rule.keyword)) {
            const nextValue = currentValue.split(rule.keyword).join(rule.abbreviation);
            if (nextValue !== currentValue) {
              currentValue = nextValue;
              modified = true;
            }
          }
        }

        if (modified) {
          changes.push({
            row: rowIndex + 1,
            field: col,
            oldValue: originalValue,
            newValue: currentValue,
            rowIndex,
            col
          });
        }
      });
    });

    if (changes.length === 0) {
      setStatus({ type: 'warning', message: 'No changes detected with current rules.' });
    } else {
      setPendingAbbrevChanges(changes);
      setSelectedAbbrevChanges(new Set(changes.map((_, i) => i)));
      setShowAbbrevPreview(true);
    }
  };

  const confirmAbbreviation = async (applyAll: boolean = false) => {
    const newData = [...editedMergedData].map(row => ({ ...row }));
    const changesToApply = applyAll ? pendingAbbrevChanges : pendingAbbrevChanges.filter((_, i) => selectedAbbrevChanges.has(i));
    
    if (changesToApply.length === 0) {
      setShowAbbrevPreview(false);
      return;
    }

    changesToApply.forEach(change => {
      newData[change.rowIndex][change.col] = change.newValue;
    });

    // 重新計算剩餘數量
    const updatedData = newData.map(order => calculateRemaining(order, profileMapping));
    
    setEditedMergedData(updatedData);
    setAbbrevChanges(changesToApply);
    setShowAbbrevPreview(false);
    setStatus({ type: 'success', message: `Applied abbreviations! ${changesToApply.length} fields modified.` });

    // Sync to Firestore if IDs exist
    const rowsWithId = updatedData.filter(r => r.id);
    if (rowsWithId.length === 0) return;

    try {
      for (let i = 0; i < rowsWithId.length; i += 500) {
        const chunk = rowsWithId.slice(i, i + 500);
        const batch = writeBatch(db);
        
        chunk.forEach(row => {
          const docRef = doc(db, 'invoices', row.id);
          const updates: any = {};
          
          // Update all fields to ensure consistency after recalculation
          Object.keys(row).forEach(key => {
            if (key !== 'id' && row[key] !== undefined) {
              updates[key] = row[key];
            }
          });
          
          if (Object.keys(updates).length > 0) {
            batch.update(docRef, updates);
          }
        });
        
        await batch.commit();
      }
      console.log('Firestore sync complete for abbreviations');
    } catch (error) {
      console.error("Failed to sync abbreviations to Firestore:", error);
      setStatus({ type: 'error', message: 'Abbreviations applied locally but failed to sync to database.' });
    }
  };


  const resetToOriginalMerged = async () => {
    const originalData = [...mergedData].map(row => ({ ...row }));
    setEditedMergedData(originalData);
    setAbbrevChanges([]);
    setPendingAbbrevData(null);
    setStatus({ type: 'warning', message: 'Data reset to original merged state. Syncing back to database...' });

    // Sync back to Firestore if IDs exist
    const rowsWithId = originalData.filter(r => r.id);
    if (rowsWithId.length > 0) {
      try {
        for (let i = 0; i < rowsWithId.length; i += 500) {
          const chunk = rowsWithId.slice(i, i + 500);
          const batch = writeBatch(db);
          
          chunk.forEach(row => {
            const docRef = doc(db, 'invoices', row.id);
            const updates: any = {};
            
            // Use normalizeToInvoiceData to get the clean original state
            const normalized = normalizeToInvoiceData(row, user?.uid || '', profileMapping);
            const { id, ...dataToSave } = normalized;

            // Remove undefined values
            Object.keys(dataToSave).forEach(key => {
              if ((dataToSave as any)[key] !== undefined) {
                updates[key] = (dataToSave as any)[key];
              }
            });
            
            if (Object.keys(updates).length > 0) {
              batch.update(docRef, updates);
            }
          });
          
          await batch.commit();
        }
        setStatus({ type: 'success', message: 'Data reset and synced to database!' });
      } catch (err) {
        console.error('Error resetting Firestore data:', err);
        setStatus({ type: 'error', message: 'Data reset locally but failed to sync to database.' });
      }
    }
  };

  const downloadEditedFile = (format: 'xlsx' | 'csv') => {
    if (!editedMergedData.length) return;

    const dateStr = new Date().toISOString().split('T')[0].replace(/-/g, '');
    const fileName = `edited_output_${dateStr}`;
    
    // Sort by original index to maintain order
    const sortedData = [...editedMergedData].sort((a, b) => (a.__original_index || 0) - (b.__original_index || 0));
    
    // Use the latest live data for export
    const allColumns = mergerExportColumns.length > 0 ? mergerExportColumns : mergerImportColumns;
    const dataToExport = sortedData.map(localRow => {
      const liveRecord = records.find(r => r.id === localRow.id);
      const merged = liveRecord ? { ...localRow, ...liveRecord } : localRow;
      
      const newRow: any = {};
      allColumns.forEach(col => {
        // Map camelCase live fields back to PascalCase if needed
        const liveValue = merged[col] !== undefined ? merged[col] : merged[col.charAt(0).toLowerCase() + col.slice(1)];
        newRow[col] = liveValue !== undefined ? liveValue : '';
      });
      return newRow;
    });
    
    const ws = XLSX.utils.json_to_sheet(dataToExport, { header: allColumns });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "EditedOrders");

    if (format === 'xlsx') {
      XLSX.writeFile(wb, `${fileName}.xlsx`);
    } else {
      XLSX.writeFile(wb, `${fileName}.csv`, { bookType: 'csv' });
    }
  };

  const downloadMergedFile = (format: 'xlsx' | 'csv') => {
    if (!mergedData.length) return;

    const dateStr = new Date().toISOString().split('T')[0].replace(/-/g, '');
    const fileName = `processedfile_${dateStr}`;
    
    // The source of truth for columns is the template (mergerExportColumns)
    // If no template, use the imported columns
    const allColumns = mergerExportColumns.length > 0 ? mergerExportColumns : mergerImportColumns;
    
    // Create data with specific column order
    const orderedData = mergedData.map(row => {
      const newRow: any = {};
      allColumns.forEach(col => {
        newRow[col] = (row as any)[col] !== undefined ? (row as any)[col] : '';
      });
      return newRow;
    });

    const ws = XLSX.utils.json_to_sheet(orderedData, { header: allColumns });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Orders");

    if (format === 'xlsx') {
      XLSX.writeFile(wb, `${fileName}.xlsx`);
    } else {
      XLSX.writeFile(wb, `${fileName}.csv`, { bookType: 'csv' });
    }
  };

  const colLetterToIndex = (letter: string) => {
    if (!letter || typeof letter !== 'string') return -1;
    const cleanLetter = letter.toUpperCase().trim();
    if (!/^[A-Z]{1,3}$/.test(cleanLetter)) return -1;
    
    let index = 0;
    for (let i = 0; i < cleanLetter.length; i++) {
      index = index * 26 + (cleanLetter.charCodeAt(i) - 64);
    }
    return index - 1;
  };

  const cleanPhone = (phone: string, countryCode: string) => {
    // Remove all non-digits and symbols like '
    let cleaned = phone.toString().replace(/\D/g, ''); 
    let cc = countryCode.toString().replace(/\D/g, '');

    if (cc && cleaned.startsWith(cc)) {
      cleaned = cleaned.substring(cc.length);
    }
    
    // Remove leading zeros
    cleaned = cleaned.replace(/^0+/, '').trim();
    return cleaned;
  };

  const mapGiftNames = (giftList: string) => {
    if (!giftList) return giftList;
    let mapped = giftList;
    giftMappings.forEach(mapping => {
      const regex = new RegExp(mapping.sku, 'g');
      mapped = mapped.replace(regex, mapping.productName);
    });
    return mapped;
  };
  const [autoScheduleFirstDate, setAutoScheduleFirstDate] = useState('');
  const [dailyQuotas, setDailyQuotas] = useState<Record<string, { count: number; quota: number }>>({});
  const [showQuotaManager, setShowQuotaManager] = useState(false);
  const [newQuotaDate, setNewQuotaDate] = useState(new Date().toISOString().split('T')[0]);
  const [newQuotaVal, setNewQuotaVal] = useState('');
  const [isAutoScheduling, setIsAutoScheduling] = useState(false);
  const [isSyncingStock, setIsSyncingStock] = useState(false);

  // ========== Group 7: 頁面欄位映射輔助函數 ==========
  // 載入可用的 Excel 欄位（從上一次上載的數據）
  const loadAvailableColumns = useCallback(async () => {
    try {
      // 優先從 editedMergedData 獲取
      if (editedMergedData && editedMergedData.length > 0) {
        const columns = Object.keys(editedMergedData[0]).filter(k => !k.startsWith('__'));
        setAvailableColumns(columns);
        return;
      }
      
      // 其次從 mergedData 獲取
      if (mergedData && mergedData.length > 0) {
        const columns = Object.keys(mergedData[0]).filter(k => !k.startsWith('__'));
        setAvailableColumns(columns);
        return;
      }
      
      // 最後從 Firestore 隨機取一個訂單
      if (records && records.length > 0) {
        const columns = Object.keys(records[0]).filter(k => !k.startsWith('__'));
        setAvailableColumns(columns);
        return;
      }
      
      alert('沒有可用的數據來源，請先上載或合併數據。');
    } catch (error) {
      console.error('載入欄位失敗:', error);
      alert('載入欄位失敗，請檢查數據來源。');
    }
  }, [editedMergedData, mergedData, records]);

  // 儲存映射配置
  const saveProfileMapping = async (mapping: Partial<ProfileMapping>) => {
    try {
      const fullMapping = {
        ...profileMapping,
        ...mapping,
        enabled: enableProfileMapping,
        updatedAt: serverTimestamp(),
        updatedBy: user?.email || user?.uid || 'unknown'
      };
      
      await setDoc(doc(db, 'settings', 'profileMapping'), fullMapping);
      setProfileMapping(fullMapping as ProfileMapping);
      setStatus({ type: 'success', message: '映射配置已儲存！' });
    } catch (error) {
      console.error('儲存映射失敗:', error);
      setStatus({ type: 'error', message: '儲存失敗，請檢查權限。' });
    }
  };

  // 重置映射配置
  const resetProfileMapping = async () => {
    if (!confirm('確定要重置所有映射為預設值嗎？')) return;
    
    const defaultMapping: ProfileMapping = {
      ...DEFAULT_MAPPING,
      updatedAt: serverTimestamp(),
      updatedBy: user?.email || user?.uid || ''
    };
    
    await saveProfileMapping(defaultMapping);
  };

  // 監聽映射配置
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'settings', 'profileMapping'), (snap) => {
      if (snap.exists()) {
        const data = snap.data() as ProfileMapping;
        setProfileMapping(data);
        setEnableProfileMapping(!!data.enabled);
      }
    });
    return () => unsub();
  }, []);

  // 當開關切換時同步到 Firebase
  useEffect(() => {
    if (profileMapping && profileMapping.enabled !== enableProfileMapping) {
      updateDoc(doc(db, 'settings', 'profileMapping'), { enabled: enableProfileMapping });
    }
  }, [enableProfileMapping, profileMapping]);
  // ========== 結束 ==========
  const [showAutoScheduleSuccess, setShowAutoScheduleSuccess] = useState<{ count: number, date: string, details?: Record<string, number> } | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const galleryUploadRef = useRef<HTMLInputElement>(null);

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        // Fetch or create user profile
        const userRef = doc(db, 'users', u.uid);
        const userSnap = await getDoc(userRef);
        
        if (userSnap.exists()) {
          setUserProfile(userSnap.data() as UserProfile);
        } else {
          // Create new pending profile
          const isPrimary = ['info@nesturehk.com', 'puiyannn0601@gmail.com'].includes((u.email || '').toLowerCase());
          const newProfile: UserProfile = {
            uid: u.uid,
            email: u.email || '',
            role: isPrimary ? 'admin' : 'user',
            status: isPrimary ? 'approved' : 'pending',
            createdAt: Timestamp.now()
          };
          await setDoc(userRef, newProfile);
          setUserProfile(newProfile);
        }
      } else {
        setUserProfile(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Out of Stock Listener
  useEffect(() => {
    if (!user || userProfile?.status !== 'approved') return;
    const unsubscribe = onSnapshot(doc(db, 'settings', 'inventory'), (doc) => {
      if (doc.exists()) {
        const data = doc.data();
        const list = data.outOfStock || [];
        // Support both old string array and new object array
        const normalizedList: OOSItem[] = list.map((item: any) => 
          typeof item === 'string' ? { name: item } : item
        );
        setOutOfStockProducts(normalizedList);
        setStockInput(normalizedList.map(i => i.name).join(', '));
        setMaxOrderItems(data.maxOrders || []);
        setGiftMappings(data.giftMappings || []);
        setProductUnitMapping(data.productUnitMapping || {});
        if (data.deliveryQuotaRules) {
          setDeliveryQuotaRules(prev => ({
            monday: 40, tuesday: 40, wednesday: 40, thursday: 40, friday: 40, saturday: 30, sunday: 0,
            ...data.deliveryQuotaRules
          }));
        }
        if (data.shipmentMethods) {
          setShipmentMethods(data.shipmentMethods);
        }
        if (data.storeList) {
          setStoreList(data.storeList);
        }
        if (data.csNames) {
          setCsNames(data.csNames);
        }
        if (data.shippingMethods) {
          setShippingMethods(data.shippingMethods);
        }
        if (data.shippingLocations) {
          setShippingLocations(data.shippingLocations);
        }
        if (data.storeLocations) {
          setStoreLocations(data.storeLocations);
        }
        if (data.shippingMethodMappings) {
          setShippingMethodMappings(data.shippingMethodMappings);
        }
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'settings/inventory');
    });

    return () => unsubscribe();
  }, [user, userProfile]);

  // Profile Mapping Listener
  useEffect(() => {
    if (!user || userProfile?.status !== 'approved') return;
    const unsubscribe = onSnapshot(doc(db, 'settings', 'profileMapping'), (docSnap) => {
      if (docSnap.exists()) {
        setProfileMapping(docSnap.data() as ProfileMapping);
      } else {
        setProfileMapping(DEFAULT_MAPPING);
      }
    }, (error) => {
      // Use the existing handleFirestoreError if available, otherwise console.error
      console.error("Error listening to profileMapping:", error);
    });
    return () => unsubscribe();
  }, [user, userProfile]);

  // Daily Quotas Listener
  useEffect(() => {
    if (!user || userProfile?.status !== 'approved') return;
    const unsubscribe = onSnapshot(
      query(collection(db, 'dailyQuotas'), orderBy('updatedAt', 'desc'), limit(60)),
      (snapshot) => {
        const quotas: Record<string, { count: number; quota: number }> = {};
        snapshot.docs.forEach(doc => {
          quotas[doc.id] = doc.data() as { count: number; quota: number };
        });
        setDailyQuotas(quotas);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'dailyQuotas');
      }
    );
    return () => unsubscribe();
  }, [user, userProfile]);

  // Problem Logs Listener
  useEffect(() => {
    if (!user || userProfile?.status !== 'approved') return;
    const unsubscribe = onSnapshot(
      query(collection(db, 'problemLogs'), orderBy('number', 'desc')),
      (snapshot) => {
        const logs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ProblemLog));
        setProblemLogs(logs);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'problemLogs');
      }
    );
    return () => unsubscribe();
  }, [user, userProfile]);

  const updateStockList = async (input: string, period?: string) => {
    setIsSyncingStock(true);
    const newNames = input.split(',').map(s => s.trim()).filter(Boolean);
    const newItems: OOSItem[] = newNames.map(name => ({ name, period }));
    
    // Merge with existing, avoiding duplicates by name
    const existingNames = outOfStockProducts.map(p => p.name);
    const filteredNewItems = newItems.filter(item => !existingNames.includes(item.name));
    const newList = [...outOfStockProducts, ...filteredNewItems];

    try {
      await setDoc(doc(db, 'settings', 'inventory'), { 
        outOfStock: newList,
        updatedAt: serverTimestamp()
      });
      setStockInput('');
      setStockPeriod('');
      setStatus({ type: 'success', message: 'Stock list updated successfully!' });
    } catch (error) {
      console.error('Error updating stock list:', error);
      handleFirestoreError(error, OperationType.UPDATE, 'settings/inventory');
    } finally {
      setIsSyncingStock(false);
    }
  };

  // === 新增部分開始：配送規則、CS、發貨方式管理 ===
  const updateDeliveryQuotaRules = async (rules: Record<string, number>) => {
    try {
      await setDoc(doc(db, 'settings', 'inventory'), { deliveryQuotaRules: rules }, { merge: true });
      setStatus({ type: 'success', message: '配送配額規則已更新！' });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/inventory');
    }
  };

  const updateShipmentMethods = async (methods: string[]) => {
    try {
      await setDoc(doc(db, 'settings', 'inventory'), { shipmentMethods: methods }, { merge: true });
      setShipmentMethods(methods);
      setStatus({ type: 'success', message: 'Shipment methods updated!' });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'settings/inventory');
    }
  };

  const updateStoreList = async (stores: string[]) => {
    try {
      await setDoc(doc(db, 'settings', 'inventory'), { storeList: stores }, { merge: true });
      setStoreList(stores);
      setStatus({ type: 'success', message: 'Store list updated!' });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'settings/inventory');
    }
  };

  const updateCsNames = async (names: string[]) => {
    try {
      await setDoc(doc(db, 'settings', 'inventory'), { csNames: names }, { merge: true });
      setStatus({ type: 'success', message: 'CS 名單已更新！' });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/inventory');
    }
  };

  const updateShippingMethodSettings = async (methods: string[], mappings: Record<string, string | null>) => {
    try {
      await setDoc(doc(db, 'settings', 'inventory'), { 
        shippingMethods: methods,
        shippingMethodMappings: mappings
      }, { merge: true });
      setStatus({ type: 'success', message: '發貨方式設定已更新！' });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/inventory');
    }
  };

  const updateStoreLocations = async (locations: string[]) => {
    try {
      await setDoc(doc(db, 'settings', 'inventory'), { 
        storeLocations: locations
      }, { merge: true });
      setStatus({ type: 'success', message: '門市清單已更新！' });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/inventory');
    }
  };
  // === 新增部分結束 ===

  const deleteFromStockList = async (itemToDelete: string) => {
    // First confirmation
    setConfirmAction({
      title: 'Remove from Stock List',
      message: `Are you sure you want to remove "${itemToDelete}" from the out-of-stock list?`,
      onConfirm: async () => {
        // Second confirmation (Double Confirm)
        setConfirmAction({
          title: 'Confirm Removal',
          message: `Are you absolutely sure you want to remove "${itemToDelete}"?`,
          onConfirm: async () => {
            const newList = outOfStockProducts.filter(item => item.name !== itemToDelete);
            try {
              await setDoc(doc(db, 'settings', 'inventory'), { 
                outOfStock: newList,
                updatedAt: serverTimestamp()
              }, { merge: true });
              setStatus({ type: 'success', message: 'Item removed from stock list.' });
              setConfirmAction(null);
            } catch (error) {
              handleFirestoreError(error, OperationType.UPDATE, 'settings/inventory');
              setStatus({ type: 'error', message: 'Failed to remove item.' });
            }
          }
        });
      }
    });
  };

  const updateMaxOrders = async (product: string, max: number) => {
    const newList = [...maxOrderItems.filter(i => i.productName !== product), { productName: product, maxOrders: max }];
    try {
      await setDoc(doc(db, 'settings', 'inventory'), { maxOrders: newList, updatedAt: serverTimestamp() }, { merge: true });
      setMaxOrderInput('');
      setStatus({ type: 'success', message: 'Max orders updated!' });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'settings/inventory');
    }
  };

  const deleteMaxOrder = async (product: string) => {
    // First confirmation
    setConfirmAction({
      title: 'Remove Max Order Limit',
      message: `Are you sure you want to remove the max order limit for "${product}"?`,
      onConfirm: async () => {
        // Second confirmation (Double Confirm)
        setConfirmAction({
          title: 'Confirm Removal',
          message: `Are you absolutely sure you want to remove the limit for "${product}"?`,
          onConfirm: async () => {
            const newList = maxOrderItems.filter(i => i.productName !== product);
            try {
              await setDoc(doc(db, 'settings', 'inventory'), { maxOrders: newList, updatedAt: serverTimestamp() }, { merge: true });
              setStatus({ type: 'success', message: 'Max order limit removed.' });
              setConfirmAction(null);
            } catch (error) {
              handleFirestoreError(error, OperationType.UPDATE, 'settings/inventory');
              setStatus({ type: 'error', message: 'Failed to remove limit.' });
            }
          }
        });
      }
    });
  };

  const updateGiftMapping = async (sku: string, name: string) => {
    const newList = [...giftMappings.filter(i => i.sku !== sku), { sku, productName: name }];
    try {
      await setDoc(doc(db, 'settings', 'inventory'), { giftMappings: newList, updatedAt: serverTimestamp() }, { merge: true });
      setGiftSkuInput('');
      setGiftNameInput('');
      setStatus({ type: 'success', message: 'Gift mapping updated!' });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'settings/inventory');
    }
  };

  const deleteGiftMapping = async (sku: string) => {
    const newList = giftMappings.filter(i => i.sku !== sku);
    try {
      await setDoc(doc(db, 'settings', 'inventory'), { giftMappings: newList, updatedAt: serverTimestamp() }, { merge: true });
      setStatus({ type: 'success', message: 'Gift mapping removed.' });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'settings/inventory');
    }
  };

  const handleAddUnitMapping = async () => {
    if (!newMappingProductName) return;
    try {
      const updatedMapping = { ...productUnitMapping, [newMappingProductName.trim()]: newMappingUnit };
      await setDoc(doc(db, 'settings', 'inventory'), { productUnitMapping: updatedMapping, updatedAt: serverTimestamp() }, { merge: true });
      setNewMappingProductName('');
      setStatus({ type: 'success', message: '產品量詞配對已更新' });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'settings/inventory');
    }
  };

  const handleDeleteUnitMapping = async (name: string) => {
    try {
      const updatedMapping = { ...productUnitMapping };
      delete updatedMapping[name];
      await setDoc(doc(db, 'settings', 'inventory'), { productUnitMapping: updatedMapping, updatedAt: serverTimestamp() }, { merge: true });
      setStatus({ type: 'success', message: '產品量詞配對已刪除' });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'settings/inventory');
    }
  };

  const runInventoryMigration = async () => {
    setIsSyncingStock(true);
    setStatus({ type: 'warning', message: '正在開始數據遷移...' });
    
    try {
      const querySnapshot = await getDocs(collection(db, 'invoices'));
      let count = 0;
      
      for (const docSnap of querySnapshot.docs) {
        const data = docSnap.data() as InvoiceData;
        const updates: any = {};
        
        // 1. Ensure all order products have units
        for (let i = 1; i <= 20; i++) {
          const name = data[`OrderProductName${i}` as keyof InvoiceData];
          const unit = data[`OrderProductUnit${i}` as keyof InvoiceData];
          if (name && !unit) {
            const productName = String(name).trim();
            updates[`OrderProductUnit${i}`] = productUnitMapping[productName] || (String(productName).includes('盒') ? '盒' : '包');
          }
        }

        // 2. Ensure all shipment products have units
        for (let sIdx = 1; sIdx <= 10; sIdx++) {
          for (let pIdx = 1; pIdx <= 20; pIdx++) {
            const name = (data as any)[`${sIdx}shipproducts${pIdx}`];
            const unit = (data as any)[`${sIdx}shipproductsunit${pIdx}`];
            if (name && !unit) {
              const trimmedName = String(name).trim();
              let foundUnit = '';
              for (let i = 1; i <= 20; i++) {
                const orderProdName = (data as any)[`OrderProductName${i}`];
                if (orderProdName && String(orderProdName).trim() === trimmedName) {
                  foundUnit = String((data as any)[`OrderProductUnit${i}`] || updates[`OrderProductUnit${i}`] || (String(trimmedName).includes('盒') ? '盒' : '包'));
                  break;
                }
              }
              if (!foundUnit) {
                foundUnit = productUnitMapping[trimmedName] || (String(trimmedName).includes('盒') ? '盒' : '包');
              }
              updates[`${sIdx}shipproductsunit${pIdx}`] = foundUnit;
            }
          }
        }
        
        // 3. Recalculate remaining
        const mergedData = { ...data, ...updates };
        const remainingUpdates = calculateRemaining(mergedData, productUnitMapping);
        Object.assign(updates, remainingUpdates);
        
        if (Object.keys(updates).length > 0) {
          await updateDoc(docSnap.ref, updates);
          count++;
        }
        
        if (count % 10 === 0) {
          setStatus({ type: 'warning', message: `已處理 ${count} 條數據...` });
        }
      }
      
      setStatus({ type: 'success', message: `數據遷移完成！共處理 ${count} 條數據。` });
    } catch (error) {
      console.error("Migration error:", error);
      setStatus({ type: 'error', message: '數據遷移失敗，請查看控制台。' });
    } finally {
      setIsSyncingStock(false);
    }
  };

   const updateAutoScheduleQuota = async (newQuota: number, dateStr?: string) => {
    if (!dateStr) return;
    try {
      await setDoc(doc(db, 'dailyQuotas', dateStr), { 
        quota: newQuota,
        updatedAt: serverTimestamp()
      }, { merge: true });
      setStatus({ type: 'success', message: `Quota for ${dateStr} updated!` });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `dailyQuotas/${dateStr}`);
    }
  };

  const getGiftName = (sku: string) => {
    const mapping = giftMappings.find(m => m.sku === sku);
    return mapping ? mapping.productName : sku;
  };

  const addProblemLog = async () => {
    if (!newProblemDesc.trim() || !user) return;
    setIsAddingProblem(true);
    try {
      const nextNum = problemLogs.length > 0 ? Math.max(...problemLogs.map(l => l.number)) + 1 : 1;
      await addDoc(collection(db, 'problemLogs'), {
        number: nextNum,
        description: newProblemDesc,
        status: 'pending',
        createdAt: serverTimestamp()
      });
      setNewProblemDesc('');
    } catch (error) {
      console.error("Error adding problem log:", error);
    } finally {
      setIsAddingProblem(false);
    }
  };

  const toggleProblemStatus = async (log: ProblemLog) => {
    if (!log.id) return;
    try {
      await updateDoc(doc(db, 'problemLogs', log.id), {
        status: log.status === 'solved' ? 'pending' : 'solved',
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      console.error("Error updating problem status:", error);
    }
  };

  const formatGiftList = (giftList: string) => {
    if (!giftList) return "";
    return giftList.replace(/\[(.*?)\]/g, (match, p1) => {
      const skus = p1.split(',').map((s: string) => s.trim());
      const names = skus.map((s: string) => `${getGiftName(s)} (${s})`);
      return `[${names.join(', ')}]`;
    });
  };

  const validateOrder = (order: InvoiceData) => {
    // Relaxed validation: ID is not required for in-memory records during flow
    // 必須有 shipTotal 或產品
    const hasProducts = Object.keys(order).some(k => k.toLowerCase().startsWith('orderproductname') && order[k as keyof InvoiceData]);
    if (!order.shipTotal && !hasProducts) return false;
    return true;
  };

  const fetchQuotaData = async (transaction: any, dateStr: string, defaultQuota: number) => {
    const quotaRef = doc(db, 'dailyQuotas', dateStr);
    const quotaDoc = await transaction.get(quotaRef);
    
    if (!quotaDoc.exists()) {
      // === 配送規則配額 ===
      const dateObj = new Date(dateStr);
      const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
      const dayName = dayNames[dateObj.getDay()];
      const ruleQuota = deliveryQuotaRules[dayName];
      const initialQuota = ruleQuota !== undefined ? ruleQuota : defaultQuota;

      return { count: 0, quota: initialQuota, isNew: true };
    }
    
    const data = quotaDoc.data();
    return { 
      count: data.count || 0, 
      quota: data.quota !== undefined ? data.quota : defaultQuota,
      isNew: false 
    };
  };

  const handleAutoSchedule = async () => {
    if (!autoScheduleFirstDate) {
      setStatus({ type: 'error', message: 'Please select a first delivery date.' });
      return;
    }

    setIsAutoScheduling(true);
    setStatus({ type: 'warning', message: 'Auto-scheduling in progress...' });
    
    try {
      // 1. Filter target records (unscheduled)
      const filterTarget = (r: any) => !getFirstShipmentDate(r);
      
      const getQuotaForDate = (date: Date): number => {
        const dayOfWeek = date.getDay(); // 0 = Sunday, 1 = Monday, ...
        const dayMap: Record<number, string> = {
          0: 'sunday', 1: 'monday', 2: 'tuesday', 3: 'wednesday', 4: 'thursday', 5: 'friday', 6: 'saturday'
        };
        const dayName = dayMap[dayOfWeek];
        return deliveryQuotaRules[dayName] !== undefined ? deliveryQuotaRules[dayName] : 40;
      };

      // Priority: 1. Edited Merged Data 2. Merged Data 3. Last Uploaded 4. Global Records
      let sourceList = editedMergedData;
      let targetRecords = editedMergedData.filter(filterTarget);
      
      if (targetRecords.length === 0) {
        sourceList = mergedData;
        targetRecords = mergedData.filter(filterTarget);
      }
      
      if (targetRecords.length === 0) {
        sourceList = lastUploadedRecords;
        targetRecords = lastUploadedRecords.filter(filterTarget);
      }
      
      if (targetRecords.length === 0) {
        sourceList = records;
        targetRecords = records.filter(filterTarget);
      }

      if (targetRecords.length === 0) {
        setStatus({ type: 'warning', message: 'No unscheduled records found.' });
        setIsAutoScheduling(false);
        return;
      }

      // Deduplicate target records by stable ID to prevent processing same record twice
      const uniqueTargetMap = new Map();
      targetRecords.forEach(r => {
        const key = getStableRecordKey(r);
        if (!uniqueTargetMap.has(key)) uniqueTargetMap.set(key, r);
      });
      const uniqueTargetRecords = Array.from(uniqueTargetMap.values());

      // Sort by creation time
      const sortedRecords = [...uniqueTargetRecords].sort((a, b) => {
        const timeA = a.createdAt?.toMillis?.() || 0;
        const timeB = b.createdAt?.toMillis?.() || 0;
        return timeA - timeB;
      });

      let totalScheduled = 0;
      const scheduledResults: { recordId: string; dates: string[]; updatedData: any }[] = [];
      const finalQuotaCounts: Record<string, number> = {};

      // Process in small chunks to avoid transaction limits
      const CHUNK_SIZE = 5; 
      for (let i = 0; i < sortedRecords.length; i += CHUNK_SIZE) {
        const chunk = sortedRecords.slice(i, i + CHUNK_SIZE);
        
        try {
          const chunkResults = await runTransaction(db, async (transaction) => {
            const quotaUpdates = new Map<string, { count: number, quota: number, isNew: boolean }>();
            const invoiceUpdates = new Map<string, any>();
            const currentChunkResults: any[] = [];

            const getQuotaInfo = async (dateStr: string) => {
              if (quotaUpdates.has(dateStr)) {
                const data = quotaUpdates.get(dateStr)!;
                return { count: data.count, quota: data.quota };
              }
              
              const currentQuota = getQuotaForDate(new Date(dateStr));
              const data = await fetchQuotaData(transaction, dateStr, currentQuota);
              
              quotaUpdates.set(dateStr, { count: data.count, quota: data.quota, isNew: data.isNew });
              return { count: data.count, quota: data.quota };
            };

            for (const record of chunk) {
              if (!validateOrder(record)) continue;

              const datesToSchedule = [];
              let currentSearchDate = new Date(autoScheduleFirstDate);
              const numShipments = Math.max(1, record.shipTotal || 1);
              
              for (let s = 0; s < numShipments; s++) {
                let dateStr = currentSearchDate.toISOString().split('T')[0];
                let info = await getQuotaInfo(dateStr);
                
                // 若配額為 0 (停止發貨) 或已滿，則尋找下一天
                let attempts = 0;
                while ((info.quota <= 0 || info.count >= info.quota) && attempts < 60) {
                  currentSearchDate.setDate(currentSearchDate.getDate() + 1);
                  dateStr = currentSearchDate.toISOString().split('T')[0];
                  info = await getQuotaInfo(dateStr);
                  attempts++;
                }
                
                datesToSchedule.push(dateStr);
                // Update local count in map
                const currentData = quotaUpdates.get(dateStr)!;
                quotaUpdates.set(dateStr, { ...currentData, count: currentData.count + 1 });
                currentSearchDate.setDate(currentSearchDate.getDate() + 1);
              }

              // Apply existing business logic
              const isSF = Object.values(record).some(val => 
                typeof val === 'string' && (val.toUpperCase().includes("順豐") || val.toUpperCase().includes("SF"))
              );
              
              const firstDate = datesToSchedule[0] || '';
              const scheduleUpdates: any = applyFirstShipmentDate({}, firstDate);
              
              for (let j = 1; j <= 10; j++) {
                if (datesToSchedule[j-1]) {
                  const d = datesToSchedule[j-1];
                  const m = isSF ? "SF" : "Store";
                  
                  scheduleUpdates[`shipDate${j}`] = d;
                  scheduleUpdates[`shipMethod${j}`] = m;
                  scheduleUpdates[`ShipDate${j}`] = d;
                  scheduleUpdates[`ShipMethod${j}`] = m;
                  scheduleUpdates[`shipdate${j}`] = d;
                  scheduleUpdates[`shipmethod${j}`] = m;
                  scheduleUpdates[`status${j}`] = 'pending';
                }
              }

              const updated = calculateShipRemaining({
                ...record,
                ...scheduleUpdates
              });
              const { id: _, ...dataToSave } = updated;
              
              // Clean undefined values
              const cleanData: any = {};
              Object.keys(dataToSave).forEach(key => {
                if ((dataToSave as any)[key] !== undefined) {
                  cleanData[key] = (dataToSave as any)[key];
                }
              });
              
              if (record.id) {
                invoiceUpdates.set(record.id, cleanData);
              }
              
              currentChunkResults.push({ 
                recordId: getStableRecordKey(record), 
                dates: datesToSchedule,
                updatedData: updated
              });
            }

            // Perform all writes at the end of the transaction
            for (const [dateStr, data] of quotaUpdates.entries()) {
              const quotaRef = doc(db, 'dailyQuotas', dateStr);
              if (data.isNew) {
                transaction.set(quotaRef, { 
                  count: data.count, 
                  quota: data.quota, 
                  updatedAt: serverTimestamp() 
                });
              } else {
                transaction.update(quotaRef, { 
                  count: data.count, 
                  updatedAt: serverTimestamp() 
                });
              }
              finalQuotaCounts[dateStr] = data.count;
            }
            for (const [id, data] of invoiceUpdates.entries()) {
              transaction.update(doc(db, 'invoices', id), data);
            }

            return currentChunkResults;
          });

          if (chunkResults && chunkResults.length > 0) {
            scheduledResults.push(...chunkResults);
            totalScheduled += chunkResults.length;
          }
        } catch (chunkError) {
          console.error("Chunk processing error:", chunkError);
          // Continue to next chunk if one fails, or handle as needed
        }
      }

      if (totalScheduled === 0) {
        throw new Error('自動排程未產生任何結果。請確認訂單是否已全部排程，或檢查分組欄位（如 groupingFields）是否完整。');
      }

      await logAction('Auto Schedule Complete', `Successfully scheduled ${totalScheduled} orders.`, 'info');
      
      // Calculate summary of scheduled counts per date
      const scheduledSummary: Record<string, number> = {};
      
      console.log('After scheduling, first 3 orders:', scheduledResults.slice(0, 3).map(res => ({ 
        id: res.updatedData.orderid || res.updatedData.orderId, 
        date: getFirstShipmentDate(res.updatedData),
        uiKey: res.updatedData._uiKey
      })));
      
      setShowAutoScheduleSuccess({ 
        count: totalScheduled, 
        date: autoScheduleFirstDate,
        details: finalQuotaCounts
      });

      // Update local states to reflect scheduled dates
      if (scheduledResults.length > 0) {
        const updateListFunc = (list: any[]) => {
          if (!list || list.length === 0) return [];
          const resultMap = new Map(scheduledResults.map(res => [res.recordId, res.updatedData]));
          return list.map(item => {
            const key = getStableRecordKey(item);
            if (resultMap.has(key)) {
              return { ...item, ...resultMap.get(key) };
            }
            return item;
          });
        };

        // Calculate next states
        const nextEditedMergedData = updateListFunc(editedMergedData);
        const nextMergedData = updateListFunc(mergedData);
        const nextRecords = updateListFunc(records);
        const nextLastUploadedRecords = updateListFunc(lastUploadedRecords);

        // Update all local states
        setEditedMergedData(nextEditedMergedData);
        setMergedData(nextMergedData);
        setRecords(nextRecords);
        if (lastUploadedRecords.length > 0) {
          setLastUploadedRecords(nextLastUploadedRecords);
        }
        
        // Persist the updated state to Firestore flowStates with explicit overrides
        // to avoid reading stale state from closure
        saveFlowState({
          editedMergedData: nextEditedMergedData,
          mergedData: nextMergedData,
          currentStep: 2 // We are still in step 2
        });
      }

      setStatus({ type: 'success', message: `Successfully scheduled ${totalScheduled} orders!` });
      
    } catch (error) {
      console.error("Auto-schedule error:", error);
      setStatus({ type: 'error', message: 'Auto-schedule failed. Possible quota conflict or network issue.' });
    } finally {
      setIsAutoScheduling(false);
    }
  };

  const handleSyncToMonitor = async () => {
    if (editedMergedData.length === 0) return;
    
    setIsSyncing(true);
    try {
      const batch = writeBatch(db);
      const monitorQueueRef = collection(db, 'monitorQueue');
      
      // Filter orders that are pending and have first shipment date
      const ordersToMonitor = editedMergedData.filter(order => 
        order.status === 'pending' && getFirstShipmentDate(order)
      );

      if (ordersToMonitor.length === 0) {
        setStatus({ type: 'warning', message: '沒有符合條件的訂單（需為 pending 且有發貨日期）可同步到 Monitor' });
        setIsSyncing(false);
        return;
      }

      for (const order of ordersToMonitor) {
        // 1. Update/Create in invoices
        const orderRef = doc(db, 'invoices', order.id || doc(collection(db, 'invoices')).id);
        const orderData = {
          ...order,
          status: 'pending',
          updatedAt: serverTimestamp(),
          syncedToMonitorAt: serverTimestamp()
        };
        batch.set(orderRef, orderData, { merge: true });

        // 2. Add to monitorQueue
        const queueRef = doc(monitorQueueRef, order.id || order.orderId);
        batch.set(queueRef, {
          orderId: order.orderId,
          invoiceId: order.id,
          addedAt: serverTimestamp(),
          status: 'pending'
        });
      }

      await batch.commit();
      setStatus({ type: 'success', message: `成功同步 ${ordersToMonitor.length} 筆訂單到 Monitor` });
      setView('monitor');
    } catch (error) {
      console.error("Sync to Monitor error:", error);
      setStatus({ type: 'error', message: '同步到 Monitor 失敗' });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSyncToDatabase = async () => {
    if (!user) {
      setStatus({ type: 'error', message: 'Please log in to sync data.' });
      return;
    }
    
    if (editedMergedData.length === 0) {
      setStatus({ type: 'warning', message: 'No data to sync.' });
      return;
    }

    setIsSyncing(true);
    setStatus({ type: 'warning', message: 'Syncing to database...' });
    
    try {
      const uploadId = `sync-${Date.now()}`;
      const newData = [...editedMergedData];
      let successCount = 0;
      
      // Process in batches of 500 (Firestore limit)
      for (let i = 0; i < newData.length; i += 500) {
        const batch = writeBatch(db);
        const chunk = newData.slice(i, i + 500);
        
        for (let j = 0; j < chunk.length; j++) {
          const row = chunk[j];
          const rowIndex = i + j;
          
          // Ensure uploadId exists
          const rowWithUploadId = { ...row, uploadId: row.uploadId || uploadId };
          
          // Use normalizeToInvoiceData to ensure all fields are correctly mapped
          const normalized = normalizeToInvoiceData(rowWithUploadId, user.uid, profileMapping);
          
          // Clean up internal fields before saving
          const { id, ...dataToSave } = normalized;
          
          // Remove undefined values which Firestore doesn't support
          Object.keys(dataToSave).forEach(key => {
            if ((dataToSave as any)[key] === undefined) {
              delete (dataToSave as any)[key];
            }
          });

          if (id) {
            const docRef = doc(db, 'invoices', id);
            batch.update(docRef, dataToSave);
          } else {
            const newDocRef = doc(collection(db, 'invoices'));
            batch.set(newDocRef, dataToSave);
            newData[rowIndex].id = newDocRef.id; // Update local state with new ID
          }
          successCount++;
        }
        
        await batch.commit();
      }
      
      setEditedMergedData(newData);
      setStatus({ type: 'success', message: `Successfully synced ${successCount} records to database!` });
      
      // Clear flow state after successful sync
      await completeFlow();
    } catch (err: any) {
      console.error('Error syncing to database:', err);
      // Provide more detailed error message if available
      const errorMessage = err?.message || 'Failed to sync data to database.';
      setStatus({ type: 'error', message: `Sync Failed: ${errorMessage}` });
    } finally {
      setIsSyncing(false);
    }
  };

  const checkIsOOS = (productName: string, targetDate?: string) => {
    if (!productName) return false;
    
    // Strip index prefix if present (e.g., "1. Product Name" -> "Product Name")
    const cleanName = productName.replace(/^\d+\.\s+/, '').trim();
    
    return outOfStockProducts.some(oos => {
      // Use exact match or includes for flexibility, but cleanName is better
      const isNameMatch = cleanName.includes(oos.name) || oos.name.includes(cleanName);
      if (!isNameMatch) return false;
      if (!oos.period) return true;
      
      // Ensure we have a valid date for comparison
      // If targetDate is empty string or invalid, use today
      let compareDate = targetDate;
      if (!compareDate || compareDate.trim() === "") {
        compareDate = new Date().toISOString().split('T')[0];
      }
      
      // OOS if the date we are checking is ON OR BEFORE the "Valid Until" date
      return compareDate <= oos.period;
    });
  };

  // Profile Listener (to catch status changes)
  useEffect(() => {
    if (!user) return;
    const unsubscribe = onSnapshot(doc(db, 'users', user.uid), (doc) => {
      if (doc.exists()) {
        setUserProfile(doc.data() as UserProfile);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
    });
    return () => unsubscribe();
  }, [user]);

  // Admin: All Users Listener
  useEffect(() => {
    if (userProfile?.role !== 'admin') return;
    const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setAllUsers(snapshot.docs.map(doc => doc.data() as UserProfile));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'users');
    });
    return () => unsubscribe();
  }, [userProfile]);

  // Firestore Listener for Invoices
  useEffect(() => {
    if (!user || userProfile?.status !== 'approved') return;

    const isAdmin = userProfile.role === 'admin' || 
                    ['info@nesturehk.com', 'puiyannn0601@gmail.com'].includes((user.email || '').toLowerCase());

    const q = query(collection(db, 'invoices'), orderBy('createdAt', 'desc'), limit(recordsLimit));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({
        ...doc.data(),
        id: doc.id
      })) as InvoiceData[];
      setRecords(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'invoices');
    });

    return () => unsubscribe();
  }, [user, userProfile, recordsLimit]);

  // Firestore Listener for Upload History
  useEffect(() => {
    if (!user || userProfile?.status !== 'approved') return;

    const q = query(collection(db, 'uploadHistory'), orderBy('timestamp', 'desc'), limit(50));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({
        ...doc.data(),
        id: doc.id
      })) as UploadHistory[];
      setUploadHistory(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'uploadHistory');
    });

    return () => unsubscribe();
  }, [user, userProfile]);

  // Firestore Listener for Memos
  useEffect(() => {
    if (!user || userProfile?.status !== 'approved') return;

    const q = query(collection(db, 'memos'), orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({
        ...doc.data(),
        id: doc.id
      })) as Memo[];
      setMemos(data);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'memos');
    });

    return () => unsubscribe();
  }, [user, userProfile]);

  const handleLogin = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error("Login error:", error);
    }
  };

  const fixUploadHistory = async () => {
    setStatus({ type: 'warning', message: '正在修復上載歷史數據...' });
    try {
      const snapshot = await getDocs(collection(db, 'uploadHistory'));
      let fixedCount = 0;
      
      for (const d of snapshot.docs) {
        const data = d.data();
        // 如果 successCount 為 0 或不存在，嘗試從關聯的訂單重新計算
        if ((!data.successCount || data.successCount === 0) && data.uploadId) {
          const ordersQuery = query(collection(db, 'invoices'), where('uploadId', '==', data.uploadId));
          const ordersSnap = await getDocs(ordersQuery);
          const realCount = ordersSnap.size;
          
          if (realCount > 0) {
            await updateDoc(d.ref, { successCount: realCount });
            fixedCount++;
          } else if (data.fileCount > 0 && data.channel === 'merger') {
            // 對於合併數據，fileCount 通常等於記錄數
            await updateDoc(d.ref, { successCount: data.fileCount });
            fixedCount++;
          }
        }
      }
      setStatus({ type: 'success', message: `修復完成！共更新 ${fixedCount} 筆上載記錄。` });
    } catch (err) {
      console.error('Failed to fix upload history:', err);
      setStatus({ type: 'error', message: '修復失敗，請查看控制台。' });
    }
  };

  const handleSaveMappingAndFix = async (newMapping: any) => {
    if (!user) return;
    setIsSavingProfile(true);
    try {
      const mappingData = {
        ...newMapping,
        enabled: true,
        updatedAt: serverTimestamp(),
        updatedBy: user.email || 'unknown'
      };
      
      await setDoc(doc(db, 'settings', 'profileMapping'), mappingData);
      setProfileMapping(mappingData);
      
      setStatus({ type: 'success', message: '欄位映射配置已儲存' });
    } catch (error) {
      console.error('Error saving mapping:', error);
      setStatus({ type: 'error', message: '儲存映射失敗' });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleRepairWithMapping = async (mapping: any) => {
    if (!user) return;
    if (!window.confirm('確定要根據目前的映射規則重新處理所有訂單數據嗎？這將從原始數據 (_raw) 中提取欄位。')) return;
    
    setIsRepairingMapping(true);
    try {
      const q = query(collection(db, 'invoices'), limit(1000));
      const snap = await getDocs(q);
      const batch = writeBatch(db);
      let count = 0;
      
      snap.forEach(docSnap => {
        const data = docSnap.data();
        const rawData = data._raw || data;
        if (rawData) {
          const normalized = normalizeToInvoiceData(rawData, user.uid, mapping);
          const { id: _, createdAt: __, ...updates } = normalized;
          batch.update(docSnap.ref, updates);
          count++;
        }
      });
      
      if (count > 0) {
        await batch.commit();
        await refreshRecords();
        alert(`成功修復了 ${count} 筆訂單數據！`);
      } else {
        alert('沒有需要修復的數據。');
      }
    } catch (error) {
      console.error('Batch fix failed:', error);
      alert('批次修復失敗');
    } finally {
      setIsRepairingMapping(false);
    }
  };

  const getAvailableColumnsForMapping = (): string[] => {
    const allKeys = new Set<string>();
    
    if (mergedData && mergedData.length > 0) {
      Object.keys(mergedData[0]).forEach(k => allKeys.add(k));
    }
    
    if (records && records.length > 0) {
      records.slice(0, 10).forEach(r => {
        if (r._raw) {
          Object.keys(r._raw).forEach(k => allKeys.add(k));
        }
        Object.keys(r).forEach(k => {
          if (!k.startsWith('__') && k !== 'id' && k !== '_raw') {
            allKeys.add(k);
          }
        });
      });
    }
    
    return Array.from(allKeys).sort();
  };

  const handleLogout = () => signOut(auth);

  const mapProductName = (name: string) => {
    if (!name) return '';
    if (name.includes('白')) return '必白飲';
    if (name.includes('黃')) return '豐胸';
    if (name.includes('紫')) return '逆齡飲';
    if (name.includes('黑')) return '生髮飲';
    if (name.includes('紅')) return '暖宮飲';
    return name;
  };

  // Helper for timeouts
  const withTimeout = <T,>(promise: Promise<T>, timeoutMs: number, errorMessage: string): Promise<T> => {
    let timeoutId: any;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => reject(new Error(errorMessage)), timeoutMs);
    });

    return Promise.race([promise, timeoutPromise]).finally(() => {
      clearTimeout(timeoutId);
    });
  };

  const compressImage = (file: File, maxWidth = 1200, quality = 0.7): Promise<{ blob: Blob, base64: string }> => {
    return new Promise((resolve, reject) => {
      console.log("Starting image compression for:", file.name);
      
      // Safety timeout - 30 seconds
      const timeout = setTimeout(() => {
        console.error("Compression timed out for:", file.name);
        reject(new Error("Image compression timed out. Please try a smaller file or a different format."));
      }, 30000);

      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          console.log("Image loaded for compression, original size:", img.width, "x", img.height);
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;

          if (width > maxWidth) {
            height = (maxWidth / width) * height;
            width = maxWidth;
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            clearTimeout(timeout);
            reject(new Error("Could not get canvas context"));
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);

          // Get base64 for vision model
          const base64 = canvas.toDataURL('image/jpeg', quality);
          const base64Data = base64.split(',')[1];
          
          // Get Blob for Firebase Storage using toBlob (more reliable than fetch)
          canvas.toBlob((blob) => {
            clearTimeout(timeout);
            if (!blob) {
              console.error("Canvas toBlob failed");
              reject(new Error("Canvas toBlob failed"));
              return;
            }
            console.log("Compression complete, new size:", width, "x", height, "blob size:", blob.size);
            resolve({ blob, base64: base64Data });
          }, 'image/jpeg', quality);
        };
        img.onerror = (err) => {
          clearTimeout(timeout);
          console.error("Image load error:", err);
          reject(new Error("Failed to load image for compression."));
        };
      };
      reader.onerror = (err) => {
        clearTimeout(timeout);
        console.error("FileReader error:", err);
        reject(new Error("Failed to read file."));
      };
    });
  };

  const processImage = async (file: File, isBatch = false, channel: 'website' | 'offline' = 'website', onProgress?: (status: string) => void, uploadId?: string) => {
    // 原始获取逻辑（保留但注释掉，以备后用）


  // Use n1n.ai API key stored in localStorage or env. Do not hardcode keys.
  const n1nKey = loadApiKey?.() || localStorage.getItem('manual_n1n_api_key') || (import.meta as any).env?.VITE_N1N_API_KEY || (process.env as any).N1N_API_KEY || '';

  if (!n1nKey) {
    throw new Error('n1n.ai API key is missing. Please set it in the Settings menu.');
  }
    if (!user) throw new Error('User not authenticated');
    console.log("Processing file:", file.name, "Type:", file.type, "Batch mode:", isBatch);
    if (!isBatch) {
      setProcessing(true);
      setStatus(null);
      setLastUploadedRecords([]);
    }

    try {
      // Handle different file types
      let compressedBlob: Blob;
      let base64Data: string;
      let mimeType = file.type;

      if (file.type === 'application/pdf') {
        if (onProgress) onProgress('Reading PDF...');
        compressedBlob = file;
        const reader = new FileReader();
        base64Data = await new Promise((resolve, reject) => {
          reader.onload = () => resolve((reader.result as string).split(',')[1]);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      } else {
        // Compress image before processing to speed up upload and AI extraction
        if (onProgress) onProgress('Compressing...');
        const compressed = await compressImage(file);
        compressedBlob = compressed.blob;
        base64Data = compressed.base64;
        mimeType = 'image/jpeg'; // compressImage always returns jpeg
      }

      console.log(`File ready for ${file.name}, size: ${Math.round(compressedBlob.size / 1024)}KB`);
      
      // --- Parallel Task: Upload to Storage AND Call AI (n1n.ai) ---
      
      // 1. Storage Upload Task (via Proxy)
      const storageTask = (async () => {
        try {
          console.log(`Starting upload for ${file.name}, size: ${compressedBlob.size} bytes`);
          
          // Convert Blob to Uint8Array for maximum compatibility
          const arrayBuffer = await compressedBlob.arrayBuffer();
          const uint8Array = new Uint8Array(arrayBuffer);

          const storagePath = `invoices/${user.uid}/${Date.now()}_${file.name}`;
          
          console.log(`Triggering proxy upload for ${file.name} via /api/upload...`);
          
          const formData = new FormData();
          formData.append('file', new Blob([uint8Array], { type: mimeType }), file.name);
          formData.append('path', storagePath);

          const uploadResponse = await withTimeout(
            fetch('/api/upload', {
              method: 'POST',
              body: formData,
            }),
            600000,
            `Proxy upload timed out for ${file.name}`
          );

          const responseText = await uploadResponse.text();
          const contentType = uploadResponse.headers.get('content-type') || '';
          
          if (!uploadResponse.ok || contentType.includes('text/html') || responseText.trim().startsWith('<!doctype html>')) {
            let errorMsg = `Proxy upload failed: ${uploadResponse.status}`;
            if (responseText.includes('Cookie check') || responseText.includes('Authenticate in new window')) {
              errorMsg = "Your browser is blocking a required security cookie. Please click the 'Authenticate' button in the AI Studio preview or open the app in a new tab to continue.";
            } else {
              try {
                const errorData = JSON.parse(responseText);
                errorMsg += ` ${errorData.details || errorData.error || JSON.stringify(errorData)}`;
              } catch (e) {
                errorMsg += ` ${responseText.substring(0, 500)}${responseText.length > 500 ? '...' : ''}`;
              }
            }
            throw new Error(errorMsg);
          }

          const data = JSON.parse(responseText);
          return data.url as string;
        } catch (storageError: any) {
          console.error(`Storage upload error for ${file.name}:`, storageError);
          throw storageError;
        }
      })();

      // 2. AI Extraction Task via n1n.ai (Frontend)
      const aiTask = (async () => {
        try {
          console.log(`Starting AI extraction via n1n.ai for ${file.name}...`);
          // API keys and provider selection are handled by `generateAIContent`.
          
          const prompt = `
You are an expert invoice data extractor. Extract the following information from the provided invoice ${file.type === 'application/pdf' ? 'PDF' : 'image'} and return a valid JSON object. Follow the rules strictly.

Fields to extract:
1. name: Customer's full name. Look for "收貨人", "Customer Name", "Bill To", "Sold to".
2. phone: Customer's phone number.
3. orderId: The Order ID.
4. orderDate: The date of the order (YYYY-MM-DD).
5. address: Extract the "Shipping Address".
6. description: Extract any additional notes, descriptions, or special instructions.
7. orderProductName1, orderProductQTY1, orderProductSKU1, orderProductPartNo1: First product name, quantity, SKU, and Part No.
8. orderProductName2, orderProductQTY2, orderProductSKU2, orderProductPartNo2: Second product name, quantity, SKU, and Part No.
9. orderProductName3, orderProductQTY3, orderProductSKU3, orderProductPartNo3: Third product name, quantity, SKU, and Part No.
10. orderProductName4, orderProductQTY4, orderProductSKU4, orderProductPartNo4: Fourth product name, quantity, SKU, and Part No.
11. orderProductName5, orderProductQTY5, orderProductSKU5, orderProductPartNo5: Fifth product name, quantity, SKU, and Part No.
12. giftList: Any items labeled as "贈品", "Gift", or "Free Gift". Include "Part No" if available for each gift.
13. orderProductSKU1-5, orderProductPartNo1-5: Extract SKU and Part No for each product.

Rules:
- If a field is not found, return empty string "".
- SKU and Part No are often found near the product name or in a separate column.
- For giftList, return a comma-separated string of unique gifts.
- Do not use "unknown" or "null" as values.
- Return only the JSON object, no other text.
`;

          let response;
          let retries = 0;
          const maxRetries = 5;
          
          while (retries <= maxRetries) {
            try {
              response = await generateAIContent({
                model: "gpt-4o-mini",
                contents: [{
                  parts: [
                    { text: prompt },
                    {
                      inlineData: {
                        mimeType: mimeType,
                        data: base64Data
                      }
                    }
                  ]
                }]
              });
              break; // Success, exit loop
            } catch (err: any) {
              const errorMsg = err instanceof Error ? err.message : JSON.stringify(err);
              const isQuotaError = errorMsg.toLowerCase().includes('429') || 
                                 errorMsg.toLowerCase().includes('resource_exhausted') || 
                                 errorMsg.toLowerCase().includes('quota');
              
              if (isQuotaError && retries < maxRetries) {
                retries++;
                // Exponential backoff with jitter
                const delay = (Math.pow(2, retries) * 1000) + (Math.random() * 1000);
                console.warn(`n1n.ai API rate limit for ${file.name}. Retrying in ${Math.round(delay)}ms... (Attempt ${retries}/${maxRetries})`);
                if (onProgress) onProgress(`Quota reached, retrying in ${Math.round(delay/1000)}s...`);
                await new Promise(resolve => setTimeout(resolve, delay));
              } else {
                throw err; // Not a quota error or max retries reached
              }
            }
          }

          if (!response) throw new Error("Failed to get response from n1n.ai API after retries.");

          const text = response.text;
          console.log(`n1n.ai raw response for ${file.name}:`, text);

          // Try to extract JSON from the response (it might be wrapped in markdown)
          const jsonMatch = text.match(/```json\n([\s\S]*?)\n```/) || text.match(/{[\s\S]*}/);
          const jsonStr = jsonMatch ? jsonMatch[1] || jsonMatch[0] : text;
          const extractedData = JSON.parse(jsonStr);
          console.log(`✅ Parsed extraction for ${file.name}:`, extractedData);
          return extractedData;
        } catch (aiError: any) {
          console.error(`n1n.ai extraction error for ${file.name}:`, aiError);
          throw aiError;
        }
      })();

      // Wait for both tasks in parallel
      if (onProgress) onProgress('Uploading & Extracting...');
      const [invoiceUrl, result] = await Promise.all([storageTask, aiTask]);
      
      if (!invoiceUrl || !result) {
        throw new Error("Failed to process invoice data correctly.");
      }

      if (onProgress) onProgress('Mapping Data...');

      // Post-process product names based on mapping rules
      const mapProductName = (name: string) => {
        if (!name) return name;
        let mapped = name;
        mapped = mapped.replace(/白/g, "必白飲");
        mapped = mapped.replace(/黃/g, "豐胸");
        mapped = mapped.replace(/紫/g, "逆齡飲");
        mapped = mapped.replace(/黑/g, "生髮飲");
        mapped = mapped.replace(/紅/g, "暖宮飲");
        return mapped;
      };

      // Quantity transformation logic: "7包" = 1盒, "14包" = 2盒, etc.
      const transformQuantity = (name: string, currentQty: string) => {
        if (!name) return currentQty;
        if (name.includes("7包")) return "1盒";
        if (name.includes("14包")) return "2盒";
        if (name.includes("21包")) return "3盒";
        if (name.includes("28包")) return "4盒";
        return currentQty;
      };

      // Categorize gift items
      const giftKeywords = ["滿額贈禮物", "禮物", "贈品"];
      let extraGifts = [];
      
      for (let i = 1; i <= 5; i++) {
        const nameKey = i === 5 ? 'orderProductName5' : `orderProductName${i}`;
        const qtyKey = `orderProductQTY${i}`;
        let name = result[nameKey] || "";
        let qty = result[qtyKey] || "";
        
        if (name) {
          name = mapProductName(name);
          qty = transformQuantity(name, qty);
          
          // Check if it's a gift
          if (giftKeywords.some(kw => name.includes(kw))) {
            extraGifts.push(`${name} x ${qty}`);
            result[nameKey] = "";
            result[qtyKey] = "";
          } else {
            result[nameKey] = name;
            result[qtyKey] = qty;
          }
        }
      }

      if (extraGifts.length > 0) {
        const currentGifts = result.giftList || "";
        result.giftList = currentGifts ? `${currentGifts}, ${extraGifts.join(', ')}` : extraGifts.join(', ');
      }
      
      // Fallback for orderDate if missing
      const today = new Date().toISOString().split('T')[0];
      
      // Calculate orderTime: count unique orderIds for this name+phone
      const customerPhone = cleanPhone(result.phone || "", result.countryCode || "");
      const customerName = result.name || "Unknown Customer";
      const customerOrders = records.filter(r => {
        const rPhone = cleanPhone(r.phone || r.Phone || "", r.countryCode || r.CountryCode || "");
        return rPhone === customerPhone;
      });
      const uniqueOrderIds = new Set(customerOrders.map(r => r.orderid || r.orderId));
      uniqueOrderIds.add(result.orderId || `TEMP-${Date.now()}`);
      const orderTime = uniqueOrderIds.size;

      // Check for duplicates
      if (onProgress) onProgress('Checking Duplicates...');
      const isExistingDuplicate = isDuplicateOrder({ orderid: result.orderId, phone: customerPhone }, records);
      
      const rawData = {
        ...result,
        orderId: result.orderId || `TEMP-${Date.now()}`,
        phone: customerPhone,
        orderTime: orderTime,
        uploadId: uploadId
      };

      const invoiceRecord = calculateShipRemaining(normalizeToInvoiceData(rawData, user.uid, null, channel === 'website' ? 'online' : 'offline'));
      
      // Override some fields if needed
      invoiceRecord.invoiceUrl = invoiceUrl;
      invoiceRecord.isDuplicate = isExistingDuplicate;
      if (isExistingDuplicate) (invoiceRecord as any).duplicateType = 'existing';

      if (!isBatch && !isExistingDuplicate) {
        try {
          if (onProgress) onProgress('Saving...');
          console.log("Saving to Firestore...");
          const docRef = await withTimeout(
            addDoc(collection(db, 'invoices'), invoiceRecord),
            120000,
            "Firestore save timed out (120s)"
          );
          const savedRecord = { ...invoiceRecord, id: docRef.id };
          await logAction('Image Processing', `Successfully processed invoice for ${invoiceRecord.name} (Order ID: ${invoiceRecord.orderId}).`, 'info');
          setStatus({ type: 'success', message: 'Invoice processed and saved successfully!' });
          setLastUploadedRecords([savedRecord]);
          return savedRecord;
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, 'invoices');
        }
      } else if (!isBatch && isExistingDuplicate) {
        setStatus({ type: 'error', message: `Duplicate detected: Order ${result.orderId} for ${result.name} already exists. This invoice was uploaded twice and will only be counted once.` });
      }

      return invoiceRecord;
    } catch (error) {
      console.error("Processing error:", error);
      const errorStr = error instanceof Error ? error.message : String(error);
      let errorMessage = `Failed to process invoice: ${errorStr}`;
      
      if (errorStr.toLowerCase().includes('api key not valid') || errorStr.toLowerCase().includes('invalid api key')) {
        errorMessage = 'The n1n.ai API key is invalid. Please go to Settings (⚙️) > Secrets and update your n1n.ai API key';
      } else if (errorStr.includes('leaked')) {
        errorMessage = 'Your n1n.ai API key is invalid or has been disabled. Please update your API key in the Settings menu.';
      } else if (errorStr.includes('quota') || errorStr.includes('429')) {
        errorMessage = 'n1n.ai API rate limit reached. Please wait a moment or try a smaller batch.';
      } else if (errorStr.toLowerCase().includes('timed out') || errorStr.toLowerCase().includes('timeout')) {
        errorMessage = 'The process timed out. This usually happens with very large images or slow internet. We will try to continue with the next file.';
      }

      if (!isBatch) setStatus({ type: 'error', message: errorMessage });
      throw new Error(errorMessage); // Throw the clean message
    } finally {
      if (!isBatch) setProcessing(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const fileList = Array.from(files) as File[];
    if (fileList.length > 100) {
      setStatus({ type: 'error', message: 'Maximum 100 invoices can be uploaded at once.' });
      if (e.target) e.target.value = ''; // Reset input
      return;
    }

    setShowChannelSelector({ files: fileList });
    if (e.target) e.target.value = ''; // Reset input
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedRecord) return;

    setProcessing(true);
    setStatus({ type: 'warning', message: 'Uploading invoice...' });

    try {
      console.log("Starting gallery upload for file:", file.name);
      // 1. Compress
      const compressed = await compressImage(file);
      const compressedBlob = compressed.blob;
      console.log("Image compressed, size:", compressedBlob.size);

      // 2. Upload via Proxy
      const storagePath = `invoices/${user?.uid}/${Date.now()}_${file.name}`;
      const formData = new FormData();
      formData.append('file', compressedBlob, file.name);
      formData.append('path', storagePath);

      console.log("Fetching /api/upload...");
      const uploadResponse = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      }).catch(err => {
        console.error("Fetch error detail:", err);
        throw new Error(`Network error: ${err.message}`);
      });

      if (!uploadResponse.ok) {
        const errorText = await uploadResponse.text();
        console.error("Upload response not OK:", uploadResponse.status, errorText);
        throw new Error(`Upload failed: ${uploadResponse.status} ${errorText}`);
      }

      const data = await uploadResponse.json();
      const invoiceUrl = data.url;
      console.log("Upload successful, URL:", invoiceUrl);

      // 3. Update Firestore
      const docRef = doc(db, 'invoices', selectedRecord.id!);
      await updateDoc(docRef, { invoiceUrl });

      // 4. Update local state (records)
      setRecords(prev => prev.map(r => r.id === selectedRecord.id ? { ...r, invoiceUrl } : r));
      
      setStatus({ type: 'success', message: 'Invoice uploaded successfully!' });
    } catch (error) {
      console.error("Gallery upload error:", error);
      setStatus({ type: 'error', message: `Failed to upload: ${error instanceof Error ? error.message : String(error)}` });
    } finally {
      setProcessing(false);
      if (e.target) e.target.value = '';
    }
  };

  const processBatchUpload = async (fileList: File[], channel: 'website' | 'offline') => {
    const n1nApiKey = localStorage.getItem('manual_n1n_api_key') || (import.meta as any).env?.VITE_N1N_API_KEY || (process.env as any).N1N_API_KEY || localStorage.getItem('n1n_api_key');
    if (!n1nApiKey) {
      setStatus({ type: 'error', message: 'n1n.ai API key is missing. Please add it in the Settings menu (⚙️ gear icon) to proceed.' });
      return;
    }

    if (channel === 'offline') {
      if (fileList.length > 1) {
        setStatus({ type: 'warning', message: 'Offline Store verification is processed one by one. Starting with the first file.' });
      }
      startOfflineVerification(fileList[0]);
      return;
    }

    // Initialize individual file statuses
    const initialStatuses: {[key: string]: 'pending' | 'processing' | 'success' | 'error' | 'duplicate'} = {};
    fileList.forEach(f => { initialStatuses[f.name] = 'pending'; });
    setBatchFileStatuses(initialStatuses);

    setProcessing(true);
    setStatus(null);
    setLastUploadedRecords([]);
    const startTime = Date.now();
    const uploadId = `upload-${startTime}-${Math.random().toString(36).substr(2, 9)}`;
    const concurrency = 2;
    // Initial estimate: 15s per file, divided by concurrency
    const initialEstimate = Math.ceil((fileList.length * 15) / concurrency);
    setBatchProgress({ current: 0, total: fileList.length, startTime, totalEstimatedSeconds: initialEstimate });
    
    let successRecords: InvoiceData[] = [];
    let allProcessedRecords: InvoiceData[] = [];
    let duplicates: InvoiceData[] = [];
    let errors: string[] = [];
    let processedCount = 0;
    
    // Worker pool implementation
    const queue = [...fileList];
    
    const processNext = async (): Promise<void> => {
      if (queue.length === 0) return;
      
      const file = queue.shift()!;
      
      // Update status to 'processing'
      setBatchFileStatuses(prev => ({ ...prev, [file.name]: 'processing' }));

      let isQuotaError = false;
      try {
        console.log(`Starting processing for ${file.name}`);
        const record = await processImage(file, true, channel, (subStatus) => {
          setCurrentBatchSubStatus(subStatus);
          setBatchFileStatuses(prev => ({ ...prev, [file.name]: subStatus }));
        }, uploadId);
        
        processedCount++;
        
        // Calculate dynamic estimate based on actual speed and concurrency
        const elapsed = Date.now() - startTime;
        const avgTimePerFile = elapsed / processedCount;
        const totalEstimated = Math.ceil(((avgTimePerFile * fileList.length) / concurrency) / 1000);

        // Update individual file status
        setBatchFileStatuses(prev => ({ 
          ...prev, 
          [file.name]: record.isDuplicate ? 'duplicate' : 'success' 
        }));

        setBatchProgress({ 
          current: processedCount, 
          total: fileList.length, 
          startTime,
          totalEstimatedSeconds: totalEstimated
        });
        
        if (record) {
          if (record.isDuplicate) {
            duplicates.push(record);
            allProcessedRecords.push(record);
          } else {
            // Check for duplicates within the current batch (OrderID + Phone)
            const isBatchDuplicate = successRecords.some(r => {
              const rPhone = String(r.phone || r.Phone || '').replace(/'/g, '').replace(/\s/g, '').replace(/[^\d+]/g, '').trim();
              const recordPhone = String(record.phone || record.Phone || '').replace(/'/g, '').replace(/\s/g, '').replace(/[^\d+]/g, '').trim();
              return (r.orderid || r.orderId) === (record.orderid || record.orderId) && rPhone === recordPhone;
            });
            if (isBatchDuplicate) {
              const duplicateRecord = { ...record, isDuplicate: true, duplicateType: 'batch' as const };
              duplicates.push(duplicateRecord);
              allProcessedRecords.push(duplicateRecord);
              setBatchFileStatuses(prev => ({ ...prev, [file.name]: 'duplicate' }));
            } else {
              try {
                const docRef = await withTimeout(
                  addDoc(collection(db, 'invoices'), record),
                  120000,
                  `Firestore save timed out for ${file.name}`
                );
                const savedRecord = { ...record, id: docRef.id };
                successRecords.push(savedRecord);
                allProcessedRecords.push(savedRecord);
              } catch (error) {
                const msg = error instanceof Error ? error.message : String(error);
                errors.push(`Firestore error for ${file.name}: ${msg}`);
                console.error(`Firestore error for ${file.name}:`, error);
                setBatchFileStatuses(prev => ({ ...prev, [file.name]: 'error' }));
              }
            }
          }
        }
      } catch (err) {
        processedCount++;
        
        // Calculate dynamic estimate based on actual speed and concurrency
        const elapsed = Date.now() - startTime;
        const avgTimePerFile = elapsed / processedCount;
        const totalEstimated = Math.ceil(((avgTimePerFile * fileList.length) / concurrency) / 1000);

        // Update individual file status
        setBatchFileStatuses(prev => ({ ...prev, [file.name]: 'error' }));

        setBatchProgress({ 
          current: processedCount, 
          total: fileList.length, 
          startTime,
          totalEstimatedSeconds: totalEstimated
        });
        
        let errorMessage = err instanceof Error ? err.message : String(err);
        console.error(`Error in batch for ${file.name}:`, errorMessage);
        
        const lowerError = errorMessage.toLowerCase();
        isQuotaError = lowerError.includes('quota') || lowerError.includes('429') || lowerError.includes('resource_exhausted');

        // Try to extract a clean message if it's a JSON error from the API
        try {
          const parsed = JSON.parse(errorMessage);
          if (parsed.error && parsed.error.message) {
            errorMessage = parsed.error.message;
          }
        } catch (e) {
          // Not a JSON string, use original
        }

        if (errorMessage.includes('leaked')) {
          errorMessage = 'API key leaked. Please update your key in Settings.';
        }

        errors.push(`Failed to process ${file.name}: ${errorMessage}`);
      } finally {
        // If we hit a quota error, wait a bit longer before processing next item
        if (isQuotaError) {
          console.warn("Quota error detected in batch. Pausing worker for 5s...");
          await new Promise(resolve => setTimeout(resolve, 5000));
        }
        // Process next item in queue
        await processNext();
      }
    };

    try {
      // Start initial workers
      const workers = Array(Math.min(concurrency, fileList.length))
        .fill(null)
        .map(() => processNext());
      
      await Promise.all(workers);
    } catch (batchError) {
      console.error("Critical batch processing error:", batchError);
      errors.push(`Critical error: ${batchError instanceof Error ? batchError.message : String(batchError)}`);
    } finally {
      setProcessing(false);
      setBatchProgress(null);
      setCurrentBatchSubStatus('');
      setLastUploadedRecords(allProcessedRecords);
      setEditedMergedData(allProcessedRecords);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      // Save upload history
      try {
        await addDoc(collection(db, 'uploadHistory'), {
          uid: user!.uid,
          timestamp: serverTimestamp(),
          channel,
          fileCount: fileList.length,
          successCount: successRecords.length,
          duplicateCount: duplicates.length,
          errorCount: errors.length,
          uploadId: uploadId,
          batchName: `${channel === 'website' ? '網站' : '門市'}發票上載 - ${new Date().toLocaleDateString()}`
        });
      } catch (err) {
        console.error("Failed to save upload history:", err);
      }
      
      const total = fileList.length;
      const successCount = successRecords.length;
      const duplicateCount = duplicates.length;
      const errorCount = errors.length;

      let finalMessage = `Batch Upload Summary (${channel === 'website' ? 'Website' : 'Offline Store'}):\n`;
      finalMessage += `• Total Files: ${total}\n`;
      finalMessage += `• Successfully Added: ${successCount}\n`;
      if (duplicateCount > 0) finalMessage += `• Duplicates Skipped: ${duplicateCount}\n`;
      if (errorCount > 0) finalMessage += `• Errors: ${errorCount}\n`;

      if (duplicateCount > 0) {
        const existing = duplicates.filter(d => d.duplicateType === 'existing');
        const batch = duplicates.filter(d => d.duplicateType === 'batch');
        
        if (existing.length > 0) {
          finalMessage += `\nAlready in System (Skipped):\n${existing.map(d => `- ${d.name} (Order: ${d.orderId})`).join('\n')}`;
        }
        if (batch.length > 0) {
          finalMessage += `\nRepeated in this Batch (Skipped):\n${batch.map(d => `- ${d.name} (Order: ${d.orderId})`).join('\n')}`;
        }
        
        finalMessage += `\n\nNote: For repeated files, we only saved the first copy. The others were skipped to avoid duplicates.`;
      }
      
      if (errorCount > 0) {
        finalMessage += `\nError Details:\n` + errors.map(e => `- ${e}`).join('\n');
      }

      setConfirmAction({
        title: 'Upload Complete',
        onConfirm: () => setConfirmAction(null),
        message: finalMessage 
      });
    }
  };

  const startOfflineVerification = async (file: File) => {
    const uploadId = `offline-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    setOfflineVerification({
      file,
      aiData: null,
      manualData: '',
      isProcessing: true,
      productUnits: { 1: '盒', 2: '盒', 3: '盒', 4: '盒', 5: '盒' },
      uploadId
    });
    
    try {
      const record = await processImage(file, false, 'offline', undefined, uploadId);
      if (record) {
        // Default address and location for offline receipts
        const defaultAddress = "新界荃灣區荃灣廣場L2層263-265號舖";
        const updatedRecord = {
          ...record,
          address: record.address || defaultAddress,
          shipLocation1: record.shipLocation1 || record.address || defaultAddress
        };
        setOfflineVerification(prev => prev ? { ...prev, aiData: updatedRecord, isProcessing: false } : null);
      } else {
        setOfflineVerification(null);
        setStatus({ type: 'error', message: 'Failed to process offline invoice.' });
      }
    } catch (error) {
      setOfflineVerification(null);
      const errorMessage = error instanceof Error ? error.message : String(error);
      setStatus({ type: 'error', message: `Error processing offline invoice: ${errorMessage}` });
    }
  };

  const handleOfflineSave = async () => {
    if (!offlineVerification || !offlineVerification.aiData || !user) return;
    
    try {
      // Append units to QTY strings
      const aiDataWithUnits = { ...offlineVerification.aiData };
      [1, 2, 3, 4, 5].forEach(i => {
        const qtyKey = i === 5 ? 'orderProductQTY5' : `orderProductQTY${i}`;
        const qty = aiDataWithUnits[qtyKey];
        const unit = offlineVerification.productUnits[i];
        if (qty !== undefined && qty !== null && qty !== '') {
          aiDataWithUnits[qtyKey] = `${qty}${unit}`;
        }
      });

      const finalRecord = calculateShipRemaining(aiDataWithUnits);
      await addDoc(collection(db, 'invoices'), finalRecord);
      
      // Save upload history for offline verification
      try {
        await addDoc(collection(db, 'uploadHistory'), {
          uid: user!.uid,
          timestamp: serverTimestamp(),
          channel: 'offline',
          fileCount: 1,
          successCount: 1,
          duplicateCount: 0,
          errorCount: 0,
          uploadId: offlineVerification.uploadId
        });
      } catch (err) {
        console.error("Failed to save upload history for offline:", err);
      }

      setOfflineVerification(null);
      setStatus({ type: 'success', message: 'Offline invoice verified and saved successfully.' });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'invoices');
    }
  };

  const handleDeleteFromList = async (record: InvoiceData) => {
    setConfirmAction({
      title: '刪除訂單',
      message: `確定要刪除訂單 ${record.orderId || '無編號'} 嗎？此動作無法復原。`,
      onConfirm: async () => {
        try {
          if (record.id) {
            await deleteDoc(doc(db, 'invoices', record.id));
            await logAudit('DELETE', record.orderId || record.id, 'invoice', undefined, `Deleted record for ${record.name}`);
            setRecords(prev => prev.filter(r => r.id !== record.id));
            setStatus({ type: 'success', message: '訂單已刪除' });
          }
          setConfirmAction(null);
        } catch (error) {
          console.error('刪除失敗:', error);
          setStatus({ type: 'error', message: '刪除失敗，請重試' });
          handleFirestoreError(error, OperationType.DELETE, `invoices/${record.id}`);
          setConfirmAction(null);
        }
      }
    });
  };

  const batchDelete = async (selectedIds: Set<string>) => {
    const count = selectedIds.size;
    if (count === 0) return;

    // Create a copy of the IDs to avoid issues if the original set is cleared
    const idsToDelete = new Set(selectedIds);

    setConfirmAction({
      title: '批量刪除訂單',
      message: `確定要刪除選取的 ${count} 筆訂單嗎？此動作無法復原。`,
      onConfirm: async () => {
        let success = 0;
        let fail = 0;
        
        setStatus({ type: 'warning', message: `正在批量刪除 ${count} 筆訂單...` });
        setConfirmAction(null);
        
        for (const id of idsToDelete) {
          try {
            const record = records.find(r => r.id === id);
            await deleteDoc(doc(db, 'invoices', id));
            await logAudit('DELETE', record?.orderId || id, 'invoice', undefined, `Batch deleted record for ${record?.name || 'unknown'}`);
            success++;
          } catch (error) {
            console.error(`刪除 ${id} 失敗:`, error);
            fail++;
          }
        }
        
        setStatus({ type: 'success', message: `批量刪除完成！成功: ${success} 筆，失敗: ${fail} 筆` });
        refreshRecords();
      }
    });
  };

  const batchExport = (selectedIds: Set<string>) => {
    const selectedData = records.filter(r => r.id && selectedIds.has(r.id));
    exportToExcel(selectedData, `Batch_Export_${new Date().toISOString().split('T')[0]}`);
    setStatus({ type: 'success', message: `已導出 ${selectedData.length} 筆訂單` });
  };

  const handleDeletePreviousUpdate = async () => {
    if (!user) return;
    
    // First confirmation
    setConfirmAction({
      title: 'Delete Previous Update',
      message: 'Are you sure you want to delete all records from the LATEST update? This action is permanent.',
      onConfirm: async () => {
        // Second confirmation (Double Confirm)
        setConfirmAction({
          title: 'FINAL CONFIRMATION',
          message: 'This is your LAST chance. Are you absolutely sure you want to delete the latest update? This cannot be undone.',
          onConfirm: async () => {
            try {
              setStatus({ type: 'warning', message: 'Finding latest update...' });
              
              // Get latest upload history
              const historyQuery = query(
                    collection(db, 'uploadHistory'),
                    orderBy('timestamp', 'desc'),
                    limit(1)
                  );
              
              const historySnapshot = await getDocs(historyQuery);
              if (historySnapshot.empty) {
                setStatus({ type: 'warning', message: 'No upload history found.' });
                return;
              }
              
              const latestHistory = historySnapshot.docs[0];
              const historyData = latestHistory.data() as UploadHistory;
              const uploadId = historyData.uploadId;
              const historyTimestamp = historyData.timestamp;
              const historyUid = historyData.uid;

              setStatus({ type: 'warning', message: 'Deleting records from latest update...' });
              
              let recordsToDelete: any[] = [];
              
              if (uploadId) {
                // If we have an uploadId, use it (reliable)
                const recordsQuery = query(
                  collection(db, 'invoices'),
                  where('uploadId', '==', uploadId)
                );
                const recordsSnapshot = await getDocs(recordsQuery);
                recordsToDelete = recordsSnapshot.docs;
              } else if (historyTimestamp) {
                // Fallback: Use timestamp window (less reliable but works for old updates)
                const ts = historyTimestamp.toDate();
                const startTime = new Date(ts.getTime() - 10 * 60 * 1000); // 10 minutes before
                const endTime = new Date(ts.getTime() + 1 * 60 * 1000); // 1 minute after
                
                const recordsQuery = query(
                  collection(db, 'invoices'),
                  where('uid', '==', historyUid), // Use the UID from the history entry
                  where('createdAt', '>=', Timestamp.fromDate(startTime)),
                  where('createdAt', '<=', Timestamp.fromDate(endTime))
                );
                const recordsSnapshot = await getDocs(recordsQuery);
                recordsToDelete = recordsSnapshot.docs;
              }

              if (recordsToDelete.length === 0) {
                setStatus({ type: 'warning', message: 'No records found for the latest update.' });
                // Still delete the history entry if it exists
                await deleteDoc(latestHistory.ref);
                return;
              }

              // Delete records in batches
              for (let i = 0; i < recordsToDelete.length; i += 500) {
                const batch = writeBatch(db);
                const chunk = recordsToDelete.slice(i, i + 500);
                chunk.forEach((doc) => {
                  batch.delete(doc.ref);
                });
                await batch.commit();
              }

              // Delete the history entry
              await deleteDoc(latestHistory.ref);
              
              await logAction('Delete Update', `Deleted ${recordsToDelete.length} records from update on ${historyTimestamp.toDate().toLocaleString()}.`, 'warning');
              setStatus({ type: 'success', message: `Successfully deleted ${recordsToDelete.length} records from the latest update.` });
              setConfirmAction(null);
            } catch (error) {
              console.error("Error deleting previous update:", error);
              setStatus({ type: 'error', message: 'Failed to delete previous update.' });
            }
          }
        });
      }
    });
  };

  const handleDeleteAll = async () => {
    // First confirmation
    setConfirmAction({
      title: 'Delete All Records',
      message: 'Are you sure you want to delete ALL records and upload history? This action is permanent and cannot be undone.',
      onConfirm: async () => {
        // Second confirmation (Double Confirm)
        setConfirmAction({
          title: 'FINAL CONFIRMATION',
          message: 'This will delete EVERY record and upload history in the database. Are you absolutely sure you want to proceed?',
          onConfirm: async () => {
            try {
              setStatus({ type: 'warning', message: 'Deleting all records...' });
              
              // Delete invoices
              const invoiceSnapshot = await getDocs(collection(db, 'invoices'));
              if (!invoiceSnapshot.empty) {
                const total = invoiceSnapshot.size;
                let deleted = 0;
                const docs = invoiceSnapshot.docs;
                for (let i = 0; i < docs.length; i += 500) {
                  const batch = writeBatch(db);
                  const chunk = docs.slice(i, i + 500);
                  chunk.forEach((doc) => batch.delete(doc.ref));
                  await batch.commit();
                  deleted += chunk.length;
                  setStatus({ type: 'warning', message: `Deleting invoices... (${deleted}/${total})` });
                }
              }

              // Delete monitorQueue
              setStatus({ type: 'warning', message: 'Deleting monitor queue...' });
              const monitorSnapshot = await getDocs(collection(db, 'monitorQueue'));
              if (!monitorSnapshot.empty) {
                const docs = monitorSnapshot.docs;
                for (let i = 0; i < docs.length; i += 500) {
                  const batch = writeBatch(db);
                  const chunk = docs.slice(i, i + 500);
                  chunk.forEach((doc) => batch.delete(doc.ref));
                  await batch.commit();
                }
              }

              // Delete anomalyLogs
              setStatus({ type: 'warning', message: 'Deleting anomaly logs...' });
              const logsSnapshot = await getDocs(collection(db, 'anomalyLogs'));
              if (!logsSnapshot.empty) {
                const docs = logsSnapshot.docs;
                for (let i = 0; i < docs.length; i += 500) {
                  const batch = writeBatch(db);
                  const chunk = docs.slice(i, i + 500);
                  chunk.forEach((doc) => batch.delete(doc.ref));
                  await batch.commit();
                }
              }

              // Delete uploadHistory
              setStatus({ type: 'warning', message: 'Deleting upload history...' });
              const historySnapshot = await getDocs(collection(db, 'uploadHistory'));
              if (!historySnapshot.empty) {
                const docs = historySnapshot.docs;
                for (let i = 0; i < docs.length; i += 500) {
                  const batch = writeBatch(db);
                  const chunk = docs.slice(i, i + 500);
                  chunk.forEach((doc) => batch.delete(doc.ref));
                  await batch.commit();
                }
              }

              // Delete memos
              setStatus({ type: 'warning', message: 'Deleting memos...' });
              const memosSnapshot = await getDocs(collection(db, 'memos'));
              if (!memosSnapshot.empty) {
                const docs = memosSnapshot.docs;
                for (let i = 0; i < docs.length; i += 500) {
                  const batch = writeBatch(db);
                  const chunk = docs.slice(i, i + 500);
                  chunk.forEach((doc) => batch.delete(doc.ref));
                  await batch.commit();
                }
              }

              await logAction('Bulk Delete', `All records, history, and memos were deleted.`, 'error');
              setStatus({ type: 'success', message: `Successfully deleted all records and history.` });
              
              // Reset all relevant states
              setRecords([]);
              setTotalRecordsCount(0);
              setTodayRecordsCount(0);
              setConfirmAction(null);
              
              // Refresh counts to be absolutely sure
              fetchTotalCount();
            } catch (error) {
              console.error('Error deleting all records:', error);
              setStatus({ type: 'error', message: 'Failed to delete all records.' });
            }
          }
        });
      }
    });
  };

  const checkDuplicateOrder = async (orderId: string, phone: string): Promise<boolean> => {
    const q = query(
      collection(db, 'invoices'),
      where('orderid', '==', String(orderId || '').trim()),
      where('phone', '==', String(phone || '').replace(/'/g, '').replace(/\s/g, '').replace(/[^\d+]/g, '').trim())
    );
    const snapshot = await getDocs(q);
    return !snapshot.empty;
  };

  const isDuplicateOrder = (order: any, existingRecords: any[]): boolean => {
    if (!order.orderid || !order.phone) return false;
    const cleanPhone = String(order.phone).replace(/'/g, '').replace(/\s/g, '').replace(/[^\d+]/g, '').trim();
    return existingRecords.some(r => {
      const rPhone = String(r.phone || r.Phone || '').replace(/'/g, '').replace(/\s/g, '').replace(/[^\d+]/g, '').trim();
      return (r.orderid || r.orderId) === order.orderid && rPhone === cleanPhone;
    });
  };

  const handleNewOrderForCustomer = async () => {
    if (!selectedRecord) return;
    
    const newOrderId = `NEW-${Date.now()}`;
    const isDuplicate = await checkDuplicateOrder(newOrderId, selectedRecord.phone);
    if (isDuplicate) {
      alert('訂單編號已存在，請稍後再試');
      return;
    }

    const newOrder: any = {
      name: selectedRecord.name,
      phone: selectedRecord.phone,
      address: selectedRecord.address || '',
      countryCode: selectedRecord.countryCode || '852',
      channel: selectedRecord.channel || '',
      orderId: newOrderId,
      orderDate: new Date().toISOString().split('T')[0],
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      uid: auth.currentUser?.uid
    };

    // 初始化產品欄位 (1-20)
    for (let i = 1; i <= 20; i++) {
      newOrder[`OrderProductName${i}`] = '';
      newOrder[`OrderProductQTY${i}`] = '';
      newOrder[`OrderProductUnit${i}`] = '包';
      newOrder[`OrderProductSpecial${i}`] = false;
    }
    
    // 初始化發貨欄位 (1-10)
    for (let i = 1; i <= 10; i++) {
      newOrder[`shipDate${i}`] = '';
      newOrder[`shipMethod${i}`] = '';
      newOrder[`shipLocation${i}`] = '';
      newOrder[`status${i}`] = 'pending';
    }
    
    try {
      const docRef = await addDoc(collection(db, 'invoices'), newOrder);
      setSelectedRecordId(docRef.id);
      
      // 記錄新增日誌
      await logEditAction(docRef.id, {}, 'CREATE');
      
      alert('已成功為客戶建立新訂單');
    } catch (error) {
      console.error('Failed to create new order:', error);
      alert('建立新訂單失敗');
    }
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    
    // Create a default record
    const newRecord: InvoiceData = calculateShipRemaining({
      uid: user.uid,
      name: 'New Customer',
      countryCode: '852',
      phone: '',
      allowCampaign: false,
      allowSMS: false,
      attribute1: '',
      attribute2: '',
      attribute3: '',
      channel: '',
      sfNumber: '',
      address: '',
      orderId: `MAN-${Date.now()}`,
      orderDate: new Date().toISOString().split('T')[0],
      orderProductName1: '',
      orderProductQTY1: '1',
      orderProductName2: '',
      orderProductQTY2: '',
      orderProductName3: '',
      orderProductQTY3: '',
      orderProductName4: '',
      orderProductQTY4: '',
      orderProductName5: '',
      orderProductQTY5: '',
      giftList: '',
      giftDelivery: '',
      shipTotal: 1,
      remarks: '',
      deliveryDate: '',
      shipMethod1: '',
      shipLocation1: '',
      shipDate1: '',
      shipProducts1: '',
      productRemaining1: '',
      shipRemaining1: '',
      status1: 'pending',
      sfNumber1: '',
      shipMethod2: '',
      shipLocation2: '',
      shipDate2: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      status: 'pending'
    } as any);

    setProcessing(true);
    try {
      const docRef = await addDoc(collection(db, 'invoices'), newRecord);
      await logAction('Manual Add', `New record added for ${newRecord.name} (Order ID: ${newRecord.orderId}).`, 'info');
      await logAudit('CREATE', newRecord.orderId || docRef.id, 'invoice', undefined, `Manually added record for ${newRecord.name}`);
      fetchTotalCount();
      setStatus({ type: 'success', message: 'New record added successfully.' });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'invoices');
    } finally {
      setProcessing(false);
    }
  };

  const toggleStatus = async (record: InvoiceData) => {
    if (!record.id) return;
    const nextStatus: Record<string, 'pending' | 'checked' | 'done'> = {
      'pending': 'checked',
      'checked': 'done',
      'done': 'pending'
    };
    const newStatus = nextStatus[record.status] || 'pending';
    setConfirmAction({
      title: 'Change Status',
      message: `Are you sure you want to change the status to ${newStatus}?`,
      onConfirm: async () => {
        try {
          const updates: any = { status: newStatus };
          if (newStatus === 'done' || newStatus === 'checked') {
            if (record.shipDate1) updates.status1 = newStatus;
            if (record.shipDate2) updates.status2 = newStatus;
            if (record.shipDate3) updates.status3 = newStatus;
          }
          await setDoc(doc(db, 'invoices', record.id!), {
            ...updates,
            updatedAt: serverTimestamp()
          }, { merge: true });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `invoices/${record.id}`);
        }
        setConfirmAction(null);
      }
    });
  };

  const toggleSubStatus = async (record: InvoiceData, field: 'status1' | 'status2' | 'status3') => {
    if (!record.id) return;
    const currentStatus = record[field] || 'pending';
    const newStatus = currentStatus === 'done' ? 'pending' : 'done';
    try {
      await setDoc(doc(db, 'invoices', record.id), { 
        [field]: newStatus,
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `invoices/${record.id}`);
    }
  };

  const handleCreateMemo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newMemo.text) return;

    try {
      await addDoc(collection(db, 'memos'), {
        uid: user.uid,
        text: newMemo.text,
        csName: newMemo.csName,
        status: 'pending',
        createdAt: Timestamp.now()
      });
      setNewMemo({ text: '', csName: '' });
      setStatus({ type: 'success', message: 'Memo added successfully.' });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'memos');
    }
  };

  const toggleMemoStatus = async (memo: Memo) => {
    if (!memo.id) return;
    const newStatus = memo.status === 'done' ? 'pending' : 'done';
    try {
      const updates: any = { status: newStatus };
      if (newStatus === 'done') {
        updates.completedAt = serverTimestamp();
        updates.completedBy = auth.currentUser?.email;
        // Also keep legacy doneAt/doneBy for compatibility
        updates.doneAt = serverTimestamp();
        updates.doneBy = auth.currentUser?.email;
      } else {
        // If moving back to pending, we might want to clear completion info
        // but usually it's better to keep it or just ignore it.
        // For now, let's just update status.
      }
      await updateDoc(doc(db, 'memos', memo.id), updates);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `memos/${memo.id}`);
    }
  };

  const deleteMemo = async (id: string) => {
    // First confirmation
    setConfirmAction({
      title: 'Delete Memo',
      message: 'Are you sure you want to delete this memo?',
      onConfirm: async () => {
        // Second confirmation (Double Confirm)
        setConfirmAction({
          title: 'Confirm Delete Memo',
          message: 'Are you sure you want to permanently delete this memo?',
          onConfirm: async () => {
            try {
              await deleteDoc(doc(db, 'memos', id));
              setStatus({ type: 'success', message: 'Memo deleted successfully.' });
              setConfirmAction(null);
            } catch (error) {
              handleFirestoreError(error, OperationType.DELETE, `memos/${id}`);
              setStatus({ type: 'error', message: 'Failed to delete memo.' });
            }
          }
        });
      }
    });
  };

  const logAction = async (title: string, details: string, type: 'info' | 'warning' | 'error' = 'info') => {
    try {
      const nextNum = problemLogs.length > 0 ? Math.max(...problemLogs.map(l => l.number)) + 1 : 1;
      await addDoc(collection(db, 'problemLogs'), {
        number: nextNum,
        description: `[${type.toUpperCase()}] ${title}: ${details}`,
        status: 'pending',
        createdAt: serverTimestamp()
      });
    } catch (error) {
      console.error("Error logging action:", error);
    }
  };

  const logAudit = async (
    action: AuditLog['action'],
    targetId: string,
    targetType: AuditLog['targetType'],
    changes?: AuditLog['changes'],
    details?: string
  ) => {
    if (!auth.currentUser) return;

    try {
      await addDoc(collection(db, 'audit_trail'), {
        timestamp: serverTimestamp(),
        operator: auth.currentUser.email || 'Unknown',
        operatorUid: auth.currentUser.uid,
        action,
        targetId,
        targetType,
        changes: changes || null,
        details: details || '',
        userAgent: navigator.userAgent
      });
    } catch (error) {
      console.error("Error logging audit:", error);
    }
  };

  const updateRecordField = async (record: InvoiceData, field: keyof InvoiceData, value: any) => {
    if (!record.id) return;
    try {
      const oldValue = record[field];
      await setDoc(doc(db, 'invoices', record.id), { 
        [field]: value,
        updatedAt: serverTimestamp()
      }, { merge: true });
      await logAction('Record Updated', `Field "${field}" updated for ${record.name} (Order ID: ${record.orderId}).`, 'info');
      await logAudit('UPDATE', record.orderId || record.id, 'invoice', { [field]: { old: oldValue, new: value } });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `invoices/${record.id}`);
    }
  };

  const updateRemarks = async (record: InvoiceData, remarks: string) => {
    if (!record.id) return;
    try {
      await setDoc(doc(db, 'invoices', record.id), { 
        remarks,
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `invoices/${record.id}`);
    }
  };

  const updateCSName = async (record: InvoiceData, csName: string) => {
    if (!record.id) return;
    try {
      await setDoc(doc(db, 'invoices', record.id), { 
        csName,
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `invoices/${record.id}`);
    }
  };

  const handleUpdateUserStatus = async (userId: string, status: 'approved' | 'denied' | 'pending') => {
    setConfirmAction({
      title: 'Update User Status',
      message: `Are you sure you want to change this user's status to ${status}?`,
      onConfirm: async () => {
        try {
          await updateDoc(doc(db, 'users', userId), { status });
          setStatus({ type: 'success', message: `User status updated to ${status}.` });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `users/${userId}`);
        }
        setConfirmAction(null);
      }
    });
  };

  const handleCreateNewOrder = async () => {
    if (!user) return;
    const newOrder = createEmptyOrder(user.uid);
    try {
      const docRef = await addDoc(collection(db, 'invoices'), newOrder);
      const orderWithId = { ...newOrder, id: docRef.id };
      setRecords(prev => [orderWithId, ...prev]);
      setEditedMergedData(prev => [orderWithId, ...prev]);
      fetchTotalCount();
      setStatus({ type: 'success', message: 'New order created successfully!' });
      
      // Optionally open the edit modal for the new order
      setSelectedRowIndex(0);
    } catch (err) {
      console.error('Error creating new order:', err);
      setStatus({ type: 'error', message: 'Failed to create new order.' });
    }
  };

  const exportToExcel = (data: InvoiceData[], filename: string) => {
    if (data.length === 0) return;

    // Dynamically determine all unique keys across all records
    const allKeysSet = new Set<string>();
    data.forEach(r => {
      Object.keys(r).forEach(k => {
        if (!k.startsWith('__') && k !== 'id' && k !== 'uid') {
          allKeysSet.add(k);
        }
      });
      // Also check _raw if exists
      if (r._raw) {
        Object.keys(r._raw).forEach(k => {
          if (!k.startsWith('__') && k !== 'id' && k !== 'uid') {
            allKeysSet.add(k);
          }
        });
      }
    });

    // Priority headers
    const priority = ['OrderID', 'Name', 'Phone', 'Address', 'OrderDate', 'Channel', 'Status', 'ShipTotal', 'Remarks'];
    const sortedKeys = Array.from(allKeysSet).sort((a, b) => {
      const aIdx = priority.indexOf(a);
      const bIdx = priority.indexOf(b);
      if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
      if (aIdx !== -1) return -1;
      if (bIdx !== -1) return 1;
      
      // Sort product fields (OrderProductName1, OrderProductQTY1, etc.)
      const aProd = a.match(/^OrderProduct(Name|QTY|SKU|PartNo)(\d+)$/i);
      const bProd = b.match(/^OrderProduct(Name|QTY|SKU|PartNo)(\d+)$/i);
      if (aProd && bProd) {
        const aIdx = parseInt(aProd[2]);
        const bIdx = parseInt(bProd[2]);
        if (aIdx !== bIdx) return aIdx - bIdx;
        return aProd[1].localeCompare(bProd[1]);
      }
      if (aProd) return -1;
      if (bProd) return 1;

      // Sort shipping fields (shipDate1, 1shipproducts1, etc.)
      const aShip = a.match(/^(\d+)?(ship|status|cs|sf|product|remaining|qty)(.*?)(\d+)?$/i);
      const bShip = b.match(/^(\d+)?(ship|status|cs|sf|product|remaining|qty)(.*?)(\d+)?$/i);
      
      // Handle fields like 1shipproducts1
      const aShipMatch = a.match(/^(\d+)/);
      const bShipMatch = b.match(/^(\d+)/);
      const aShipIdx = aShipMatch ? parseInt(aShipMatch[1]) : (a.match(/(\d+)$/) ? parseInt(a.match(/(\d+)$/)![1]) : -1);
      const bShipIdx = bShipMatch ? parseInt(bShipMatch[1]) : (b.match(/(\d+)$/) ? parseInt(b.match(/(\d+)$/)![1]) : -1);

      if (aShipIdx !== -1 && bShipIdx !== -1) {
        if (aShipIdx !== bShipIdx) return aShipIdx - bShipIdx;
      } else if (aShipIdx !== -1) {
        return 1; // Put shipping fields after basic info
      } else if (bShipIdx !== -1) {
        return -1;
      }

      return a.localeCompare(b);
    });

    const headers = sortedKeys;
    const worksheetData = data.map(r => {
      return sortedKeys.map(key => {
        let val = (r as any)[key];
        if (val === undefined || val === null) {
          // Try case-insensitive and _raw
          val = getCaseInsensitiveValue(r, key);
        }

        // Special handling for ShipTotal if it's still missing or 0
        if ((key === 'ShipTotal' || key === 'shiptotal') && (!val || val === 0)) {
          // Try totalAmount first (often used for total shipping amount)
          const totalAmt = getCaseInsensitiveValue(r, 'totalAmount') || getCaseInsensitiveValue(r, 'total_amount');
          if (totalAmt) {
            val = totalAmt;
          } else {
            let calculatedTotal = 0;
            for (let i = 1; i <= 20; i++) {
              const qty = getCaseInsensitiveValue(r, `OrderProductQTY${i}`) || getCaseInsensitiveValue(r, `orderProductQTY${i}`);
              if (qty) {
                const { value } = parseQuantityWithUnit(qty);
                calculatedTotal += value;
              }
            }
            if (calculatedTotal > 0) val = calculatedTotal;
          }
        }
        
        // Convert Excel dates
        if (key.toLowerCase().includes('date')) {
          val = convertExcelDate(val);
        }

        return val === undefined || val === null ? '' : val;
      });
    });

    const ws = XLSX.utils.aoa_to_sheet([headers, ...worksheetData]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Invoices");
    XLSX.writeFile(wb, `${filename}.xlsx`);
  };

  const archiveDailyReport = async (workbook: XLSX.WorkBook, fileName: string, recordCount: number) => {
    if (!auth.currentUser) return;

    try {
      // 1. Convert workbook to buffer
      const buffer = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' });
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

      // 2. Upload to Storage via proxy
      const storagePath = `daily_reports/${fileName}`;
      const formData = new FormData();
      formData.append('file', blob, fileName);
      formData.append('path', storagePath);

      const uploadResponse = await fetch('/api/upload', {
        method: 'POST',
        body: formData
      });

      if (!uploadResponse.ok) {
        throw new Error('Failed to upload archive to Storage');
      }

      const { url: fileUrl } = await uploadResponse.json();

      // 3. Save to Firestore
      await addDoc(collection(db, 'dailyReports'), {
        fileName,
        fileUrl,
        generatedAt: serverTimestamp(),
        recordCount,
        generatedBy: auth.currentUser.uid
      });

      console.log(`Report archived successfully: ${fileName}`);
    } catch (error) {
      console.error('Error archiving daily report:', error);
    }
  };

  // 日期轉換輔助函數
  const convertToYYYYMMDD = (value: any): string => {
    if (!value) return '';
    
    // 如果是 Firestore Timestamp
    if (value && typeof value.toDate === 'function') {
      return value.toDate().toISOString().split('T')[0];
    }
    
    // 如果是 Date 物件
    if (value instanceof Date) {
      return value.toISOString().split('T')[0];
    }
    
    // 如果是 Excel 序列號（數字）
    if (typeof value === 'number' && value > 40000 && value < 60000) {
      const date = new Date((value - 25569) * 86400000);
      return date.toISOString().split('T')[0];
    }
    
    // 如果是字串，嘗試解析
    if (typeof value === 'string') {
      // 已經是 YYYY-MM-DD
      if (/^\d{4}-\d{2}-\d{2}/.test(value)) {
        return value.split('T')[0];
      }
      // 嘗試解析其他格式
      const parsed = new Date(value);
      if (!isNaN(parsed.getTime())) {
        return parsed.toISOString().split('T')[0];
      }
    }
    
    return String(value);
  };

  const downloadDailyReport = async () => {
    try {
      setStatus({ type: 'warning', message: '正在生成報告 (Generating report)...' });
      const q = query(collection(db, 'invoices'), orderBy('createdAt', 'desc'));
      const snapshot = await getDocs(q);
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as InvoiceData[];
      
      if (data.length === 0) {
        alert('沒有數據可匯出');
        setStatus(null);
        return;
      }
      
      exportToExcel(data, `Daily_Report_${new Date().toISOString().split('T')[0]}`);
      setStatus({ type: 'success', message: '報告下載成功' });
    } catch (error) {
      console.error('下載失敗:', error);
      alert('下載失敗，請重試');
      setStatus({ type: 'error', message: '下載失敗' });
    }
  };

  // Today Delivery Orders: Group by Name + OrderID where any ShipDate is today
  const getTodayRecords = () => {
    const todayStr = new Date().toISOString().split('T')[0];
    return records.filter(r => {
      for (let i = 1; i <= 10; i++) {
        if ((r as any)[`shipDate${i}`] === todayStr) return true;
      }
      return false;
    });
  };

  // Need Follow Up: Status is pending and date is in the past
  const getFollowupRecords = () => {
    const todayStr = new Date().toISOString().split('T')[0];
    return records.filter(r => {
      for (let i = 1; i <= 10; i++) {
        if ((r as any)[`status${i}`] === 'pending' && (r as any)[`shipDate${i}`] && (r as any)[`shipDate${i}`] < todayStr) return true;
      }
      return (r.status === 'pending' && r.orderDate < todayStr);
    });
  };

  const getDynamicDeliveryDate = (record: InvoiceData) => {
    for (let i = 1; i <= 10; i++) {
      if ((record as any)[`status${i}`] === 'pending') return (record as any)[`shipdate${i}`];
    }
    // If all done or no pending, return the last available ship date
    for (let i = 10; i >= 1; i--) {
      if ((record as any)[`shipdate${i}`]) return (record as any)[`shipdate${i}`];
    }
    return '-';
  };

  const calculateShipRemaining = (record: InvoiceData): InvoiceData => {
    const updates = calculateRemaining(record, productUnitMapping);
    const updated = { ...record, ...updates };
    
    // Ensure shiptotal is at least 1 if any shipment is scheduled
    let maxScheduled = 0;
    for (let i = 1; i <= 10; i++) {
      if ((updated as any)[`shipdate${i}`]) {
        maxScheduled = i;
      }
    }
    
    const currentShipTotal = parseInt(String(updated.shiptotal || '0')) || 0;
    if (currentShipTotal < maxScheduled) {
      updated.shiptotal = maxScheduled;
    } else {
      updated.shiptotal = currentShipTotal;
    }

    // Also ensure shiptotal is at least 1 if there are any products
    const hasProducts = Array.from({ length: 20 }, (_, i) => i + 1).some(i => 
      (updated as any)[`orderproductname${i}`]
    );
    if (updated.shiptotal === 0 && hasProducts) {
      updated.shiptotal = 1;
    }

    return updated;
  };

  const getDisplayRecords = () => {
    let baseRecords = records;
    if (view === 'today') baseRecords = getTodayRecords();
    else if (view === 'followup') baseRecords = getFollowupRecords();
    
    return baseRecords.filter(r => {
      // Search query - matches name, phone, or orderId
      const matchesSearch = !appliedSearchQuery || (
        String(r.phone || '').includes(appliedSearchQuery) ||
        String(r.orderid || '').toLowerCase().includes(appliedSearchQuery.toLowerCase()) ||
        String(r.name || '').toLowerCase().includes(appliedSearchQuery.toLowerCase())
      );
      
      // Date filter
      const matchesDate = !dateFilter || r.orderDate === dateFilter;
      
      // Special filter
      const hasSpecial = Object.keys(r).some(key => key.toLowerCase().includes('shipproductsspecial') && r[key] === true);
      const matchesSpecialFilter = !specialFilter || hasSpecial;
      
      // Advanced Filters
      const matchesNameFilter = !filters.name || r.name?.toLowerCase().includes(filters.name.toLowerCase());
      const matchesPhoneFilter = !filters.phone || r.phone?.toLowerCase().includes(filters.phone.toLowerCase());
      const matchesDeliveryDateFilter = !filters.deliveryDate || r.deliveryDate === filters.deliveryDate;
      const matchesOrderIdFilter = !filters.orderId || r.orderId?.toLowerCase().includes(filters.orderId.toLowerCase());
      const matchesStatusFilter = filters.status !== 'pending' || r.status === 'pending';
      const matchesChannelFilter = !filters.channel || r.channel?.toLowerCase().includes(filters.channel.toLowerCase());
      const matchesProductFilter = !filters.productName || [1,2,3,4,5].some(i => {
        const name = (r as any)[i === 5 ? 'orderProductName5' : `orderProductName${i}`];
        return name?.toLowerCase().includes(filters.productName.toLowerCase());
      });

      // Sub-filter logic
      let matchesSubFilter = true;
      if (subFilter === 'all') {
        matchesSubFilter = true;
      } else if (subFilter === 'first') {
        matchesSubFilter = !!getFirstShipmentDate(r) && r.status1 === 'pending';
      } else if (subFilter === 'second') {
        matchesSubFilter = !!r.shipDate2 && r.status2 === 'pending';
      } else if (subFilter === 'third') {
        matchesSubFilter = !!r.shipDate3 && r.status3 === 'pending';
      } else if (subFilter === 'completed') {
        matchesSubFilter = r.status === 'done';
      }

      return matchesSearch && matchesDate && matchesSubFilter && 
             matchesNameFilter && matchesPhoneFilter && matchesDeliveryDateFilter && 
             matchesOrderIdFilter && matchesStatusFilter && matchesChannelFilter && 
             matchesProductFilter && matchesSpecialFilter;
    });
  };

  const handleAddUser = async (e?: React.FormEvent | React.MouseEvent) => {
    if (e) e.preventDefault();
    if (!newUserEmail) return;
    setProcessing(true);
    try {
      // We don't have the UID yet, so we'll just create a placeholder or wait for them to sign in.
      // Actually, in Firebase Auth, we usually wait for them to sign in.
      // But we can pre-approve an email.
      // I'll create a document in 'users' with a generated ID if I don't have UID, 
      // but the rules require UID as ID.
      // So I'll just show a message that they can now sign in.
      // Or I can use a 'pre_approved_emails' collection.
      
      // For now, I'll just add a record to 'users' with a random ID if I don't have UID?
      // No, the rules match /users/{userId}.
      
      // I'll just add a status message.
      setStatus({ type: 'success', message: `User ${newUserEmail} can now sign in and will be pending approval.` });
      setIsAddingUser(false);
      setNewUserEmail('');
    } catch (error) {
      setStatus({ type: 'error', message: 'Failed to add user.' });
    } finally {
      setProcessing(false);
    }
  };

  const handleAddOrderToCustomer = useCallback(async (newOrder: InvoiceData) => {
    try {
      const docRef = await addDoc(collection(db, 'invoices'), newOrder);
      setSelectedRecordId(docRef.id);
      fetchTotalCount();
      setStatus({ type: 'success', message: 'New order added successfully.' });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'invoices');
    }
  }, [db, fetchTotalCount]);

  const handleUpdateOrderInMulti = useCallback(async (orderId: string, field: string, value: any) => {
    const order = records.find(r => (r.id || r.orderId) === orderId);
    if (!order) return;
    await updateRecordField(order, field as keyof InvoiceData, value);
  }, [records, updateRecordField]);

  const handleBulkUpdateOrderInMulti = useCallback(async (orderId: string, updates: {[key: string]: any}) => {
    const order = records.find(r => (r.id || r.orderId) === orderId);
    if (!order || !order.id) return;
    const docRef = doc(db, 'invoices', order.id);
    try {
      await updateDoc(docRef, updates);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `invoices/${order.id}`);
    }
  }, [records, db]);

  const toggleOrderSelection = (id: string) => {
    setSelectedOrderIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleAllSelection = (displayRecords: InvoiceData[]) => {
    const allSelected = displayRecords.length > 0 && displayRecords.every(r => r.id && selectedOrderIds.has(r.id));
    const next = new Set(selectedOrderIds);
    if (allSelected) {
      displayRecords.forEach(r => {
        if (r.id) next.delete(r.id);
      });
    } else {
      displayRecords.forEach(r => {
        if (r.id) next.add(r.id);
      });
    }
    setSelectedOrderIds(next);
  };

  const handleExportSelected = () => {
    const selectedRecords = records.filter(r => r.id && selectedOrderIds.has(r.id));
    if (selectedRecords.length === 0) {
      setStatus({ type: 'warning', message: 'No orders selected for export.' });
      return;
    }
    exportToExcel(selectedRecords, `Selected_Orders_${new Date().getTime()}`);
  };

  const handleDeleteOrderInMulti = useCallback(async (orderId: string) => {
    const order = records.find(r => (r.id || r.orderId) === orderId);
    if (!order || !order.id) return;
    
    try {
      await deleteDoc(doc(db, 'invoices', order.id));
      if (selectedRecordId === order.id) {
        setSelectedRecordId(null);
      }
      fetchTotalCount();
      setStatus({ type: 'success', message: 'Order deleted successfully.' });
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `invoices/${order.id}`);
    }
  }, [records, db, selectedRecordId, fetchTotalCount]);

  const customerOrders = useMemo(() => {
    if (!selectedRecord) return [];
    return records.filter(r => 
      r.name === selectedRecord.name && 
      r.phone === selectedRecord.phone
    );
  }, [records, selectedRecord]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F5F0] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#5A5A40]" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F5F5F0] flex flex-col items-center justify-center p-6">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full bg-white rounded-[32px] p-12 shadow-xl text-center"
        >
          <div className="w-20 h-20 bg-[#5A5A40] rounded-full flex items-center justify-center mx-auto mb-8">
            <FileText className="w-10 h-10 text-white" />
          </div>
          <h1 className="text-4xl font-serif mb-4 text-[#1A1A1A]">Invoice Master</h1>
          <p className="text-[#5A5A40] mb-10 text-lg">AI-powered invoice extraction and reporting system.</p>
          <button 
            onClick={handleLogin}
            className="w-full bg-[#5A5A40] text-white py-4 rounded-full font-medium hover:bg-[#4A4A30] transition-colors flex items-center justify-center gap-3"
          >
            <UserIcon className="w-5 h-5" />
            Sign in with Google
          </button>
        </motion.div>
      </div>
    );
  }

  if (userProfile?.status === 'pending') {
    return (
      <div className="min-h-screen bg-[#F5F5F0] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-20 h-20 bg-amber-100 rounded-3xl flex items-center justify-center mb-8">
          <Clock className="w-10 h-10 text-amber-600" />
        </div>
        <h1 className="text-3xl font-serif mb-4">Waiting for Approval</h1>
        <p className="text-[#5A5A40] max-w-md mb-8">
          Your account has been created and is currently pending approval by the primary user (info@nesturehk.com). 
          Please check back later once you have been granted access.
        </p>
        <button 
          onClick={handleLogout}
          className="px-8 py-3 bg-[#5A5A40] text-white rounded-full font-medium hover:bg-[#4A4A30] transition-colors"
        >
          Sign Out
        </button>
      </div>
    );
  }

  if (userProfile?.status === 'denied') {
    return (
      <div className="min-h-screen bg-[#F5F5F0] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-20 h-20 bg-red-100 rounded-3xl flex items-center justify-center mb-8">
          <AlertCircle className="w-10 h-10 text-red-600" />
        </div>
        <h1 className="text-3xl font-serif mb-4">Access Denied</h1>
        <p className="text-[#5A5A40] max-w-md mb-8">
          Your request for access has been denied. If you believe this is an error, please contact the administrator.
        </p>
        <button 
          onClick={handleLogout}
          className="px-8 py-3 bg-[#5A5A40] text-white rounded-full font-medium hover:bg-[#4A4A30] transition-colors"
        >
          Sign Out
        </button>
      </div>
    );
  }

  const handleSelectOrder = (record: InvoiceData) => {
    setEditableRecord(record);
    setSelectedRecordId(record.id || null);
    setHasChanges(false);
  };

  return (
    <>
      <div className="flex h-screen bg-[#F5F5F0] text-[#1A1A1A] font-sans overflow-hidden">
      <Sidebar user={user} onLogout={handleLogout} />
        
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Status Messages */}
          <AnimatePresence>
            {status && (
              <motion.div 
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className={cn(
                  "fixed top-6 right-6 z-50 p-4 rounded-2xl flex items-start gap-3 shadow-xl border max-w-md",
                  status.type === 'success' ? "bg-emerald-50 border-emerald-100 text-emerald-800" : 
                  status.type === 'warning' ? "bg-amber-50 border-amber-100 text-amber-800" :
                  "bg-red-50 border-red-100 text-red-800"
                )}
              >
                <div className="mt-0.5">
                  {status.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : 
                   status.type === 'warning' ? <AlertCircle className="w-5 h-5" /> : 
                   <XCircle className="w-5 h-5" />}
                </div>
                <div className="flex-1">
                  <p className="text-sm font-bold whitespace-pre-wrap">{status.message}</p>
                </div>
                <button onClick={() => setStatus(null)} className="opacity-50 hover:opacity-100">
                  <X className="w-4 h-4" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <main className="flex-1 overflow-y-auto custom-scrollbar">
            <Routes>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={
                <Dashboard 
                  totalRecordsCount={totalRecordsCount}
                  pendingCount={records.filter(r => r.status === 'pending' || r.status === 'checked').length}
                  completedCount={records.filter(r => r.status === 'done').length}
                  oosCount={records.filter(r => typeof r.remarks === 'string' && r.remarks.includes('WARNING')).length}
                  todayCount={todayRecordsCount}
                />
              } />
              <Route path="/upload" element={
                <FirstOrderFlow 
                  currentStep={currentStep}
                  setCurrentStep={setCurrentStep}
                  mergedData={mergedData}
                  editedMergedData={editedMergedData}
                  saveState={saveFlowState}
                  restoreState={restoreFlowState}
                  abandonState={abandonFlowState}
                  hasSavedState={hasSavedState}
                  isProcessing={processing || isAutoScheduling || isSyncing || isMerging}
                  setStatus={setStatus}
                  renderStep1={() => (
                    <Step1Upload 
                      fileInputRef={fileInputRef}
                      handleFileUpload={handleFileUpload}
                      processing={processing}
                      batchProgress={batchProgress}
                      currentBatchSubStatus={currentBatchSubStatus}
                      elapsedTime={elapsedTime}
                      batchFileStatuses={batchFileStatuses}
                      lastUploadedRecords={lastUploadedRecords}
                      exportToExcel={exportToExcel}
                      setLastUploadedRecords={setLastUploadedRecords}
                      setStatus={setStatus}
                      setShowChannelSelector={setShowChannelSelector}
                      processBatchUpload={processBatchUpload}
                      startOfflineVerification={startOfflineVerification}
                      handleMergerFileChange={handleMergerFileChange}
                      mergerImportFile={mergerImportFile}
                      mergerExportFile={mergerExportFile}
                      startOrderMerge={startOrderMerge}
                      isMerging={isMerging}
                      apiStatus={apiStatus}
                    />
                  )}
                  renderStep2={() => {
                    const step2DataSource = editedMergedData.length > 0 ? editedMergedData : 
                                           (mergedData.length > 0 ? mergedData : 
                                           (lastUploadedRecords.length > 0 ? lastUploadedRecords : records));
                    return (
                      <Step2AutoSchedule 
                        records={step2DataSource}
                        deliveryQuotaRules={deliveryQuotaRules}
                        autoScheduleFirstDate={autoScheduleFirstDate}
                        setAutoScheduleFirstDate={setAutoScheduleFirstDate}
                        handleAutoSchedule={handleAutoSchedule}
                        isAutoScheduling={isAutoScheduling}
                        setShowQuotaManager={setShowQuotaManager}
                        setConfirmAction={setConfirmAction}
                        handleCreateNewOrder={handleCreateNewOrder}
                        exportToExcel={exportToExcel}
                      />
                    );
                  }}
                  renderStep3={() => (
                    <Step3EditablePreview 
                      mergedData={mergedData}
                      editedMergedData={editedMergedData}
                      setEditedMergedData={setEditedMergedData}
                      handleSyncToDatabase={syncMergedToLogistics}
                      resetToOriginalMerged={resetToOriginalMerged}
                      isSyncing={isSyncing}
                      isMerging={isMerging}
                      applyAutoAbbreviation={previewAutoAbbreviation}
                      showAbbrevPreview={showAbbrevPreview}
                      setShowAbbrevPreview={setShowAbbrevPreview}
                      pendingAbbrevChanges={pendingAbbrevChanges}
                      selectedAbbrevChanges={selectedAbbrevChanges}
                      setSelectedAbbrevChanges={setSelectedAbbrevChanges}
                      confirmAbbreviation={confirmAbbreviation}
                      abbrevRules={abbrevRules}
                      abbrevTargetCols={abbrevTargetCols}
                      setAbbrevTargetCols={setAbbrevTargetCols}
                      mergerExportColumns={mergerExportColumns}
                      setShowAbbreviationModal={setShowAbbreviationModal}
                      handleEditOrder={handleEditOrder}
                      handleDeleteOrder={handleDeleteOrder}
                      handleCreateNewOrder={handleCreateNewOrder}
                      exportToExcel={exportToExcel}
                      formatDateForDisplay={formatDateForDisplay}
                    />
                  )}
                  renderStep4={() => (
                    <Step4FinalConfirm 
                      records={editedMergedData}
                      user={user}
                      profileMapping={profileMapping}
                      onFinalConfirm={handleSyncToDatabase}
                      isSyncing={isSyncing}
                    />
                  )}
                  onComplete={(fn) => { (flowSuccessRef as any).current = fn; }}
                  onReset={resetFlow}
                  apiStatus={apiStatus}
                />
              } />
              <Route path="/monitoring" element={
                <MonitoringCenter 
                  {...{
                    userProfile,
                    records,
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
                    shipmentMethods,
                    updateShipmentMethods,
                    newShipmentMethod,
                    setNewShipmentMethod,
                    storeList,
                    updateStoreList,
                    newStoreName,
                    setNewStoreName,
                    csNames,
                    newCsName,
                    setNewCsName,
                    updateCsNames,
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
                  }}
                />
              } />
              <Route path="/invoices" element={
                <Invoices 
                  records={records}
                  totalRecordsCount={totalRecordsCount}
                  currentPage={currentPage}
                  setCurrentPage={setCurrentPage}
                  itemsPerPage={itemsPerPage}
                  onDelete={handleDeleteFromList}
                  onViewProfile={openCustomerProfile}
                  onExport={() => exportToExcel(records, `Invoices_Export_${new Date().toISOString().split('T')[0]}`)}
                  csNames={csNames}
                  onUpdateRecord={handleUpdateRecord}
                  onRefresh={refreshRecords}
                  onLoadMore={loadMore}
                  recordsLimit={recordsLimit}
                  onBatchDelete={batchDelete}
                  onBatchExport={batchExport}
                  onOpenMapping={() => setShowMappingModal(true)}
                />
              } />
              <Route path="/calendar" element={
                <SmartCalendarPage 
                  records={records}
                  user={user}
                  profileMapping={profileMapping}
                  onSelectOrder={(id, data) => openCustomerProfile(data)}
                />
              } />
              <Route path="/waybill" element={
                <Waybill />
              } />
              <Route path="/admin" element={
                <Admin 
                  allowedUsers={allUsers.map(u => u.email)}
                  onAddUser={handleAddUser}
                  onRemoveUser={handleRemoveUser}
                  currentUserEmail={user?.email || ''}
                />
              } />
              <Route path="/history" element={
                <UploadHistory 
                  history={uploadHistory}
                  onExport={(batchRecords) => exportToExcel(batchRecords, `Upload_History_Export_${new Date().toISOString().split('T')[0]}`)}
                  onFixBatch={handleFixBatchData}
                  onDownloadOriginal={handleDownloadOriginalFile}
                  onManualUpload={handleManualUploadBatch}
                  onFixHistory={fixUploadHistory}
                />
              } />
              <Route path="/issues" element={
                <KnownIssues 
                  issues={problemLogs}
                />
              } />
              <Route path="/settings" element={
                <SystemSettings 
                  memoView={memoView}
                  setMemoView={setMemoView}
                  handleCreateMemo={handleCreateMemo}
                  newMemo={newMemo}
                  setNewMemo={setNewMemo}
                  csNames={csNames}
                  memos={memos}
                  toggleMemoStatus={toggleMemoStatus}
                  deleteMemo={deleteMemo}
                  userProfile={userProfile}
                  view={view}
                  setView={setView}
                  adminTab={adminTab}
                  setAdminTab={setAdminTab}
                  handleLogout={handleLogout}
                  apiStatus={apiStatus}
                  apiErrorMessage={apiErrorMessage}
                  checkApiKey={checkApiKey}
                  handleOpenKeySelector={handleOpenKeySelector}
                />
              } />
            </Routes>
          </main>
        </div>
      </div>

      {/* Modals */}
      <AnimatePresence>
        {isDailyReportHistoryOpen && (
          <DailyReportHistory 
            isOpen={isDailyReportHistoryOpen} 
            onClose={() => setIsDailyReportHistoryOpen(false)} 
          />
        )}

        {showAbbreviationModal && (
          <AbbreviationModal 
            isOpen={showAbbreviationModal}
            onClose={() => setShowAbbreviationModal(false)}
            rules={abbrevRules}
            onUpdateRules={setAbbrevRules}
            onUpload={handleAbbrevUpload}
            onSaveDefault={saveDefaultAbbrevRules}
          />
        )}

        {showWaybillEditor && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-[#F5F5F0] w-full max-w-6xl max-h-[90vh] rounded-[32px] shadow-2xl overflow-hidden flex flex-col"
            >
              <div className="p-6 border-b border-black/5 flex items-center justify-between bg-white">
                <h2 className="text-xl font-serif flex items-center gap-3">
                  <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center">
                    <Pencil className="w-5 h-5 text-emerald-600" />
                  </div>
                  運單模板編輯
                </h2>
                <button 
                  onClick={() => setShowWaybillEditor(false)}
                  className="p-2 hover:bg-gray-100 rounded-full transition-colors"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-6">
                <WaybillTemplateEditor />
              </div>
            </motion.div>
          </motion.div>
        )}

        <CustomerProfileModal 
          isOpen={showCustomerProfile}
          record={editableRecord}
          onClose={() => setShowCustomerProfile(false)}
          onUpdate={handleProfileUpdate}
          onSave={saveProfileChanges}
          isSaving={isSavingProfile}
          onAddNewOrder={addNewOrderForCustomer}
          onSelectOrder={handleSelectOrder}
        />

        {showMappingModal && (
          <ProfileMappingModal 
            isOpen={showMappingModal}
            onClose={() => setShowMappingModal(false)}
            availableColumns={getAvailableColumnsForMapping()}
            currentMapping={profileMapping}
            onSave={handleSaveMappingAndFix}
            showRepairButton={true}
            onRepair={handleRepairWithMapping}
            isRepairing={isRepairingMapping}
          />
        )}

        {isAddingUser && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[32px] w-full max-w-md p-8 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-serif">Add New User</h2>
                <button onClick={() => setIsAddingUser(false)} className="p-2 hover:bg-[#F5F5F0] rounded-full transition-colors">
                  <X className="w-6 h-6" />
                </button>
              </div>
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-widest text-[#5A5A40]">Email Address</label>
                  <input 
                    type="email" 
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    placeholder="user@example.com"
                    className="w-full px-4 py-3 bg-[#F5F5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#5A5A40]/20"
                  />
                </div>
                <button 
                  onClick={handleAddUser}
                  disabled={!newUserEmail || processing}
                  className="w-full bg-[#5A5A40] text-white py-4 rounded-xl font-bold hover:bg-[#4A4A30] transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {processing && <Loader2 className="w-4 h-4 animate-spin" />}
                  Add User
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {showHistoryModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[32px] w-full max-w-4xl max-h-[80vh] flex flex-col shadow-2xl overflow-hidden"
            >
              <div className="p-8 border-b border-[#E5E5E0] flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-[#5A5A40] rounded-xl flex items-center justify-center">
                    <History className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-serif">Upload History</h2>
                    <p className="text-xs text-[#5A5A40] opacity-60 uppercase tracking-widest font-bold">Recent session uploads</p>
                  </div>
                </div>
                <button onClick={() => setShowHistoryModal(false)} className="p-2 hover:bg-[#F5F5F0] rounded-full transition-colors">
                  <X className="w-6 h-6" />
                </button>
              </div>
              
              <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
                {lastUploadedRecords.length > 0 ? (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-[#5A5A40]">Showing {lastUploadedRecords.length} records from your current session.</p>
                      <button 
                        onClick={() => exportToExcel(lastUploadedRecords, `Session_History_${new Date().getTime()}`)}
                        className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-emerald-700 transition-all"
                      >
                        <Download className="w-3 h-3" />
                        Export to Excel
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                      {lastUploadedRecords.map((rec, i) => (
                        <div key={rec._uiKey || `upload-${rec.id || 'new'}-${i}`} className={cn(
                          "p-4 rounded-2xl border transition-all",
                          rec.isDuplicate ? "bg-amber-50 border-amber-100" : "bg-[#F5F5F0] border-transparent"
                        )}>
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-50">#{i + 1}</span>
                            {rec.isDuplicate && (
                              <span className="bg-amber-500 text-white px-2 py-0.5 text-[8px] font-bold uppercase rounded">Duplicate</span>
                            )}
                          </div>
                          <p className="font-serif font-bold mb-1">{rec.name || 'Unknown'}</p>
                          <p className="text-xs font-mono text-[#5A5A40] mb-2">{rec.orderId || 'No ID'}</p>
                          <div className="flex flex-wrap gap-1">
                            {getDynamicDeliveryDate(rec) !== '-' && (
                              <span className="text-[9px] bg-white px-2 py-0.5 rounded border border-[#E5E5E0] font-bold text-amber-600">Del: {getDynamicDeliveryDate(rec)}</span>
                            )}
                            {rec.giftList && (
                              <span className="text-[9px] bg-white px-2 py-0.5 rounded border border-[#E5E5E0] font-bold text-purple-600">Gift: {rec.giftList}</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-20 opacity-30">
                    <History className="w-16 h-16 mb-4" />
                    <p className="text-xl font-serif">No recent uploads in this session</p>
                    <p className="text-sm">Upload some invoices to see them here.</p>
                  </div>
                )}
              </div>
              
              <div className="p-6 bg-[#F5F5F0] flex justify-between items-center">
                <button
                  onClick={downloadDailyReport}
                  className="px-4 py-2 bg-[#5A5A40] text-white rounded-lg text-sm font-bold hover:bg-[#4A4A30] transition-all flex items-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  📥 下載每日報表 (Daily Report)
                </button>
                <button 
                  onClick={() => setShowHistoryModal(false)}
                  className="px-8 py-3 bg-gray-200 text-[#5A5A40] rounded-xl font-bold hover:bg-gray-300 transition-colors"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {showBulkStatusModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white rounded-[32px] shadow-2xl w-full max-w-md overflow-hidden"
            >
              <div className="p-8 border-b border-[#F5F5F0] flex items-center justify-between bg-[#F5F5F0]/30">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-emerald-100 rounded-xl">
                    <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-[#5A5A40]">Batch Update Status</h3>
                    <p className="text-xs text-[#5A5A40] opacity-50 font-medium">Updating {selectedOrderIds.size} selected records</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowBulkStatusModal(false)}
                  className="p-2 hover:bg-white rounded-full transition-colors"
                >
                  <X className="w-6 h-6 text-[#5A5A40] opacity-30" />
                </button>
              </div>

              <div className="p-8 space-y-6">
                <div className="space-y-4">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] opacity-50">Select New Status</label>
                  <div className="grid grid-cols-1 gap-3">
                    {(['pending', 'done', 'checked'] as const).map((s) => (
                      <button
                        key={s}
                        onClick={() => setBulkStatus(s)}
                        className={cn(
                          "flex items-center justify-between p-4 rounded-2xl border-2 transition-all text-left",
                          bulkStatus === s 
                            ? "bg-emerald-50 border-emerald-500 text-emerald-700" 
                            : "bg-white border-[#F5F5F0] text-[#5A5A40] hover:border-emerald-200"
                        )}
                      >
                        <div className="flex items-center gap-3">
                          <div className={cn(
                            "w-3 h-3 rounded-full",
                            s === 'done' ? "bg-emerald-500" : s === 'pending' ? "bg-amber-500" : "bg-blue-500"
                          )} />
                          <span className="font-bold capitalize">{s}</span>
                        </div>
                        {bulkStatus === s && <Check className="w-5 h-5" />}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-3 pt-4">
                  <button 
                    onClick={() => setShowBulkStatusModal(false)}
                    className="flex-1 px-6 py-3 bg-[#F5F5F0] text-[#5A5A40] rounded-2xl font-bold hover:bg-[#E5E5E0] transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    onClick={handleBulkStatusUpdate}
                    disabled={isUpdatingBulk}
                    className="flex-[2] px-6 py-3 bg-emerald-600 text-white rounded-2xl font-bold hover:bg-emerald-700 transition-colors shadow-lg shadow-emerald-600/20 disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {isUpdatingBulk ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
                    Update {selectedOrderIds.size} Records
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}

        {showTimeTreeModal && (
          <TimeTreeModal 
            isOpen={showTimeTreeModal}
            onClose={() => setShowTimeTreeModal(false)}
            user={user}
            records={records}
            profileMapping={profileMapping}
            onSuccess={fetchTotalCount}
            onDataChange={(imp, exp) => {
              setTimeTreeImportData(imp);
              setTimeTreeExportData(exp);
            }}
          />
        )}

        {showChannelSelector && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[32px] w-full max-w-md p-8 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-serif">Select Channel</h2>
                <button onClick={() => setShowChannelSelector(null)} className="p-2 hover:bg-[#F5F5F0] rounded-full">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-[#5A5A40] mb-8">Please choose the sales channel for these {showChannelSelector.files.length} invoice(s).</p>
              
              <div className="grid grid-cols-1 gap-4">
                <button 
                  onClick={() => {
                    processBatchUpload(showChannelSelector.files, 'website');
                    setShowChannelSelector(null);
                  }}
                  className="flex items-center justify-between p-6 bg-[#F5F5F0] rounded-2xl hover:bg-[#E5E5E0] transition-all group"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center shadow-sm">
                      <Globe className="w-6 h-6 text-[#5A5A40]" />
                    </div>
                    <div className="text-left">
                      <p className="font-bold">Website Channel</p>
                      <p className="text-xs text-[#5A5A40] opacity-60">Standard online orders</p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 opacity-0 group-hover:opacity-100 transition-opacity" />
                </button>

                <button 
                  onClick={() => {
                    if (showChannelSelector.files.length === 1) {
                      startOfflineVerification(showChannelSelector.files[0]);
                    } else {
                      processBatchUpload(showChannelSelector.files, 'offline');
                    }
                    setShowChannelSelector(null);
                  }}
                  className="flex items-center justify-between p-6 bg-[#F5F5F0] rounded-2xl hover:bg-[#E5E5E0] transition-all group"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center shadow-sm">
                      <Store className="w-6 h-6 text-[#5A5A40]" />
                    </div>
                    <div className="text-left">
                      <p className="font-bold">Offline Stores</p>
                      <p className="text-xs text-[#5A5A40] opacity-60">Physical store invoices with verification</p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 opacity-0 group-hover:opacity-100 transition-opacity" />
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {offlineVerification && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[32px] w-full max-w-4xl max-h-[90vh] overflow-hidden shadow-2xl flex flex-col"
            >
              <div className="p-8 border-b border-[#E5E5E0] flex items-center justify-between shrink-0">
                <div>
                  <h2 className="text-2xl font-serif">Offline Store Verification</h2>
                  <p className="text-sm text-[#5A5A40] opacity-60">Compare AI extraction with manual entry</p>
                </div>
                <button onClick={() => setOfflineVerification(null)} className="p-2 hover:bg-[#F5F5F0] rounded-full">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
                {offlineVerification.isProcessing ? (
                  <div className="flex flex-col items-center justify-center py-20 gap-4">
                    <Loader2 className="w-12 h-12 animate-spin text-[#5A5A40]" />
                    <p className="font-medium">AI is recognizing invoice data...</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                    {/* Left: AI Data */}
                    <div className="space-y-6">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#5A5A40] opacity-60">
                        <Brain className="w-4 h-4" />
                        AI Recognized Data
                      </div>
                      <div className="bg-[#F5F5F0] rounded-2xl p-6 space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <p className="text-[10px] uppercase font-bold opacity-40">Channel</p>
                            <p className="font-medium capitalize">{offlineVerification.aiData?.channel || '---'}</p>
                          </div>
                          <div>
                            <p className="text-[10px] uppercase font-bold opacity-40">Customer Name</p>
                            <p className="font-medium">{offlineVerification.aiData?.name || '---'}</p>
                          </div>
                          <div>
                            <p className="text-[10px] uppercase font-bold opacity-40">Phone</p>
                            <p className="font-medium">{offlineVerification.aiData?.phone || '---'}</p>
                          </div>
                          <div>
                            <p className="text-[10px] uppercase font-bold opacity-40">Order ID</p>
                            <p className="font-medium">{offlineVerification.aiData?.orderId || '---'}</p>
                          </div>
                          <div>
                            <p className="text-[10px] uppercase font-bold opacity-40">Date</p>
                            <p className="font-medium">{offlineVerification.aiData?.orderDate || '---'}</p>
                          </div>
                          <div>
                            <p className="text-[10px] uppercase font-bold opacity-40">Store Address</p>
                            <p className="font-medium text-xs">{offlineVerification.aiData?.address || '---'}</p>
                          </div>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase font-bold opacity-40">Products</p>
                          <ul className="text-sm space-y-1 mt-1">
                            {offlineVerification.aiData?.orderProductName1 && <li>• {offlineVerification.aiData.orderProductName1} ({offlineVerification.aiData.orderProductQTY1})</li>}
                            {offlineVerification.aiData?.orderProductName2 && <li>• {offlineVerification.aiData.orderProductName2} ({offlineVerification.aiData.orderProductQTY2})</li>}
                            {offlineVerification.aiData?.orderProductName3 && <li>• {offlineVerification.aiData.orderProductName3} ({offlineVerification.aiData.orderProductQTY3})</li>}
                          </ul>
                        </div>
                      </div>
                    </div>

                    {/* Right: Manual Edit Form */}
                    <div className="space-y-6">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#5A5A40] opacity-60">
                        <Edit3 className="w-4 h-4" />
                        Order Profile & Details
                      </div>
                      
                      <div className="space-y-6">
                        {/* Channel Selection */}
                        <div className="space-y-3">
                          <label className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40]">Channel</label>
                          <div className="flex gap-2">
                            <button 
                              onClick={() => setOfflineVerification(prev => prev ? { ...prev, aiData: { ...prev.aiData, channel: 'website' } } : null)}
                              className={cn(
                                "flex-1 py-2 rounded-xl text-xs font-bold border transition-all",
                                offlineVerification.aiData.channel === 'website' 
                                  ? "bg-[#5A5A40] text-white border-[#5A5A40]" 
                                  : "bg-white text-[#5A5A40] border-[#E5E5E0] hover:bg-[#F5F5F0]"
                              )}
                            >
                              Website
                            </button>
                            <button 
                              onClick={() => setOfflineVerification(prev => prev ? { ...prev, aiData: { ...prev.aiData, channel: 'offline' } } : null)}
                              className={cn(
                                "flex-1 py-2 rounded-xl text-xs font-bold border transition-all",
                                offlineVerification.aiData.channel === 'offline' 
                                  ? "bg-[#5A5A40] text-white border-[#5A5A40]" 
                                  : "bg-white text-[#5A5A40] border-[#E5E5E0] hover:bg-[#F5F5F0]"
                              )}
                            >
                              Store
                            </button>
                          </div>
                        </div>

                        {/* Order Items Section */}
                        <div className="space-y-4">
                          <h3 className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] border-b border-[#E5E5E0] pb-2">Order Items</h3>
                          <div className="grid grid-cols-1 gap-3">
                            {[1, 2, 3, 4, 5].map(i => {
                              const fieldName = i === 5 ? 'orderProductName5' : `orderProductName${i}`;
                              const qtyName = i === 5 ? 'orderProductQTY5' : `orderProductQTY${i}`;
                              const options = getPackageOptions(offlineVerification.aiData[fieldName] || '');
                              
                              return (
                                <div key={`order-item-${i}`} className="space-y-2 p-3 bg-white border border-[#E5E5E0] rounded-xl shadow-sm">
                                  <div className="flex items-center gap-3">
                                    <input 
                                      type="checkbox"
                                      className="w-4 h-4 rounded border-[#5A5A40] text-[#5A5A40] focus:ring-[#5A5A40]"
                                    />
                                    <div className="flex-1 space-y-1">
                                      <label className="text-[9px] font-bold uppercase opacity-50">Product {i}</label>
                                      <input 
                                        type="text"
                                        value={offlineVerification.aiData[fieldName] || ''}
                                        onChange={(e) => {
                                          const mapped = mapProductName(e.target.value);
                                          setOfflineVerification(prev => prev ? { ...prev, aiData: { ...prev.aiData, [fieldName]: mapped } } : null);
                                        }}
                                        className="w-full px-3 py-2 bg-[#F5F5F0] rounded-lg text-xs"
                                        placeholder={`Product ${i}`}
                                      />
                                    </div>
                                    <div className="flex-1 space-y-1">
                                      <label className="text-[9px] font-bold uppercase opacity-50">QTY</label>
                                      <div className="flex gap-1">
                                        <input 
                                          type="number"
                                          value={offlineVerification.aiData[qtyName] || 0}
                                          onChange={(e) => setOfflineVerification(prev => prev ? { ...prev, aiData: { ...prev.aiData, [qtyName]: parseInt(e.target.value) || 0 } } : null)}
                                          className="flex-1 px-3 py-2 bg-[#F5F5F0] rounded-lg text-xs"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => setOfflineVerification(prev => prev ? { 
                                            ...prev, 
                                            productUnits: { ...prev.productUnits, [i]: prev.productUnits[i] === '盒' ? '包' : '盒' } 
                                          } : null)}
                                          className="px-2 py-2 bg-[#5A5A40] text-white rounded-lg text-[10px] font-bold min-w-[32px]"
                                        >
                                          {offlineVerification.productUnits[i]}
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                  
                                  {options && (
                                    <div className="pl-7 space-y-1.5">
                                      <p className="text-[8px] font-bold uppercase text-[#5A5A40] opacity-40">Quick Select Package:</p>
                                      <div className="flex flex-col gap-1">
                                        {options.map((opt, idx) => (
                                          <button
                                            key={`opt-${i}-${idx}`}
                                            type="button"
                                            onClick={() => {
                                              setOfflineVerification(prev => prev ? { ...prev, aiData: { ...prev.aiData, [fieldName]: opt } } : null);
                                            }}
                                            className="text-left text-[10px] py-1 px-2 hover:bg-[#F5F5F0] rounded transition-colors border border-transparent hover:border-[#E5E5E0]"
                                          >
                                            {opt}
                                          </button>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div className="space-y-4">
                          <h3 className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] border-b border-[#E5E5E0] pb-2">Customer Details</h3>
                          <div className="grid grid-cols-1 gap-4">
                            <div className="space-y-1">
                              <label className="text-[9px] font-bold uppercase opacity-50">Customer Name</label>
                              <input 
                                type="text" 
                                value={offlineVerification.aiData.name || ''}
                                onChange={(e) => setOfflineVerification(prev => prev ? { ...prev, aiData: { ...prev.aiData, name: e.target.value } } : null)}
                                className="w-full px-3 py-2 bg-[#F5F5F0] rounded-lg text-xs"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[9px] font-bold uppercase opacity-50">Phone</label>
                              <div className="flex gap-2">
                                <input 
                                  type="text" 
                                  value={offlineVerification.aiData.countryCode || '852'}
                                  onChange={(e) => setOfflineVerification(prev => prev ? { ...prev, aiData: { ...prev.aiData, countryCode: e.target.value } } : null)}
                                  className="w-16 px-3 py-2 bg-[#F5F5F0] rounded-lg text-xs"
                                />
                                <input 
                                  type="text" 
                                  value={offlineVerification.aiData.phone || ''}
                                  onChange={(e) => setOfflineVerification(prev => prev ? { ...prev, aiData: { ...prev.aiData, phone: e.target.value } } : null)}
                                  className="flex-1 px-3 py-2 bg-[#F5F5F0] rounded-lg text-xs"
                                />
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              <div className="space-y-1">
                                <label className="text-[9px] font-bold uppercase opacity-50">Order ID</label>
                                <input 
                                  type="text" 
                                  value={offlineVerification.aiData.orderId || ''}
                                  onChange={(e) => setOfflineVerification(prev => prev ? { ...prev, aiData: { ...prev.aiData, orderId: e.target.value } } : null)}
                                  className="w-full px-3 py-2 bg-[#F5F5F0] rounded-lg text-xs"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-bold uppercase opacity-50">Order Date</label>
                                <input 
                                  type="date" 
                                  value={offlineVerification.aiData.orderDate || ''}
                                  onChange={(e) => setOfflineVerification(prev => prev ? { ...prev, aiData: { ...prev.aiData, orderDate: e.target.value } } : null)}
                                  className="w-full px-3 py-2 bg-[#F5F5F0] rounded-lg text-xs"
                                />
                              </div>
                            </div>
                            <div className="space-y-1">
                              <label className="text-[9px] font-bold uppercase opacity-50">Address</label>
                              <textarea 
                                value={offlineVerification.aiData.address || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setOfflineVerification(prev => prev ? { 
                                    ...prev, 
                                    aiData: { 
                                      ...prev.aiData, 
                                      address: val,
                                      shipLocation1: val 
                                    } 
                                  } : null);
                                }}
                                className="w-full px-3 py-2 bg-[#F5F5F0] rounded-lg text-xs min-h-[60px]"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="space-y-4">
                          <h3 className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40] border-b border-[#E5E5E0] pb-2">Shipping Info (Stage 1)</h3>
                          <div className="grid grid-cols-1 gap-4">
                            <div className="grid grid-cols-2 gap-3">
                              <div className="space-y-1">
                                <label className="text-[9px] font-bold uppercase opacity-50">Method</label>
                                <select 
                                  value={offlineVerification.aiData.shipMethod1 || ''}
                                  onChange={(e) => setOfflineVerification(prev => prev ? { ...prev, aiData: { ...prev.aiData, shipMethod1: e.target.value } } : null)}
                                  className="w-full px-3 py-2 bg-[#F5F5F0] rounded-lg text-xs"
                                >
                                  <option value="">Select Method</option>
                                  <option value="SF">SF</option>
                                  <option value="Store">Store</option>
                                  <option value="其他">其他</option>
                                </select>
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-bold uppercase opacity-50">Ship Date</label>
                                <input 
                                  type="date" 
                                  value={offlineVerification.aiData.shipDate1 || ''}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setOfflineVerification(prev => {
                                      if (!prev) return null;
                                      const updated = calculateShipRemaining({ ...prev.aiData, shipDate1: val });
                                      return { ...prev, aiData: updated };
                                    });
                                  }}
                                  className="w-full px-3 py-2 bg-[#F5F5F0] rounded-lg text-xs"
                                />
                              </div>
                            </div>
                            <div className="space-y-1">
                              <label className="text-[9px] font-bold uppercase opacity-50">Location</label>
                              <input 
                                type="text" 
                                value={offlineVerification.aiData.shipLocation1 || ''}
                                onChange={(e) => setOfflineVerification(prev => prev ? { ...prev, aiData: { ...prev.aiData, shipLocation1: e.target.value } } : null)}
                                className="w-full px-3 py-2 bg-[#F5F5F0] rounded-lg text-xs"
                                placeholder="Store Location"
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              <div className="space-y-1">
                                <label className="text-[9px] font-bold uppercase opacity-50">SHIPTOTAL</label>
                                <input 
                                  type="number" 
                                  value={offlineVerification.aiData.shipTotal || 0}
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value) || 0;
                                    setOfflineVerification(prev => {
                                      if (!prev) return null;
                                      const updated = calculateShipRemaining({ ...prev.aiData, shipTotal: val });
                                      return { ...prev, aiData: updated };
                                    });
                                  }}
                                  className="w-full px-3 py-2 bg-[#F5F5F0] rounded-lg text-xs"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-bold uppercase opacity-50">Remaining Inventory</label>
                                <div className="flex gap-1">
                                  <input 
                                    type="text" 
                                    placeholder="Prod"
                                    value={offlineVerification.aiData.productRemaining1 || ''}
                                    onChange={(e) => setOfflineVerification(prev => prev ? { ...prev, aiData: { ...prev.aiData, productRemaining1: e.target.value } } : null)}
                                    className="flex-1 px-2 py-2 bg-[#F5F5F0] rounded-lg text-[10px]"
                                  />
                                  <input 
                                    type="text" 
                                    placeholder="Ship"
                                    value={offlineVerification.aiData.shipRemaining1 || ''}
                                    onChange={(e) => setOfflineVerification(prev => prev ? { ...prev, aiData: { ...prev.aiData, shipRemaining1: e.target.value } } : null)}
                                    className="flex-1 px-2 py-2 bg-[#F5F5F0] rounded-lg text-[10px]"
                                  />
                                </div>
                              </div>
                            </div>
                            <div className="space-y-1">
                              <label className="text-[9px] font-bold uppercase opacity-50">Gift Selection</label>
                              <input 
                                type="text" 
                                value={offlineVerification.aiData.gift1 || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setOfflineVerification(prev => prev ? { 
                                    ...prev, 
                                    aiData: { 
                                      ...prev.aiData, 
                                      gift1: val,
                                      giftList: val 
                                    } 
                                  } : null);
                                }}
                                className="w-full px-3 py-2 bg-[#F5F5F0] rounded-lg text-xs"
                                placeholder="Enter gift selection..."
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              <div className="space-y-1">
                                <label className="text-[9px] font-bold uppercase opacity-50">Gifts</label>
                                <input 
                                  type="text" 
                                  value={offlineVerification.aiData.giftList || ''}
                                  onChange={(e) => setOfflineVerification(prev => prev ? { ...prev, aiData: { ...prev.aiData, giftList: e.target.value, gift1: e.target.value } } : null)}
                                  className="w-full px-3 py-2 bg-[#F5F5F0] rounded-lg text-xs"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-bold uppercase opacity-50">Special Notes</label>
                                <input 
                                  type="text" 
                                  value={offlineVerification.aiData.remarks || ''}
                                  onChange={(e) => setOfflineVerification(prev => prev ? { ...prev, aiData: { ...prev.aiData, remarks: e.target.value } } : null)}
                                  className="w-full px-3 py-2 bg-[#F5F5F0] rounded-lg text-xs"
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="p-8 border-t border-[#E5E5E0] bg-[#F5F5F0]/30 flex justify-end gap-4 shrink-0">
                <button 
                  onClick={() => setOfflineVerification(null)}
                  className="px-6 py-3 bg-white border border-[#E5E5E0] text-[#1A1A1A] rounded-xl font-bold hover:bg-[#F5F5F0] transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleOfflineSave}
                  disabled={offlineVerification.isProcessing || !offlineVerification.aiData}
                  className="px-8 py-3 bg-[#5A5A40] text-white rounded-xl font-bold hover:bg-[#4A4A30] transition-colors disabled:opacity-50 disabled:pointer-events-none shadow-lg shadow-[#5A5A40]/20"
                >
                  Verify & Save Record
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {confirmAction && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[32px] w-full max-w-md p-8 shadow-2xl text-center"
            >
              <div className={cn(
                "w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-6",
                (confirmAction.title.includes("Delete") || confirmAction.title.includes("刪除")) ? "bg-red-50" : "bg-blue-50"
              )}>
                <AlertCircle className={cn(
                  "w-8 h-8",
                  (confirmAction.title.includes("Delete") || confirmAction.title.includes("刪除")) ? "text-red-500" : "text-blue-500"
                )} />
              </div>
              <h2 className="text-2xl font-serif mb-2">{confirmAction.title}</h2>
              <div className="max-h-[40vh] overflow-y-auto mb-8 pr-2 custom-scrollbar">
                <p className="text-[#5A5A40] whitespace-pre-wrap text-left">{confirmAction.message}</p>
              </div>
              <div className={cn(
                "grid gap-4",
                confirmAction.title === 'Upload Complete' ? "grid-cols-1" : "grid-cols-2"
              )}>
                {confirmAction.title !== 'Upload Complete' && (
                  <button 
                    onClick={() => setConfirmAction(null)}
                    className="py-3 bg-[#F5F5F0] text-[#1A1A1A] rounded-xl font-bold hover:bg-[#E5E5E0] transition-colors"
                  >
                    Cancel
                  </button>
                )}
                <button 
                  onClick={async () => {
                    const currentAction = confirmAction;
                    try {
                      await currentAction.onConfirm();
                    } catch (error) {
                      console.error('[ConfirmAction] onConfirm failed:', error);
                    } finally {
                      setConfirmAction(prev => prev === currentAction ? null : prev);
                    }
                  }}
                  className={cn(
                    "py-3 text-white rounded-xl font-bold transition-colors",
                    confirmAction.title.includes("Delete") ? "bg-red-500 hover:bg-red-600" : "bg-blue-500 hover:bg-blue-600"
                  )}
                >
                  {confirmAction.title === 'Upload Complete' ? 'OK' : 'Confirm'}
                </button>
              </div>
            </motion.div>
          </div>
        )}





        {/* Edit Record Modal - REMOVED, unified with Customer Profile */}





      </AnimatePresence>
    </>
  );
}