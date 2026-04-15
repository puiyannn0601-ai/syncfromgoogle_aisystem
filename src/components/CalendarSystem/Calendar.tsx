import React, { useState, useEffect, useMemo, useCallback } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import { 
  collection, 
  onSnapshot, 
  query, 
  where, 
  doc, 
  getDoc,
  orderBy,
  updateDoc
} from 'firebase/firestore';
import { db } from '../../firebase';
import { 
  Calendar as CalendarIcon, 
  Filter, 
  ChevronLeft, 
  ChevronRight, 
  X, 
  Truck, 
  Gift, 
  Star, 
  Search,
  Package,
  User,
  Phone,
  MapPin,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Calculator,
  Check,
  Download
} from 'lucide-react';
import { exportMonthlyStatsToExcel, ExcelProductData } from '../../services/excelService';
import { normalizeProductName, getDisplayName } from './utils';
import { motion, AnimatePresence } from 'motion/react';
import { format, parseISO, isValid } from 'date-fns';
import { CalendarEvent, CalendarSettings } from './types';
import { CalendarSettingsPanel } from './CalendarSettings';
import { cn } from '../../lib/utils';
import { WaybillButton } from './WaybillButton';
import { DailyStatsCalculator } from './DailyStatsCalculator';
import { getUniqueStoreLocations, getDailyStats, normalizeDate } from './utils';

interface CalendarViewProps {
  uid: string;
  role?: string;
  onSelectOrder?: (id: string, data?: any) => void;
}

// 檢查是否有特別款
const hasSpecialProduct = (order: any): boolean => {
  // 檢查訂單產品特別款
  for (let i = 1; i <= 20; i++) {
    if (order[`OrderProductSpecial${i}`] || order[`orderProductSpecial${i}`]) return true;
  }
  // 檢查發貨產品特別款
  for (let i = 1; i <= 10; i++) {
    for (let j = 1; j <= 20; j++) {
      if (order[`${i}shipproductsspecial${j}`] || order[`${i}shiproductsspecial${j}`]) return true;
    }
  }
  // 兼容舊格式或全域標記
  if (order.specialProduct || order.SpecialProduct) return true;
  return false;
};

// 獲取訂單標題前的標籤
const getOrderTitlePrefix = (order: any): string => {
  const parts = [];
  if (hasSpecialProduct(order)) parts.push('⭐');
  if (order.packedStatus1) parts.push('✅ 已對貨');
  return parts.length > 0 ? parts.join(' ') + ' ' : '';
};

