import * as XLSX from 'xlsx';

export interface ExcelProductData {
  date: string;
  name: string;
  qty: number;
  unit: string;
  isSpecial: boolean;
  customerCount: number;
}

/**
 * 匯出單日備貨統計到 Excel
 */
export const exportDailyStatsToExcel = async (date: string, dailyProducts: ExcelProductData[]) => {
  // 準備 Excel 數據
  const worksheetData = dailyProducts.map(product => ({
    '日期': product.date,
    '產品名稱': product.name,
    '數量': product.qty,
    '量詞': product.unit,
    '特別款': product.isSpecial ? '是' : '否',
    '客戶數': product.customerCount || 0
  }));
  
  // 建立工作表
  const ws = XLSX.utils.json_to_sheet(worksheetData);
  
  // 設定標題行加粗 (雖然 json_to_sheet 不直接支援樣式，但我們可以設定列寬等)
  const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
  
  // 設定列寬
  ws['!cols'] = [
    { wch: 12 }, // 日期
    { wch: 40 }, // 產品名稱
    { wch: 8 },  // 數量
    { wch: 8 },  // 量詞
    { wch: 8 },  // 特別款
    { wch: 8 }   // 客戶數
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, date);
  
  // 下載檔案
  XLSX.writeFile(wb, `備貨統計_${date}.xlsx`);
};

/**
 * 匯出多日備貨統計到 Excel (每個日期一個工作表)
 */
export const exportMonthlyStatsToExcel = async (year: number, month: number, monthlyData: { date: string, products: ExcelProductData[] }[]) => {
  const wb = XLSX.utils.book_new();
  
  // 按照日期排序
  const sortedData = [...monthlyData].sort((a, b) => a.date.localeCompare(b.date));

  sortedData.forEach(dayData => {
    if (dayData.products.length === 0) return;

    const worksheetData = dayData.products.map(product => ({
      '日期': product.date,
      '產品名稱': product.name,
      '數量': product.qty,
      '量詞': product.unit,
      '特別款': product.isSpecial ? '是' : '否',
      '客戶數': product.customerCount || 0
    }));

    const ws = XLSX.utils.json_to_sheet(worksheetData);
    
    // 設定列寬
    ws['!cols'] = [
      { wch: 12 }, { wch: 40 }, { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 8 }
    ];

    // 工作表名稱不能超過 31 個字元，且不能包含特殊字符
    // 這裡使用 MM-DD 格式
    const sheetName = dayData.date.split('-').slice(1).join('-');
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  });
  
  if (wb.SheetNames.length === 0) {
    console.warn("No data to export for the selected month.");
    return;
  }

  XLSX.writeFile(wb, `備貨統計_${year}_${String(month).padStart(2, '0')}.xlsx`);
};
