import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const parseDateToYYYYMMDD = (value: any): string | null => {
  if (!value) return null;
  
  // Excel serial number
  if (typeof value === 'number' && value > 40000 && value < 60000) {
    const date = new Date(Math.round((value - 25569) * 86400 * 1000));
    return date.toISOString().split('T')[0];
  }
  
  // Firestore Timestamp
  if (value && typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
    return value.toDate().toISOString().split('T')[0];
  }
  
  // String processing
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;

    // Already YYYY-MM-DD
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
      return trimmed.split('T')[0];
    }

    // Handle DD/MM/YYYY or MM/DD/YYYY or YYYY/MM/DD
    const replaced = trimmed.replace(/\//g, '-');
    const parsed = new Date(replaced);
    if (!isNaN(parsed.getTime())) {
      return parsed.toISOString().split('T')[0];
    }
  }

  // Last resort: try Date constructor
  const finalParsed = new Date(value);
  if (!isNaN(finalParsed.getTime())) {
    return finalParsed.toISOString().split('T')[0];
  }
  
  return 'invalid_date';
};

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const formatDateForDisplay = (value: any): string => {
  if (!value) return '';
  
  // Excel 序列號轉換
  if (typeof value === 'number' && value > 40000 && value < 60000) {
    const date = new Date(Math.round((value - 25569) * 86400 * 1000));
    return date.toISOString().split('T')[0];
  }
  
  // Firestore Timestamp
  if (value && typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
    return value.toDate().toISOString().split('T')[0];
  }
  
  // 字串格式
  if (typeof value === 'string') {
    // 已經是 YYYY-MM-DD
    if (/^\d{4}-\d{2}-\d{2}/.test(value)) {
      return value.split('T')[0];
    }
    // 嘗試轉換
    const parsed = new Date(value);
    if (!isNaN(parsed.getTime())) {
      return parsed.toISOString().split('T')[0];
    }
  }
  
  return String(value);
};
