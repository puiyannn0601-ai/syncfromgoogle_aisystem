import React, { useState, useRef, useEffect } from 'react';
import { Package, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { doc, onSnapshot } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { db, auth } from '../../firebase';
import { WaybillTemplate } from './WaybillTemplateEditor';
import { extractProductData } from './utils';

interface WaybillProduct {
  name: string;
  qty: string;
  unit: string;
  isSpecial?: boolean;
}

interface WaybillData {
  orderId: string;
  name: string;
  phone: string;
  address: string;
  products: WaybillProduct[];
  isSpecial: boolean;
  shipDate: string;
  waybillNo: string;
  shipmentLabel?: string;
  [key: string]: any;
}

interface WaybillButtonProps {
  date: string;
  orders: any[];
  label?: string;
  className?: string;
  categoryName?: string;
}

const DEFAULT_TEMPLATE: WaybillTemplate = {
  logo: { enabled: false, url: '', width: '40mm', align: 'center' },
  fields: [
    { key: 'orderId', label: '訂單編號', enabled: true, order: 1, fontSize: 10, bold: false, sourceKey: 'orderId' },
    { key: 'waybillNo', label: '運單號', enabled: true, order: 2, fontSize: 10, bold: false, sourceKey: 'waybillNo' },
    { key: 'name', label: '收件人', enabled: true, order: 3, fontSize: 14, bold: true, sourceKey: 'name' },
    { key: 'phone', label: '電話', enabled: true, order: 4, fontSize: 14, bold: true, sourceKey: 'phone' },
    { key: 'address', label: '地址', enabled: true, order: 5, fontSize: 10, bold: false, sourceKey: 'address' },
    { key: 'productName', label: '產品名稱', enabled: true, order: 6, fontSize: 9, bold: false, sourceKey: 'orderProductName1' },
    { key: 'productQty', label: '產品數量', enabled: true, order: 7, fontSize: 9, bold: false, sourceKey: 'orderProductQTY1' },
    { key: 'shipDate', label: '發貨日期', enabled: true, order: 8, fontSize: 8, bold: false, sourceKey: 'shipDate' },
  ],
  styles: {
    padding: '10mm',
    border: '0px solid #000',
    fontFamily: 'sans-serif',
    backgroundColor: '#ffffff',
    textColor: '#000000'
  },
  productListStyle: 'list'
};

/**
 * WaybillButton Component
 * Uses jsPDF + html2canvas for more stable PDF generation across browsers and iframes.
 * Dynamically renders content based on the WaybillTemplate configuration.
 */
export const WaybillButton: React.FC<WaybillButtonProps> = ({ date, orders, label = "📦 生成 Waybill", className = "" }) => {
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [template, setTemplate] = useState<WaybillTemplate>(DEFAULT_TEMPLATE);
  const templateRef = useRef<HTMLDivElement>(null);

  // Fetch template on mount
  useEffect(() => {
    let unsubscribeSnapshot: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (user) {
        const docRef = doc(db, 'waybill_templates', 'default');
        unsubscribeSnapshot = onSnapshot(docRef, (docSnap) => {
          if (docSnap.exists()) {
            setTemplate(docSnap.data() as WaybillTemplate);
          }
        }, (err) => {
          console.error("Error fetching waybill template:", err);
        });
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeSnapshot) unsubscribeSnapshot();
    };
  }, []);

  // Transform raw orders into WaybillData
  const getWaybillProducts = (orderProps: any, shipmentIndex?: number): WaybillProduct[] => {
    const products: WaybillProduct[] = [];
    const seenNames = new Set<string>();
    
    // 1. Read Shipment Products (XshipproductsY)
    if (shipmentIndex !== undefined) {
      for (let i = 1; i <= 20; i++) {
        const { name, qty, unit, isSpecial } = extractProductData(orderProps, i, shipmentIndex);
        
        if (name && qty > 0) {
          products.push({ name, qty: String(qty), unit, isSpecial });
          seenNames.add(name);
        }
      }
    }

    // 2. Read Order Products (OrderProductNameX)
    // Add them if they are not already in the shipment products
    for (let i = 1; i <= 20; i++) {
      const { name, qty, unit } = extractProductData(orderProps, i);
      
      if (name && qty > 0 && !seenNames.has(name)) {
        products.push({ name, qty: String(qty), unit });
      }
    }

    return products;
  };

  const waybillData: WaybillData[] = orders.map(order => {
    const props = order.extendedProps || {};
    const shipmentIndex = props.index; // This is the shipment number (1, 2, 3...)
    
    // Use originalData if available (from Calendar events), otherwise fallback to props
    // Calendar events store the full invoice data in originalData
    const dataForProducts = props.originalData || props;
    const products = getWaybillProducts(dataForProducts, shipmentIndex);

    const shipmentLabel = props.type === 'special' ? '特別款式' : (shipmentIndex ? `第 ${shipmentIndex} 次發貨` : '');
    
    // Fallback for sfNumber: if it's missing, use shipLocation if it's not a store pickup
    const method = props[`shipMethod${shipmentIndex}`] || props[`ShipMethod${shipmentIndex}`] || '';
    const isStorePickup = method === '門市自取' || method.includes('門市') || method.toLowerCase().includes('store');
    const sfNumberFallback = !isStorePickup ? (props[`shipLocation${shipmentIndex}`] || props[`ShipLocation${shipmentIndex}`]) : '';

    return {
      ...props,
      orderId: props.orderId || 'N/A',
      name: props.name || 'N/A',
      phone: props.phone || 'N/A',
      address: props.address || 'N/A',
      sfNumber: props.sfNumber || props[`sfNumber${shipmentIndex}`] || sfNumberFallback || 'N/A',
      products,
      isSpecial: props.type === 'special',
      shipDate: date,
      waybillNo: props.sfNumber || props[`sfNumber${shipmentIndex}`] || sfNumberFallback || `WB-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 1000)}`,
      shipmentLabel
    };
  });

  const generatePDF = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (waybillData.length === 0) return;

    // Check for empty products
    const emptyOrders = waybillData.filter(d => d.products.length === 0);
    if (emptyOrders.length > 0) {
      const msg = `訂單 ${emptyOrders.map(o => o.orderId).join(', ')} 沒有產品數據，請先補充再生成運單。`;
      console.warn(msg);
      setError(msg);
      return;
    }
    
    setIsGenerating(true);
    setError(null);
    setProgress(0);

    try {
      const BATCH_SIZE = 20;
      const totalBatches = Math.ceil(waybillData.length / BATCH_SIZE);

      for (let b = 0; b < totalBatches; b++) {
        const batchStart = b * BATCH_SIZE;
        const batchEnd = Math.min(batchStart + BATCH_SIZE, waybillData.length);
        const batchData = waybillData.slice(batchStart, batchEnd);

        const pdf = new jsPDF({
          orientation: 'portrait',
          unit: 'mm',
          format: 'a6'
        });

        const templateEl = templateRef.current;
        if (!templateEl) throw new Error("Template element not found");

        for (let i = 0; i < batchData.length; i++) {
          const globalIdx = batchStart + i;
          setProgress(Math.round(((globalIdx + 1) / waybillData.length) * 100));

          const orderElement = templateEl.children[globalIdx] as HTMLElement;
          if (!orderElement) continue;

          orderElement.style.display = 'block';

          const canvas = await html2canvas(orderElement, {
            scale: 2,
            useCORS: true,
            logging: false,
            backgroundColor: template.styles.backgroundColor
          });

          orderElement.style.display = 'none';

          const imgData = canvas.toDataURL('image/jpeg', 0.95);
          
          if (i > 0) {
            pdf.addPage('a6', 'portrait');
          }

          pdf.addImage(imgData, 'JPEG', 0, 0, 105, 148);
        }

        const partSuffix = totalBatches > 1 ? `_Part${b + 1}` : '';
        const categorySuffix = label.includes('所有') ? '全部' : (waybillData[0]?.shipmentLabel || '運單');
        pdf.save(`Waybill_${categorySuffix}_${date}${partSuffix}.pdf`);
      }
    } catch (err: any) {
      console.error("PDF Generation Error:", err);
      setError(err.message || "生成 PDF 時出錯");
    } finally {
      setIsGenerating(false);
    }
  };

  if (orders.length === 0) {
    return (
      <button 
        type="button"
        disabled
        className="flex items-center gap-2 px-3 py-1.5 bg-gray-100 text-gray-400 rounded-lg text-xs font-bold cursor-not-allowed"
      >
        <AlertCircle className="w-3.5 h-3.5" />
        無訂單可生成
      </button>
    );
  }

  return (
    <div className={className}>
      {/* Hidden Template Container for html2canvas */}
      <div 
        ref={templateRef} 
        style={{ 
          position: 'absolute', 
          left: '-9999px', 
          top: '-9999px',
          width: '105mm',
        }}
      >
        {waybillData.map((order, idx) => (
          <div 
            key={`waybill-print-${order.orderId}-${idx}`} 
            style={{ 
              width: '105mm', 
              height: '148mm', 
              padding: template.styles.padding, 
              backgroundColor: template.styles.backgroundColor,
              color: template.styles.textColor,
              fontFamily: template.styles.fontFamily,
              border: template.styles.border,
              display: 'none',
              position: 'relative'
            }}
          >
            {/* Logo */}
            {template.logo.enabled && template.logo.url && (
              <div style={{ textAlign: template.logo.align, marginBottom: '10px' }}>
                <img src={template.logo.url} alt="Logo" style={{ width: template.logo.width, maxWidth: '100%' }} />
              </div>
            )}

            {/* Shipment Label */}
            {order.shipmentLabel && (
              <div style={{ 
                fontSize: '10px', 
                fontWeight: 'bold', 
                color: '#5A5A40', 
                backgroundColor: '#F5F5F0', 
                padding: '2px 8px', 
                borderRadius: '4px',
                display: 'inline-block',
                marginBottom: '10px'
              }}>
                {order.shipmentLabel}
              </div>
            )}

            {/* Fields */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {template.fields
                .filter(f => f.enabled && f.key !== 'products' && f.key !== 'productName' && f.key !== 'productQty')
                .sort((a, b) => a.order - b.order)
                .map(field => {
                  const sourceKey = field.sourceKey || field.key;
                  return (
                    <div key={field.key}>
                      <div style={{ fontSize: '8px', opacity: 0.6, marginBottom: '2px' }}>{field.label}</div>
                      <div style={{ 
                        fontSize: `${field.fontSize}px`, 
                        fontWeight: field.bold ? 'bold' : 'normal',
                        lineHeight: 1.2
                      }}>
                        {order[sourceKey] || 'N/A'}
                      </div>
                    </div>
                  );
                })}

              {/* Products Section */}
              {(() => {
                const productsField = template.fields.find(f => (f.key === 'products' || f.key === 'productName' || f.key === 'productQty') && f.enabled);
                if (!productsField) return null;

                const sourceKey = productsField.sourceKey || 'products';
                let displayProducts = order.products;

                // If sourceKey is not 'products', it might be a custom field or a list of fields
                if (sourceKey !== 'products') {
                  if (order[sourceKey] && Array.isArray(order[sourceKey])) {
                    displayProducts = order[sourceKey];
                  } else if (typeof order[sourceKey] === 'string') {
                    // Try to parse if it's a string representation of products
                    try {
                      const parsed = JSON.parse(order[sourceKey]);
                      if (Array.isArray(parsed)) displayProducts = parsed;
                      else displayProducts = [{ name: order[sourceKey], qty: order[template.fields.find(f => f.key === 'productQty')?.sourceKey || ''] || '1', unit: '' }];
                    } catch {
                      displayProducts = [{ name: order[sourceKey], qty: order[template.fields.find(f => f.key === 'productQty')?.sourceKey || ''] || '1', unit: '' }];
                    }
                  } else if (sourceKey.includes(',')) {
                    // Multiple fields mapping: e.g. "item1,item2,item3"
                    const keys = sourceKey.split(',').map(k => k.trim());
                    displayProducts = [];
                    keys.forEach(k => {
                      if (order[k]) {
                        displayProducts.push({ name: order[k], qty: order[`${k}Qty`] || order[`${k}QTY`] || '1', unit: '' });
                      }
                    });
                  }
                }

                if (!displayProducts || displayProducts.length === 0) return null;

                return (
                  <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid rgba(0,0,0,0.1)' }}>
                    <div style={{ fontSize: '8px', opacity: 0.6, marginBottom: '5px' }}>產品清單</div>
                    {template.productListStyle === 'list' ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        {displayProducts.map((p: any, i: number) => (
                          <div key={`prod-list-${p.name}-${i}`} style={{ display: 'flex', justifyContent: 'space-between', fontSize: `${productsField.fontSize}px` }}>
                            <span>
                              {p.name}
                              {p.isSpecial && <span style={{ color: '#EAB308', marginLeft: '4px' }}>⭐ 特別款</span>}
                            </span>
                            <span style={{ fontWeight: 'bold' }}>{p.qty} {p.unit}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                        <thead>
                          <tr style={{ borderBottom: '1px solid rgba(0,0,0,0.1)' }}>
                            <th style={{ padding: '4px 0', fontSize: '8px', fontWeight: 'bold' }}>產品</th>
                            <th style={{ padding: '4px 0', fontSize: '8px', fontWeight: 'bold', textAlign: 'right' }}>數量</th>
                          </tr>
                        </thead>
                        <tbody>
                          {displayProducts.map((p: any, i: number) => (
                            <tr key={`prod-table-${p.name}-${i}`} style={{ borderBottom: '1px solid rgba(0,0,0,0.05)' }}>
                              <td style={{ padding: '4px 0', fontSize: `${productsField.fontSize}px` }}>
                                {p.name}
                                {p.isSpecial && <span style={{ color: '#EAB308', marginLeft: '4px' }}>⭐ 特別款</span>}
                              </td>
                              <td style={{ padding: '4px 0', fontSize: `${productsField.fontSize}px`, textAlign: 'right', fontWeight: 'bold' }}>{p.qty} {p.unit}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                );
              })()}
            </div>

            <div style={{ position: 'absolute', bottom: '5mm', left: '0', right: '0', textAlign: 'center', fontSize: '7px', opacity: 0.3 }}>
              {/* Invoice Master 系統生成 - DELETED */}
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        disabled={isGenerating}
        onClick={generatePDF}
        className={`flex items-center gap-2 px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 transition-all shadow-sm w-full justify-center disabled:bg-emerald-400 disabled:cursor-wait ${className}`}
      >
        {isGenerating ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            正在生成 ({progress}%)
          </>
        ) : error ? (
          <>
            <AlertCircle className="w-3.5 h-3.5" />
            重試
          </>
        ) : (
          <>
            <Package className="w-3.5 h-3.5" />
            {label} ({orders.length})
          </>
        )}
      </button>

      {error && (
        <p className="text-[10px] text-red-500 mt-1 font-medium flex items-center gap-1">
          <AlertCircle className="w-2.5 h-2.5" />
          {error}
        </p>
      )}
    </div>
  );
};
