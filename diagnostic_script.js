/**
 * Smart Calendar Statistics Diagnostic Script (Enhanced)
 * 
 * Instructions:
 * 1. Open your app in the browser.
 * 2. Open Developer Tools (F12 or Right Click -> Inspect).
 * 3. Go to the "Console" tab.
 * 4. Paste this entire script and press Enter.
 * 5. This script will attempt to find the React state and analyze the data.
 */

(function diagnoseSmartCalendar() {
  console.log("%c--- Smart Calendar Statistics Diagnostic (Enhanced) ---", "color: #5A5A40; font-weight: bold; font-size: 16px;");

  // ---------- Configuration ----------
  const TARGET_PRODUCT_NAME = "【內調滋潤子宮】紅粉菲菲養血暖宮飲";
  const MAX_ATTEMPTS = 15;          // 最多尝试获取数据的次数
  const RETRY_INTERVAL_MS = 500;    // 每次重试间隔 (ms)
  const TIMEOUT_MS = 10000;         // 总超时时间 (ms)

  // ---------- Helper: case-insensitive value getter (simple version) ----------
  function getCaseInsensitiveValue(obj, key) {
    if (!obj) return undefined;
    if (obj[key] !== undefined && obj[key] !== null) return obj[key];
    const lowerKey = key.toLowerCase();
    for (const k in obj) {
      if (k.toLowerCase() === lowerKey) return obj[k];
    }
    return undefined;
  }

  // ---------- Helper: find React fiber (more robust) ----------
  function getReactFiber(el) {
    const keys = Object.keys(el);
    const fiberKey = keys.find(k => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$'));
    return fiberKey ? el[fiberKey] : null;
  }

  // ---------- Helper: wait for data (supports both fiber traversal and global variable) ----------
  async function waitForData() {
    const startTime = Date.now();
    let attempt = 0;

    while (attempt < MAX_ATTEMPTS && (Date.now() - startTime) < TIMEOUT_MS) {
      // 1. Check global debug variable first (most reliable)
      if (window.__DEBUG_INVOICES__ && Array.isArray(window.__DEBUG_INVOICES__) && window.__DEBUG_INVOICES__.length > 0) {
        console.log("✅ Using invoices from window.__DEBUG_INVOICES__");
        return window.__DEBUG_INVOICES__;
      }

      // 2. Try to locate the Calendar component in DOM
      const calendarEl = document.querySelector('[data-testid="smart-calendar"]') ||
                         document.querySelector('.fc') ||
                         document.querySelector('[class*="Calendar"]') ||
                         document.querySelector('[class*="calendar"]');
      if (calendarEl) {
        let fiber = getReactFiber(calendarEl);
        while (fiber) {
          // Check memoizedState and memoizedProps for invoices
          let invoices = null;
          if (fiber.memoizedState && Array.isArray(fiber.memoizedState.invoices)) {
            invoices = fiber.memoizedState.invoices;
          } else if (fiber.memoizedProps && Array.isArray(fiber.memoizedProps.invoices)) {
            invoices = fiber.memoizedProps.invoices;
          }
          // Also check stateNode if available (some versions)
          if (!invoices && fiber.stateNode && fiber.stateNode.props && Array.isArray(fiber.stateNode.props.invoices)) {
            invoices = fiber.stateNode.props.invoices;
          }
          if (invoices && invoices.length > 0) {
            console.log(`✅ Found invoices via React fiber (attempt ${attempt + 1})`);
            return invoices;
          }
          fiber = fiber.return;
        }
      }

      attempt++;
      if (attempt < MAX_ATTEMPTS) {
        console.log(`⏳ Waiting for data... (attempt ${attempt}/${MAX_ATTEMPTS})`);
        await new Promise(resolve => setTimeout(resolve, RETRY_INTERVAL_MS));
      }
    }

    console.warn("❌ Could not extract invoices data after multiple attempts.");
    return null;
  }

  // ---------- Helper: analyze a single order ----------
  function analyzeOrder(order) {
    const details = {
      orderId: getCaseInsensitiveValue(order, 'orderId') || getCaseInsensitiveValue(order, 'OrderID') || 'N/A',
      customer: getCaseInsensitiveValue(order, 'name') || getCaseInsensitiveValue(order, 'Name') || 'Unknown',
      orderProducts: [],
      shipmentProducts: {},
      totalOrderedQty: 0,
      totalShippedQty: 0,
      remainingQty: 0,
      hasTargetProduct: false
    };

    // Helper to parse quantity (might be string with unit like "5盒")
    function parseQuantity(qty) {
      if (qty === undefined || qty === null) return 0;
      if (typeof qty === 'number') return qty;
      const match = String(qty).match(/^(\d+(?:\.\d+)?)/);
      return match ? parseFloat(match[1]) : 0;
    }

    // --- Check Order Products (OrderProductNameX) ---
    for (let i = 1; i <= 20; i++) {
      const name = getCaseInsensitiveValue(order, `OrderProductName${i}`) ||
                   getCaseInsensitiveValue(order, `orderProductName${i}`);
      if (!name) continue;
      const qtyRaw = getCaseInsensitiveValue(order, `OrderProductQTY${i}`) ||
                     getCaseInsensitiveValue(order, `OrderProductQty${i}`) ||
                     getCaseInsensitiveValue(order, `orderProductQTY${i}`);
      const unit = getCaseInsensitiveValue(order, `OrderProductUnit${i}`) ||
                   getCaseInsensitiveValue(order, `orderProductUnit${i}`) || '';
      const qty = parseQuantity(qtyRaw);
      details.orderProducts.push({ name, qty, unit });
      if (name.includes(TARGET_PRODUCT_NAME)) {
        details.hasTargetProduct = true;
        details.totalOrderedQty += qty;
      }
    }

    // --- Check Shipment Products (XshipproductsY) ---
    for (let s = 1; s <= 10; s++) {
      details.shipmentProducts[s] = [];
      for (let p = 1; p <= 20; p++) {
        // Try both upper/lower case prefixes (shipproducts / shipproducts)
        const name = getCaseInsensitiveValue(order, `${s}shipproducts${p}`) ||
                     getCaseInsensitiveValue(order, `${s}ShipProducts${p}`);
        if (!name) continue;
        const qtyRaw = getCaseInsensitiveValue(order, `${s}shipproductsqty${p}`) ||
                       getCaseInsensitiveValue(order, `${s}shipproductsQty${p}`) ||
                       getCaseInsensitiveValue(order, `${s}ShipProductsQty${p}`);
        const unit = getCaseInsensitiveValue(order, `${s}shipproductsunit${p}`) ||
                     getCaseInsensitiveValue(order, `${s}ShipProductsUnit${p}`) || '';
        const qty = parseQuantity(qtyRaw);
        details.shipmentProducts[s].push({ name, qty, unit });
        if (name.includes(TARGET_PRODUCT_NAME)) {
          details.hasTargetProduct = true;
          details.totalShippedQty += qty;
        }
      }
    }

    details.remainingQty = details.totalOrderedQty - details.totalShippedQty;
    return details;
  }

  // ---------- Main execution ----------
  (async () => {
    let invoices = await waitForData();

    // If still no data, give user manual override option
    if (!invoices || invoices.length === 0) {
      console.warn("No invoices data found automatically. You can manually set window.__DEBUG_INVOICES__ = yourDataArray and re-run this script.");
      console.log("Example: window.__DEBUG_INVOICES__ = [ { orderId: '123', name: 'Customer', ... } ];");
      return;
    }

    console.log(`📊 Analyzing ${invoices.length} invoices...`);

    const foundOrders = [];
    const stats = {
      totalOrdersWithTarget: 0,
      totalOrderedQty: 0,
      totalShippedQty: 0,
      totalRemainingQty: 0,
      ordersMissingShipment: 0,
      ordersWithPartialShipment: 0
    };

    invoices.forEach(order => {
      const details = analyzeOrder(order);
      if (details.hasTargetProduct) {
        foundOrders.push(details);
        stats.totalOrdersWithTarget++;
        stats.totalOrderedQty += details.totalOrderedQty;
        stats.totalShippedQty += details.totalShippedQty;
        stats.totalRemainingQty += details.remainingQty;
        if (details.totalShippedQty === 0) stats.ordersMissingShipment++;
        else if (details.totalShippedQty < details.totalOrderedQty) stats.ordersPartialShipment++;
      }
    });

    if (foundOrders.length === 0) {
      console.log(`%c🔍 No orders found containing "${TARGET_PRODUCT_NAME}"`, "color: orange; font-weight: bold;");
    } else {
      console.log(`%c✅ Found ${foundOrders.length} orders containing "${TARGET_PRODUCT_NAME}":`, "color: green; font-weight: bold;");
      
      // Summary statistics
      console.groupCollapsed("📈 Summary Statistics");
      console.log(`Total orders with target product: ${stats.totalOrdersWithTarget}`);
      console.log(`Total ordered quantity: ${stats.totalOrderedQty}`);
      console.log(`Total shipped quantity: ${stats.totalShippedQty}`);
      console.log(`Total remaining quantity: ${stats.totalRemainingQty}`);
      console.log(`Orders with zero shipments: ${stats.ordersMissingShipment}`);
      console.log(`Orders with partial shipments: ${stats.ordersPartialShipment}`);
      console.groupEnd();

      // Detailed list
      foundOrders.forEach(order => {
        console.groupCollapsed(`📦 Order: ${order.orderId} - ${order.customer} (Ordered: ${order.totalOrderedQty}, Shipped: ${order.totalShippedQty}, Remaining: ${order.remainingQty})`);
        if (order.orderProducts.length) {
          console.log("📋 Order Products:");
          console.table(order.orderProducts);
        }
        let hasAnyShipment = false;
        for (let s = 1; s <= 10; s++) {
          if (order.shipmentProducts[s] && order.shipmentProducts[s].length) {
            hasAnyShipment = true;
            console.log(`🚚 Shipment Stage ${s}:`);
            console.table(order.shipmentProducts[s]);
          }
        }
        if (!hasAnyShipment) console.warn("⚠️ No shipment products found for this order.");
        console.groupEnd();
      });
    }

    console.log("%c--- Diagnostic Complete ---", "color: #5A5A40; font-weight: bold;");
    console.log("💡 Recommendation: If the product appears in 'Order Products' but NOT in 'Shipment Products', it won't be counted in statistics. Ensure the shipment product list is populated.");
    console.log("💡 If you see quantity mismatches, check that shipment quantities are recorded correctly (including unit conversion).");
  })();
})();