export const SmartCalendar: React.FC<CalendarViewProps> = ({ uid, role, onSelectOrder }) => {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [settings, setSettings] = useState<CalendarSettings | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [filterConfig, setFilterConfig] = useState({
    dateType: 'all', // 'all', 'orderDate', 'shipDate1', 'shipDate2', ...
    status: 'all', // 'all', 'pending', 'done', 'checked'
    store: 'all', // 'all', '荃灣店', '旺角店', ...
  });
  const [showFilters, setShowFilters] = useState(false);

  // 提取所有不重複的門市地點
  const storeLocations = useMemo(() => getUniqueStoreLocations(invoices), [invoices]);

  // Fetch settings
  useEffect(() => {
    const fetchSettings = async () => {
      const settingsDoc = await getDoc(doc(db, 'calendarSettings', uid));
      if (settingsDoc.exists()) {
        setSettings(settingsDoc.data() as CalendarSettings);
      } else {
        // Default settings
        setSettings({
          uid,
          displayFields: {
            shipments: Array(10).fill(true),
            gifts: Array(3).fill(true),
            specialProduct: true,
          },
          groupingRules: {
            groupByShipment: true,
            groupBySpecial: false,
            groupByGift: false,
          },
          colors: {
            shipment: '#3b82f6',
            gift: '#10b981',
            special: '#f59e0b',
          },
          updatedAt: new Date() as any,
        });
      }
    };
    fetchSettings();
  }, [uid]);

  // Fetch invoices
  useEffect(() => {
    const q = query(collection(db, 'invoices'), orderBy('createdAt', 'desc'));
      
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setInvoices(docs);
    }, (error) => {
      console.error('Error fetching invoices:', error);
    });
    return () => unsubscribe();
  }, [uid]);

  // Transform invoices to events
  const events = useMemo<CalendarEvent[]>(() => {
    if (!settings) return [];

    const calendarEvents: CalendarEvent[] = [];

    invoices.forEach(invoice => {
      // Apply status filter
      if (filterConfig.status !== 'all') {
        if (invoice.status !== filterConfig.status) return;
      }

      // Apply store filter (至少有一個發貨階段匹配該門市)
      if (filterConfig.store !== 'all') {
        let hasMatchingStore = false;
        for (let i = 1; i <= 10; i++) {
          const method = (invoice[`shipMethod${i}`] || invoice[`ShipMethod${i}`] || '').toLowerCase();
          const location = invoice[`shipLocation${i}`] || invoice[`ShipLocation${i}`] || '';
          const isStore = method.includes('store') || method.includes('門市');
          if (isStore && location.trim() === filterConfig.store) {
            hasMatchingStore = true;
            break;
          }
        }
        if (!hasMatchingStore) return;
      }

      // 1. Shipment Dates
      for (let i = 1; i <= 10; i++) {
        // Filter by date type
        if (filterConfig.dateType !== 'all' && filterConfig.dateType !== `shipDate${i}`) continue;

        if (settings.displayFields.shipments[i - 1]) {
          // Robust date detection
          const dateKeys = [
            `shipDate${i}`, `ShipDate${i}`, `Ship Date ${i}`, `ship date ${i}`,
            `1shipDate${i}`, `2shipDate${i}`, // etc.
            `ship_date_${i}`, `Ship_Date_${i}`
          ];
          
          let dateValue: any = null;
          for (const key of dateKeys) {
            if (invoice[key]) {
              dateValue = invoice[key];
              break;
            }
          }
          
          if (dateValue && typeof dateValue === 'string') {
            const normalizedDate = normalizeDate(dateValue);
            if (normalizedDate) {
              // 如果有門市過濾，且當前發貨階段不匹配，則跳過此事件 (精確過濾)
              if (filterConfig.store !== 'all') {
                const method = (invoice[`shipMethod${i}`] || invoice[`ShipMethod${i}`] || '').toLowerCase();
                const location = invoice[`shipLocation${i}`] || invoice[`ShipLocation${i}`] || '';
                const isStore = method.includes('store') || method.includes('門市');
                if (!isStore || location.trim() !== filterConfig.store) {
                  return;
                }
              }

              const isSpecial = hasSpecialProduct(invoice);
              calendarEvents.push({
                id: `${invoice.id}-ship-${i}`,
                title: `${getOrderTitlePrefix(invoice)}${invoice.name || '無名'} - 發貨 ${i}`,
                start: normalizedDate,
                allDay: true,
                extendedProps: {
                  orderId: invoice.orderId || invoice.orderID || invoice.OrderID || 'N/A',
                  name: invoice.name || invoice.Name || 'N/A',
                  phone: invoice.phone || invoice.Phone || 'N/A',
                  address: invoice.address || invoice.Address || 'N/A',
                  type: 'shipment',
                  index: i,
                  status: invoice[`status${i}`] || invoice[`Status${i}`] || 'pending',
                  packedStatus: invoice[`packedStatus${i}`] || false,
                  originalData: invoice,
                },
                backgroundColor: isSpecial ? '#fef3c7' : settings.colors.shipment,
                borderColor: isSpecial ? '#f59e0b' : settings.colors.shipment,
                textColor: isSpecial ? '#92400e' : '#ffffff',
              });
            }
          }
        }
      }

      // 2. Gift Status
      for (let i = 1; i <= 3; i++) {
        if (settings.displayFields.gifts[i - 1]) {
          const statusKey = `giftDeliveryStatus${i}`;
          const statusValue = invoice[statusKey];
          const giftKey = `gift${i}`;
          const giftName = invoice[giftKey] || `贈品 ${i}`;

          // If gift has a date associated (assuming deliveryDate or similar if available, 
          // otherwise we might need a specific giftDate field. For now, let's use orderDate as fallback if status is pending/done)
          if (statusValue && invoice.orderDate) {
             // This is a bit of a placeholder logic since gift status doesn't always have a specific date
             // In a real scenario, we'd look for a giftDate field.
          }
        }
      }

      // 3. Special Product (Removed independent event, now integrated into shipment events)
      
      // 4. Gift Status
      for (let i = 1; i <= 3; i++) {
        // Filter by date type for gifts
        if (filterConfig.dateType !== 'all' && filterConfig.dateType !== `shipDate${i}` && filterConfig.dateType !== 'orderDate') continue;

        if (settings.displayFields.gifts[i - 1]) {
          const statusKey = `giftDeliveryStatus${i}`;
          const statusValue = invoice[statusKey];
          const giftKey = `gift${i}`;
          const giftName = invoice[giftKey] || `贈品 ${i}`;
          
          // Use the corresponding shipment date for the gift if status is present
          const giftDateRaw = invoice[`shipDate${i}`] || invoice[`ShipDate${i}`] || invoice.orderDate;
          const giftDate = normalizeDate(giftDateRaw);

          if (statusValue && giftDate) {
            const isSpecial = hasSpecialProduct(invoice);
            calendarEvents.push({
              id: `${invoice.id}-gift-${i}`,
              title: `${getOrderTitlePrefix(invoice)}🎁 ${invoice.name || '無名'} - ${giftName}`,
              start: giftDate,
              allDay: true,
              extendedProps: {
                orderId: invoice.orderId || invoice.orderID || invoice.OrderID || 'N/A',
                name: invoice.name || invoice.Name || 'N/A',
                phone: invoice.phone || invoice.Phone || 'N/A',
                address: invoice.address || invoice.Address || 'N/A',
                type: 'gift',
                index: i,
                giftName,
                status: statusValue,
                originalData: invoice,
              },
              backgroundColor: isSpecial ? '#fef3c7' : settings.colors.gift,
              borderColor: isSpecial ? '#f59e0b' : settings.colors.gift,
              textColor: isSpecial ? '#92400e' : '#ffffff',
            });
          }
        }
      }
    });

    return calendarEvents;
  }, [invoices, settings, filterConfig]);

  // 生成每日彙總事件
  const summaryEvents = useMemo<CalendarEvent[]>(() => {
    const summaries: CalendarEvent[] = [];
    const datesWithEvents = new Set<string>();
    
    events.forEach(e => {
      if (e.extendedProps.type === 'shipment') {
        datesWithEvents.add(e.start);
      }
    });

    datesWithEvents.forEach(date => {
      const stats = getDailyStats(invoices, date, filterConfig.store);
      if (stats.totalShipments > 0) {
        summaries.push({
          id: `summary-${date}`,
          title: `📊 彙總: ${stats.totalShipments} 訂單`,
          start: date,
          allDay: true,
          extendedProps: {
            type: 'summary' as any,
            stats,
            originalData: {}
          } as any,
          backgroundColor: '#f3f4f6',
          borderColor: '#e5e7eb',
          textColor: '#374151',
        });
      }
    });

    return summaries;
  }, [events, invoices, filterConfig.store]);

  // 合併所有事件
  const allEvents = useMemo(() => [...events, ...summaryEvents], [events, summaryEvents]);

  const handleExportMonthlyStats = async () => {
    if (!events || events.length === 0) return;

    // Group events by date
    const eventsByDate: Record<string, CalendarEvent[]> = {};
    events.forEach(event => {
      const date = event.start.split('T')[0];
      if (!eventsByDate[date]) eventsByDate[date] = [];
      eventsByDate[date].push(event);
    });

    const monthlyData: { date: string, products: ExcelProductData[] }[] = [];

    Object.entries(eventsByDate).forEach(([date, dayEvents]) => {
      const productMap: Record<string, { 
        name: string; 
        qty: number; 
        unit: string; 
        isSpecial: boolean; 
        customerIds: Set<string> 
      }> = {};

      dayEvents.forEach(event => {
        const order = event.extendedProps.originalData;
        const orderId = order.id || order.orderId || 'unknown';
        let sIdx = event.extendedProps.index;
        
        if (!sIdx && event.extendedProps.type === 'special') sIdx = 1;

        if (sIdx) {
          let hasProductsInShipment = false;
          for (let pIdx = 1; pIdx <= 20; pIdx++) {
            const name = order[`${sIdx}shipproducts${pIdx}`] || order[`${sIdx}shiproducts${pIdx}`];
            const qtyStr = order[`${sIdx}shipproductsqty${pIdx}`] || order[`${sIdx}shiproductsqty${pIdx}`];
            const unit = order[`${sIdx}shipproductsunit${pIdx}`] || order[`${sIdx}shiproductsunit${pIdx}`] || '';
            const isSpecial = (order[`${sIdx}shipproductsspecial${pIdx}`] === true) || (order[`${sIdx}shiproductsspecial${pIdx}`] === true);
            
            if (name && qtyStr) {
              const qty = parseInt(qtyStr) || 0;
              if (qty > 0) {
                hasProductsInShipment = true;
                const normalized = normalizeProductName(name, false);
                const display = getDisplayName(name);
                const key = `${normalized}|${unit}`;
                if (!productMap[key]) {
                  productMap[key] = { name: display, qty: 0, unit, isSpecial: false, customerIds: new Set() };
                }
                productMap[key].qty += qty;
                if (isSpecial) productMap[key].isSpecial = true;
                productMap[key].customerIds.add(orderId);
              }
            }
          }

          if (!hasProductsInShipment) {
            for (let pIdx = 1; pIdx <= 20; pIdx++) {
              const name = order[`OrderProductName${pIdx}`] || order[`orderProductName${pIdx}`];
              const qtyVal = order[`OrderProductQty${pIdx}`] || order[`orderProductQTY${pIdx}`] || order[`OrderProductQTY${pIdx}`] || order[`orderProductQty${pIdx}`];
              const unit = order[`OrderProductUnit${pIdx}`] || order[`orderProductUnit${pIdx}`] || '';
              const isSpecial = (order[`OrderProductSpecial${pIdx}`] === true) || (order[`orderProductSpecial${pIdx}`] === true);
              if (name && qtyVal) {
                const qty = parseInt(qtyVal) || 0;
                if (qty > 0) {
                  const normalized = normalizeProductName(name, false);
                  const display = getDisplayName(name);
                  const key = `${normalized}|${unit}`;
                  if (!productMap[key]) {
                    productMap[key] = { name: display, qty: 0, unit, isSpecial: false, customerIds: new Set() };
                  }
                  productMap[key].qty += qty;
                  if (isSpecial) productMap[key].isSpecial = true;
                  productMap[key].customerIds.add(orderId);
                }
              }
            }
          }
        }
      });

      const dayProducts: ExcelProductData[] = Object.values(productMap).map(p => ({
        date,
        name: p.name,
        qty: p.qty,
        unit: p.unit,
        isSpecial: p.isSpecial,
        customerCount: p.customerIds.size
      }));

      monthlyData.push({ date, products: dayProducts });
    });

    const now = new Date();
    exportMonthlyStatsToExcel(now.getFullYear(), now.getMonth() + 1, monthlyData);
  };

  const handleDateClick = (arg: any) => {
    setSelectedDate(arg.dateStr);
    setIsSidebarOpen(true);
  };

  const handleEventClick = (arg: any) => {
    const startStr = arg.event.startStr || (arg.event.start ? (arg.event.start instanceof Date ? arg.event.start.toISOString() : String(arg.event.start)) : '');
    if (startStr) {
      setSelectedDate(startStr.split('T')[0]);
      setIsSidebarOpen(true);
    }
  };

  const filteredEventsForDate = useMemo<CalendarEvent[]>(() => {
    if (!selectedDate) return [];
    return events.filter(e => e.start.startsWith(selectedDate));
  }, [events, selectedDate]);

  const groupedEvents = useMemo<Record<string, CalendarEvent[]>>(() => {
    if (!settings) return { '所有訂單': filteredEventsForDate };

    const groups: Record<string, CalendarEvent[]> = {};

    filteredEventsForDate.forEach(event => {
      let groupName = '其他';

      if (settings.groupingRules.groupByShipment && event.extendedProps.type === 'shipment') {
        groupName = `第 ${event.extendedProps.index} 次發貨`;
      } else if (settings.groupingRules.groupBySpecial && event.extendedProps.type === 'special') {
        groupName = '特別款式訂單';
      } else if (settings.groupingRules.groupByGift && event.extendedProps.type === 'gift') {
        groupName = '贈品發貨';
      } else if (event.extendedProps.type === 'shipment') {
        groupName = '一般發貨';
      }

      if (!groups[groupName]) groups[groupName] = [];
      groups[groupName].push(event);
    });

    return groups;
  }, [filteredEventsForDate, settings]);

  const toggleGroup = (groupName: string) => {
    setExpandedGroups(prev => ({
      ...prev,
      [groupName]: !prev[groupName]
    }));
  };

  const togglePackedStatus = async (orderId: string, stage: number, currentStatus: boolean) => {
    try {
      const orderRef = doc(db, 'invoices', orderId);
      await updateDoc(orderRef, { [`packedStatus${stage}`]: !currentStatus });
    } catch (error) {
      console.error('Error updating packed status:', error);
    }
  };

  return (
    <div className="bg-gray-50">
      {/* Settings Panel */}
      <CalendarSettingsPanel uid={uid} onSettingsChange={setSettings} />

      <div className="bg-white rounded-2xl shadow-sm border border-gray-200">
        <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-white">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#5A5A40]/10 rounded-lg">
              <CalendarIcon className="w-5 h-5 text-[#5A5A40]" />
            </div>
            <div className="flex flex-col">
              <h2 className="text-lg font-bold text-gray-800">智能日曆 (Smart Calendar)</h2>
              <p className="text-[10px] text-gray-500 font-medium">
                已同步 {invoices.length} 筆訂單，共 {events.length} 項事件
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button 
              onClick={handleExportMonthlyStats}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-all border border-emerald-200"
            >
              <Download className="w-4 h-4" />
              下載本月統計
            </button>
            <button 
              onClick={() => setShowFilters(!showFilters)}
              className={cn(
                "flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all",
                showFilters ? "bg-[#5A5A40] text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              )}
            >
              <Filter className="w-4 h-4" />
              {showFilters ? '隱藏篩選' : '篩選器'}
            </button>
            <button 
              onClick={() => {
                // Force a re-fetch by triggering onSnapshot again or just letting it be
                // For now, we'll just show a success message or similar
                // Actually, onSnapshot is already real-time.
              }}
              className="p-2 hover:bg-gray-100 rounded-lg text-gray-400 hover:text-[#5A5A40] transition-all"
              title="Real-time Sync Active"
            >
              <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest">
                <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
                Live Sync
              </div>
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <AnimatePresence>
          {showFilters && (
            <motion.div 
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="bg-gray-50 border-b border-gray-200 overflow-hidden"
            >
              <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-gray-400">日期類型 (Single Filter)</label>
                  <select 
                    value={filterConfig.dateType}
                    onChange={(e) => setFilterConfig({ ...filterConfig, dateType: e.target.value })}
                    className="w-full px-4 py-2 bg-white rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-[#5A5A40]/20 outline-none"
                  >
                    <option value="all">顯示所有日期 (Default)</option>
                    <option value="orderDate">訂單日期 (OrderDate)</option>
                    {Array.from({ length: 10 }).map((_, i) => (
                      <option key={`ship-date-opt-${i}`} value={`shipDate${i + 1}`}>發貨日期 {i + 1} (shipDate{i + 1})</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-gray-400">訂單狀態 (Multiple Filter Part)</label>
                  <select 
                    value={filterConfig.status}
                    onChange={(e) => setFilterConfig({ ...filterConfig, status: e.target.value })}
                    className="w-full px-4 py-2 bg-white rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-[#5A5A40]/20 outline-none"
                  >
                    <option value="all">所有狀態</option>
                    <option value="pending">待處理 (Pending)</option>
                    <option value="done">已完成 (Done)</option>
                    <option value="checked">已核對 (Checked)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-gray-400">門市地點 (Store Filter)</label>
                  <select 
                    value={filterConfig.store}
                    onChange={(e) => setFilterConfig({ ...filterConfig, store: e.target.value })}
                    className="w-full px-4 py-2 bg-white rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-[#5A5A40]/20 outline-none"
                  >
                    <option value="all">全部門市</option>
                    {storeLocations.map((loc, idx) => (
                      <option key={`${loc}-${idx}`} value={loc}>{loc}</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end">
                  <button 
                    onClick={() => setFilterConfig({ dateType: 'all', status: 'all', store: 'all' })}
                    className="w-full px-4 py-2 bg-white border border-gray-200 text-gray-600 rounded-xl text-sm font-bold hover:bg-gray-100 transition-colors"
                  >
                    重置篩選
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="p-4 custom-calendar">
          <FullCalendar
            plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
            initialView="dayGridMonth"
            headerToolbar={{
              left: 'prev,next today',
              center: 'title',
              right: 'dayGridMonth,timeGridWeek,timeGridDay'
            }}
            events={allEvents}
            eventContent={(eventInfo) => {
              const { type } = eventInfo.event.extendedProps;
              if (type === 'summary') {
                const { stats } = eventInfo.event.extendedProps;
                return (
                  <div className="p-1 w-full overflow-hidden">
                    <div className="flex items-center gap-1 font-black text-[10px] text-blue-700 mb-0.5">
                      <Calculator className="w-2.5 h-2.5" />
                      <span>{stats.totalShipments} 筆發貨</span>
                    </div>
                    {stats.totalSpecial > 0 && (
                      <div className="flex items-center gap-1 text-[9px] text-amber-600 font-bold">
                        <Star className="w-2 h-2 fill-amber-500" />
                        <span>特別款: {stats.totalSpecial}</span>
                      </div>
                    )}
                    <div className="mt-1 space-y-0.5">
                      {Object.values(stats.productCounts).slice(0, 5).map((p: any, i: number) => (
                        <div key={`prod-stat-${p.displayName}-${i}`} className="text-[8px] text-gray-500 truncate leading-tight">
                          • {p.displayName}: {p.qty}
                        </div>
                      ))}
                      {Object.keys(stats.productCounts).length > 5 && (
                        <div className="text-[7px] text-gray-400 italic">...及更多</div>
                      )}
                    </div>
                  </div>
                );
              }
              return (
                <div className="flex items-center gap-1 truncate px-1 py-0.5">
                  <span>{eventInfo.event.title}</span>
                </div>
              );
            }}
            dateClick={handleDateClick}
            eventClick={handleEventClick}
            height="auto"
            contentHeight="auto"
            locale="zh-tw"
            eventTimeFormat={{
              hour: '2-digit',
              minute: '2-digit',
              meridiem: false,
              hour12: false
            }}
            dayMaxEvents={true}
            eventClassNames="cursor-pointer hover:opacity-80 transition-opacity"
          />
        </div>
      </div>

      {/* Detail Sidebar */}
      <AnimatePresence>
        {isSidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSidebarOpen(false)}
              className="fixed inset-0 bg-black/20 backdrop-blur-sm z-40"
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed right-0 top-0 bottom-0 w-full max-w-md bg-white shadow-2xl z-50 flex flex-col"
            >
              <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xl font-bold text-gray-800">
                        {selectedDate ? format(parseISO(selectedDate), 'yyyy年MM月dd日') : '訂單詳情'}
                      </h3>
                      <p className="text-sm text-gray-500 font-medium">
                        共 {filteredEventsForDate.length} 項事件
                      </p>
                    </div>
                    <button 
                      type="button"
                      onClick={() => setIsSidebarOpen(false)}
                      className="p-2 hover:bg-gray-200 rounded-full transition-colors"
                    >
                      <X className="w-6 h-6 text-gray-400" />
                    </button>
                  </div>
                  {selectedDate && filteredEventsForDate.length > 0 && (
                    <div className="mt-2 space-y-3">
                      <DailyStatsCalculator 
                        date={selectedDate}
                        orders={filteredEventsForDate.map(e => ({
                          ...e.extendedProps.originalData,
                          _shipmentIndex: e.extendedProps.index,
                          type: e.extendedProps.type
                        }))} 
                      />
                      <WaybillButton 
                        key={selectedDate}
                        date={selectedDate} 
                        orders={filteredEventsForDate.filter(e => e.extendedProps.type === 'shipment' || e.extendedProps.type === 'special')} 
                        label="📦 生成本日所有 Waybill"
                        className="w-full justify-center py-2.5"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {(Object.entries(groupedEvents) as [string, CalendarEvent[]][]).map(([groupName, groupEvents], index) => (
                  <div key={`${groupName}-${index}`} className="space-y-3">
                    <div className="w-full space-y-2">
                      <div className="flex items-center justify-between py-2 border-b border-gray-100">
                        <button 
                          type="button"
                          onClick={() => toggleGroup(groupName)}
                          className="flex-1 flex items-center justify-between text-left"
                        >
                          <span className="text-sm font-black text-[#5A5A40] uppercase tracking-wider">
                            {groupName} ({groupEvents.length})
                          </span>
                          {expandedGroups[groupName] === false ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                        </button>
                        <div className="flex items-center gap-2 ml-4">
                          {selectedDate && (
                            <WaybillButton 
                              key={`${selectedDate}-${groupName}`}
                              date={selectedDate} 
                              orders={groupEvents.filter(e => e.extendedProps.type === 'shipment' || e.extendedProps.type === 'special')} 
                              label="📦 生成 Waybill"
                              className="px-2 py-1 text-[10px]"
                            />
                          )}
                        </div>
                      </div>
                      <DailyStatsCalculator 
                        date={selectedDate}
                        orders={groupEvents.map(e => ({
                          ...e.extendedProps.originalData,
                          _shipmentIndex: e.extendedProps.index,
                          type: e.extendedProps.type
                        }))} 
                      />
                    </div>

                    <AnimatePresence initial={false}>
                      {expandedGroups[groupName] !== false && (
                        <motion.div 
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="space-y-3 overflow-hidden"
                        >
                          {groupEvents.map(event => (
                            <div 
                              key={event.id}
                              className="p-4 bg-gray-50 rounded-2xl border border-gray-100 hover:border-[#5A5A40]/30 transition-all group"
                            >
                              <div className="flex items-start justify-between mb-3">
                                <div className="flex items-center gap-2">
                                  <div 
                                    className="w-3 h-3 rounded-full" 
                                    style={{ backgroundColor: event.backgroundColor }}
                                  />
                                  <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">
                                    {event.extendedProps.type === 'shipment' ? `發貨 ${event.extendedProps.index}` : '特別款式'}
                                  </span>
                                  {event.extendedProps.type === 'shipment' && (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        togglePackedStatus(
                                          event.extendedProps.originalData.id, 
                                          event.extendedProps.index, 
                                          event.extendedProps.packedStatus
                                        );
                                      }}
                                      className={cn(
                                        "flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black border transition-all active:scale-95",
                                        event.extendedProps.packedStatus
                                          ? "bg-emerald-500 text-white border-emerald-500 shadow-sm shadow-emerald-500/20"
                                          : "bg-gray-100 text-gray-500 border-gray-200 hover:bg-gray-200"
                                      )}
                                    >
                                      {event.extendedProps.packedStatus ? (
                                        <>
                                          <Check className="w-2.5 h-2.5" />
                                          已打包 ✅
                                        </>
                                      ) : (
                                        <>
                                          <Package className="w-2.5 h-2.5" />
                                          📦 未打包
                                        </>
                                      )}
                                    </button>
                                  )}
                                </div>
                                <span className={cn(
                                  "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase",
                                  event.extendedProps.status === 'done' ? "bg-emerald-100 text-emerald-600" : "bg-amber-100 text-amber-600"
                                )}>
                                  {event.extendedProps.status || 'pending'}
                                </span>
                              </div>

                              <h4 className="font-bold text-gray-800 mb-4 flex items-center gap-2">
                                <span className="text-[#5A5A40]">{getOrderTitlePrefix(event.extendedProps.originalData)}</span>
                                {event.extendedProps.name}
                                <span className="text-xs font-normal text-gray-400">#{event.extendedProps.orderId}</span>
                              </h4>

                              <div className="grid grid-cols-1 gap-3">
                                <div className="flex items-center gap-3 text-sm text-gray-600">
                                  <Phone className="w-4 h-4 text-gray-400" />
                                  <span>{event.extendedProps.phone}</span>
                                </div>
                                <div className="flex items-start gap-3 text-sm text-gray-600">
                                  <MapPin className="w-4 h-4 text-gray-400 mt-0.5" />
                                  <span className="flex-1 line-clamp-2">{event.extendedProps.address}</span>
                                </div>
                              </div>

                              <div className="mt-4 pt-4 border-t border-gray-100 flex justify-end">
                                <button 
                                  onClick={() => onSelectOrder?.(event.extendedProps.originalData.id, event.extendedProps.originalData)}
                                  className="flex items-center gap-2 text-xs font-bold text-[#5A5A40] hover:underline"
                                >
                                  查看完整訂單 <ExternalLink className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                ))}

                {filteredEventsForDate.length === 0 && (
                  <div className="flex flex-col items-center justify-center py-20 text-gray-400">
                    <Package className="w-12 h-12 mb-4 opacity-20" />
                    <p className="font-medium">此日期沒有安排事件</p>
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <style>{`
        .custom-calendar .fc {
          font-family: inherit;
        }
        .custom-calendar .fc-toolbar-title {
          font-size: 1.25rem !important;
          font-weight: 800 !important;
          color: #1f2937;
        }
        .custom-calendar .fc-button {
          background-color: white !important;
          border: 1px solid #e5e7eb !important;
          color: #4b5563 !important;
          font-weight: 600 !important;
          text-transform: capitalize !important;
          box-shadow: none !important;
        }
        .custom-calendar .fc-button-active {
          background-color: #5A5A40 !important;
          border-color: #5A5A40 !important;
          color: white !important;
        }
        .custom-calendar .fc-daygrid-day-number {
          font-weight: 700;
          color: #9ca3af;
          padding: 8px !important;
        }
        .custom-calendar .fc-day-today {
          background-color: #f5f5f0 !important;
        }
        .custom-calendar .fc-event {
          border-radius: 6px !important;
          padding: 2px 4px !important;
          font-size: 0.75rem !important;
          font-weight: 600 !important;
          border: none !important;
        }
      `}</style>
    </div>
  );
};
