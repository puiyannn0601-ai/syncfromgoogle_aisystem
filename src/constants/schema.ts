
export const CANONICAL_INVOICE_FIELDS = [
  'name',
  'phone',
  'address',
  'orderid',
  'orderdate',
  'channel',
  'sourcetype',
  'uploadid',
  'shiptotal',
  'remarks',
  'giftlist',
  'status',
  'createdat',
  'updatedat',
  // Order products
  ...Array.from({ length: 20 }, (_, i) => `orderproductname${i + 1}`),
  ...Array.from({ length: 20 }, (_, i) => `orderproductqty${i + 1}`),
  ...Array.from({ length: 20 }, (_, i) => `orderproductunit${i + 1}`),
  // Shipping stages
  ...Array.from({ length: 10 }, (_, i) => `shipdate${i + 1}`),
  ...Array.from({ length: 10 }, (_, i) => `shipDate${i + 1}`),
  ...Array.from({ length: 10 }, (_, i) => `ShipDate${i + 1}`),
  ...Array.from({ length: 10 }, (_, i) => `shipmethod${i + 1}`),
  ...Array.from({ length: 10 }, (_, i) => `shipMethod${i + 1}`),
  ...Array.from({ length: 10 }, (_, i) => `ShipMethod${i + 1}`),
  'deliveryDate',
  'deliverydate',
  ...Array.from({ length: 10 }, (_, i) => `shipaddress${i + 1}`),
  ...Array.from({ length: 10 }, (_, i) => `shipremarks${i + 1}`),
  ...Array.from({ length: 10 }, (_, i) => `shiplocation${i + 1}`),
  ...Array.from({ length: 10 }, (_, i) => `shipremaining${i + 1}`),
  ...Array.from({ length: 10 }, (_, i) => `cs${i + 1}`),
  ...Array.from({ length: 10 }, (_, i) => `sfnumber${i + 1}`),
  // Shipping products (nested-like structure in flat schema)
  ...Array.from({ length: 10 }, (_, i) => 
    Array.from({ length: 10 }, (_, j) => [
      `${i + 1}shipproducts${j + 1}`,
      `${i + 1}shipproductsqty${j + 1}`,
      `${i + 1}shipproductsunit${j + 1}`,
      `${i + 1}shipproductsspecial${j + 1}`
    ]).flat()
  ).flat(),
  // Technical fields
  'uid',
  '_raw',
  'raw_snapshot',
  'mapping_snapshot',
  '__source_indices',
  '__original_index'
];

export const FIELD_ALIAS: Record<string, string[]> = {
  orderid: ['訂單編號', '訂單號', 'order id', 'order_no', 'OrderID', 'Order ID'],
  name: ['姓名', '客戶姓名', 'name', 'Name', 'Customer Name'],
  phone: ['電話', '手機', '聯絡電話', 'phone', 'Phone', 'Mobile', 'Tel', 'Contact'],
  address: ['地址', '送貨地址', 'address', 'Address', 'Shipping Address'],
  orderdate: ['訂單日期', '日期', 'order date', 'Order Date', 'OrderDate'],
  productname: ['產品名稱', '商品名稱', '品名', 'product name', 'Product Name'],
  productqty: ['數量', '訂購數量', 'qty', 'quantity', 'Quantity'],
  remarks: ['備註', 'remarks', 'Remarks', 'Remark'],
  shiptotal: ['總數量', 'ship total', 'ShipTotal', 'shipTotal']
};
