import { format, isAfter, parseISO, isValid, differenceInDays } from 'date-fns';

export interface Anomaly {
  code: string;
  message: string;
  severity: 'error' | 'warning';
}

export const ANOMALY_RULES = {
  // Order Data
  M01: { message: '訂單編號格式異常，請檢查', severity: 'error' },
  M02: { message: '訂單編號與其他訂單重複', severity: 'error' },
  M03: { message: '訂單日期格式錯誤', severity: 'error' },
  M04: { message: '訂單日期為未來日期', severity: 'warning' },
  M05: { message: '訂單日期為空', severity: 'error' },
  M06: { message: '客戶姓名為空', severity: 'error' },
  M07: { message: '客戶姓名包含數字', severity: 'warning' },
  M08: { message: '客戶姓名過短', severity: 'warning' },
  M09: { message: '客戶姓名過長', severity: 'warning' },
  M10: { message: '電話格式錯誤（應為8位數字）', severity: 'error' },
  M11: { message: '電話包含字母', severity: 'error' },
  M12: { message: '電話為空', severity: 'error' },
  M13: { message: '地址為空', severity: 'error' },
  M14: { message: '地址缺少地區（香港/九龍/新界）', severity: 'warning' },
  M15: { message: '地址缺少大廈/樓/座/室', severity: 'warning' },
  M16: { message: '地址包含亂碼字符', severity: 'warning' },
  M17: { message: 'Channel 值異常（應為 online/offline）', severity: 'warning' },

  // Product Data
  P01: { message: '產品名稱缺失，請補充', severity: 'error' },
  P02: { message: '產品數量缺失，請補充', severity: 'error' },
  P03: { message: '產品數量不是數字', severity: 'error' },
  P04: { message: '產品數量應大於0', severity: 'error' },
  P05: { message: '產品數量異常大，請確認', severity: 'warning' },
  P06: { message: '產品名稱包含亂碼', severity: 'warning' },
  P07: { message: '產品名稱過短', severity: 'warning' },
  P08: { message: '產品名稱過長', severity: 'warning' },
  P09: { message: '同一訂單內產品名稱重複', severity: 'warning' },
  P10: { message: '量詞缺失，請補充（盒/包）', severity: 'warning' },
  P11: { message: '量詞與歷史記錄不一致', severity: 'warning' },

  // Shipment Data
  S01: { message: '發貨日期為空，請設定', severity: 'error' },
  S02: { message: '發貨日期格式錯誤', severity: 'error' },
  S03: { message: '發貨日期為未來日期', severity: 'warning' },
  S04: { message: '發貨日期已逾期，請跟進', severity: 'warning' },
  S05: { message: '發貨方式異常（應為 SF/Store）', severity: 'warning' },
  S06: { message: '門市地點為空，請選擇', severity: 'error' },
  S07: { message: '發貨產品不在訂單產品中', severity: 'error' },
  S08: { message: '發貨數量超過尚餘量，請調整', severity: 'error' },
  S09: { message: '發貨數量應大於0', severity: 'error' },
  S10: { message: '發貨數量不是數字', severity: 'error' },
  S11: { message: '順豐單號格式異常', severity: 'warning' },
  S12: { message: '順豐單號缺失', severity: 'warning' },
  S13: { message: '發貨狀態異常（應為 pending/done）', severity: 'warning' },
  S14: { message: '發貨階段跳躍（缺少前一階段）', severity: 'error' },

  // Timing
  T01: { message: '第一次發貨已逾期，請跟進', severity: 'warning' },
  T02: { message: '請設定第二次發貨日期', severity: 'warning' },
  T03: { message: '請設定第三次發貨日期', severity: 'warning' },
  T04: { message: '請設定第四次發貨日期', severity: 'warning' },

  // Integrity
  I01: { message: '缺少必填欄位（姓名/電話/地址/訂單編號）', severity: 'error' },
  I02: { message: '訂單完全無產品，請補充', severity: 'error' },
  I03: { message: '有產品但無發貨記錄', severity: 'warning' },
  I04: { message: '發貨階段無產品，請補充', severity: 'error' },
} as const;

export type AnomalyCode = keyof typeof ANOMALY_RULES;

export function detectAnomalies(order: any, allOrders: any[] = []): Anomaly[] {
  const anomalies: Anomaly[] = [];
  const today = new Date();

  const addAnomaly = (code: AnomalyCode) => {
    const rule = ANOMALY_RULES[code];
    anomalies.push({ code, ...rule });
  };

  // Helper to get value from lowercase or legacy field
  const getVal = (field: string) => order[field.toLowerCase()] !== undefined ? order[field.toLowerCase()] : order[field];

  const orderid = String(getVal('orderid') || getVal('orderId') || '').trim();
  const orderdate = getVal('orderdate') || getVal('orderDate');
  const name = getVal('name') || getVal('Name');
  const phoneRaw = getVal('phone') || getVal('Phone');
  const phone = String(phoneRaw || '').replace(/'/g, '').replace(/\s/g, '').replace(/[^\d+]/g, '').trim();
  const address = getVal('address') || getVal('Address');
  const channel = getVal('channel') || getVal('Channel');
  const shiptotal = Number(getVal('shiptotal') || getVal('shipTotal') || 0);

  // --- M: Order Data ---
  if (!orderid) addAnomaly('M05');
  else {
    if (!/^[A-Z0-9-]+$/i.test(orderid)) addAnomaly('M01');
    if (allOrders.filter(o => {
      if (o.id === order.id) return false;
      const oOrderId = String(o.orderid || o.orderId || '').trim();
      const oPhone = String(o.phone || o.Phone || '').replace(/'/g, '').replace(/\s/g, '').replace(/[^\d+]/g, '').trim();
      return oOrderId === orderid && oPhone === phone;
    }).length > 0) addAnomaly('M02');
  }

  if (!orderdate) addAnomaly('M05');
  else {
    const d = typeof orderdate === 'string' ? parseISO(orderdate) : new Date(orderdate);
    if (!isValid(d)) addAnomaly('M03');
    else if (isAfter(d, today)) addAnomaly('M04');
  }

  if (!name) addAnomaly('M06');
  else {
    if (/\d/.test(name)) addAnomaly('M07');
    if (name.length < 2) addAnomaly('M08');
    if (name.length > 50) addAnomaly('M09');
    if (/[^\u4e00-\u9fa5a-zA-Z\s\.]/.test(name)) addAnomaly('M16');
  }

  if (!phone) addAnomaly('M12');
  else {
    const cleanPhone = String(phone).replace(/\s/g, '');
    if (/[a-zA-Z]/.test(cleanPhone)) addAnomaly('M11');
    if (!/^\d{8}$/.test(cleanPhone)) addAnomaly('M10');
  }

  if (!address) addAnomaly('M13');
  else {
    const addr = address;
    if (!/(香港|九龍|新界|HK|KLN|NT)/i.test(addr)) addAnomaly('M14');
    if (!/(大廈|樓|座|室|Flat|Floor|Block|Building|Estate|Court|House)/i.test(addr)) addAnomaly('M15');
    if (/[^\u4e00-\u9fa5a-zA-Z0-9\s\-\,\.\(\)\#\/]/.test(addr)) addAnomaly('M16');
  }

  if (channel && !['online', 'offline'].includes(channel.toLowerCase())) addAnomaly('M17');

  if (!name || !phone || !address || !orderid) addAnomaly('I01');

  // --- P: Product Data ---
  let hasAnyProduct = false;
  const productNames = new Set<string>();
  const orderProducts: { name: string, qty: number }[] = [];

  for (let i = 1; i <= 20; i++) {
    const pName = order[`orderproductname${i}`] || order[`OrderProductName${i}`] || order[`orderProductName${i}`];
    const pQty = order[`orderproductqty${i}`] || order[`OrderProductQTY${i}`] || order[`orderProductQTY${i}`];
    const pUnit = order[`orderproductunit${i}`] || order[`OrderProductUnit${i}`] || order[`orderProductUnit${i}`];

    if (pName || pQty) {
      hasAnyProduct = true;
      if (!pName) addAnomaly('P01');
      else {
        if (/[^\u4e00-\u9fa5a-zA-Z0-9\s\-\(\)\*]/.test(pName)) addAnomaly('P06');
        if (pName.length < 2) addAnomaly('P07');
        if (pName.length > 100) addAnomaly('P08');
        if (productNames.has(pName)) addAnomaly('P09');
        productNames.add(pName);
      }

      if (!pQty) addAnomaly('P02');
      else {
        const nQty = Number(pQty);
        if (isNaN(nQty)) addAnomaly('P03');
        else if (nQty <= 0) addAnomaly('P04');
        else if (nQty > 1000) addAnomaly('P05');
        if (!isNaN(nQty) && pName) orderProducts.push({ name: pName, qty: nQty });
      }
      if (!pUnit) addAnomaly('P10');
    }
  }
  if (!hasAnyProduct) addAnomaly('I02');

  // --- S: Shipment Data ---
  let lastShipmentIndex = 0;
  for (let i = 1; i <= 10; i++) {
    const sDate = order[`shipdate${i}`] || order[`shipDate${i}`];
    const sMethod = order[`shipmethod${i}`] || order[`shipMethod${i}`];
    const sLocation = order[`shiplocation${i}`] || order[`shipLocation${i}`];
    const sStatus = order[`status${i}`];
    const sTracking = order[`sfnumber${i}`] || order[`sfNumber${i}`] || order[`shipTracking${i}`];
    
    let hasShipmentProducts = false;
    const shipmentProducts: { name: string, qty: number }[] = [];
    for (let j = 1; j <= 20; j++) {
      const spName = order[`${i}shipproducts${j}`];
      const spQty = order[`${i}shipproductsqty${j}`];
      if (spName) {
        hasShipmentProducts = true;
        const nQty = Number(spQty);
        shipmentProducts.push({ name: spName, qty: isNaN(nQty) ? 0 : nQty });
        
        // S07: Check if product exists in order
        if (!productNames.has(spName)) addAnomaly('S07');
        
        // S10, S09
        if (isNaN(nQty)) addAnomaly('S10');
        else if (nQty <= 0) addAnomaly('S09');
      }
    }

    if (sDate || sMethod || sLocation || hasShipmentProducts) {
      if (i > lastShipmentIndex + 1 && lastShipmentIndex !== 0) addAnomaly('S14');
      lastShipmentIndex = i;

      if (!sDate) addAnomaly('S01');
      else {
        const d = typeof sDate === 'string' ? parseISO(sDate) : new Date(sDate);
        if (!isValid(d)) addAnomaly('S02');
        else if (isAfter(d, today)) addAnomaly('S03');
        else if (differenceInDays(today, d) > 0 && sStatus !== 'done') addAnomaly('S04');
      }

      if (sMethod) {
        const m = sMethod.toLowerCase();
        if (!['sf', 'store', '順豐', '門市', '自取'].some(x => m.includes(x))) addAnomaly('S05');
        if ((m.includes('store') || m.includes('門市') || m.includes('自取')) && !sLocation) addAnomaly('S06');
        if (m.includes('sf') || m.includes('順豐')) {
          if (!sTracking) addAnomaly('S12');
          else if (!/^[0-9]{12}$/.test(sTracking)) addAnomaly('S11');
        }
      }
      
      if (sStatus && !['pending', 'done', 'checked'].includes(sStatus.toLowerCase())) addAnomaly('S13');
      if (!hasShipmentProducts) addAnomaly('I04');

      // T-Rules (Timing)
      if (i === 1 && sDate && sStatus !== 'done') {
        const d = typeof sDate === 'string' ? parseISO(sDate) : new Date(sDate);
        if (isValid(d) && isAfter(today, d)) addAnomaly('T01');
      }
    } else if (i <= shiptotal) {
      // If shipTotal says there should be a shipment but it's empty
      if (i === 2) addAnomaly('T02');
      if (i === 3) addAnomaly('T03');
      if (i === 4) addAnomaly('T04');
    }
  }

  if (hasAnyProduct && lastShipmentIndex === 0) addAnomaly('I03');

  return anomalies;
}
