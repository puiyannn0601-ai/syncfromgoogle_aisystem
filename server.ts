import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import * as XLSX from 'xlsx';
import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { fileURLToPath } from 'url';
import multer from 'multer';
import firebaseConfig from './firebase-applet-config.json' assert { type: 'json' };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Check for global fetch (Node.js 18+)
if (typeof fetch === 'undefined') {
  console.warn('CRITICAL: Global fetch is not available. n1n.ai API calls will fail. Please ensure you are using Node.js 18+ or a polyfill.');
}

// Initialize Firebase Admin
if (!admin.apps.length) {
  const projectId = firebaseConfig.projectId;
  const primaryBucket = "gen-lang-client-0000013788.firebasestorage.app";
  const bucketNameWithPrefix = `gs://${primaryBucket}`;
  
  console.log(`Initializing Firebase Admin with bucket: ${bucketNameWithPrefix} using applicationDefault()`);
  
  try {
    admin.initializeApp({
      credential: admin.credential.applicationDefault(),
      storageBucket: bucketNameWithPrefix,
      projectId: projectId
    });
  } catch (e) {
    console.error('Firebase Admin initialization failed:', e);
  }
}

// Access the specific Firestore database
const db = getFirestore(firebaseConfig.firestoreDatabaseId);

const colLetterToIndex = (letter: string) => {
  if (!letter) return -1;
  const cleanLetter = letter.toUpperCase().replace(/[^A-Z]/g, '');
  let index = 0;
  for (let i = 0; i < cleanLetter.length; i++) {
    index = index * 26 + (cleanLetter.charCodeAt(i) - 64);
  }
  return index - 1;
};

// Streamlined Bucket Discovery
let bucket: any = null;

async function initializeBucket() {
  if (bucket) return;
  
  const storage = getStorage();
  const configBucket = firebaseConfig.storageBucket;
  const projectId = firebaseConfig.projectId;

  // Primary bucket as requested by user
  const primaryBucket = "gen-lang-client-0000013788.firebasestorage.app";
  
  // Try candidates, prioritizing the primary one
  const candidates = [
    primaryBucket,
    configBucket,
    `${projectId}.firebasestorage.app`,
    `${projectId}.appspot.com`,
    projectId,
    `staging.${projectId}.appspot.com`
  ].filter(Boolean).map(c => c!.replace('gs://', '')) as string[];

  // Remove duplicates
  const uniqueCandidates = [...new Set(candidates)];
  console.log(`Searching for a valid bucket among: ${uniqueCandidates.join(', ')}`);

  // FIRST: Try the default bucket from admin.storage()
  try {
    console.log("Checking default bucket from admin.storage()...");
    const b = admin.storage().bucket();
    if (b && b.name) {
      bucket = b;
      console.log(`Using default bucket: ${bucket.name}`);
      return;
    } else {
      console.log("Default bucket name is empty or bucket is null.");
    }
  } catch (e: any) {
    console.log(`Error checking default bucket: ${e.message}`);
  }

  console.log(`Checking candidate buckets: ${uniqueCandidates.join(', ')}`);
  for (const name of uniqueCandidates) {
    try {
      console.log(`Attempting bucket: ${name}`);
      const b = storage.bucket(name);
      
      if (name === primaryBucket) {
        console.log(`Checking primary bucket existence: ${name}`);
        try {
          // Add a timeout to the exists() call
          const existsPromise = b.exists();
          const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout checking bucket existence')), 5000));
          const [exists] = await Promise.race([existsPromise, timeoutPromise]) as [boolean];
          
          if (exists) {
            bucket = b;
            console.log(`SUCCESS: Verified primary bucket: ${name}`);
            return;
          } else {
            console.log(`Primary bucket ${name} does not exist.`);
          }
        } catch (existsError: any) {
          if (existsError.message.includes('permission') || existsError.code === 403 || existsError.message.includes('Timeout')) {
            console.warn(`Permission denied or timeout checking primary bucket ${name}, but using it anyway as fallback.`);
            bucket = b;
            return;
          }
          console.log(`Error checking primary bucket ${name}: ${existsError.message}`);
          throw existsError;
        }
      } else {
        console.log(`Checking candidate bucket existence: ${name}`);
        try {
          const existsPromise = b.exists();
          const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout checking bucket existence')), 3000));
          const [exists] = await Promise.race([existsPromise, timeoutPromise]) as [boolean];
          
          if (exists) {
            bucket = b;
            console.log(`SUCCESS: Found verified candidate bucket: ${name}`);
            return;
          } else {
            console.log(`Candidate bucket ${name} does not exist.`);
          }
        } catch (e: any) {
          console.log(`Skipping bucket ${name} due to error or timeout: ${e.message}`);
        }
      }
    } catch (e: any) {
      console.log(`Error with bucket ${name}: ${e.message}`);
    }
  }

  if (!bucket && primaryBucket) {
    console.log(`Final fallback: Using primary bucket ${primaryBucket} without verification.`);
    bucket = storage.bucket(primaryBucket);
  }
}

// Configure Multer for memory storage
const upload = multer({ 
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

async function startServer() {
  console.log('Starting Express server... NODE_ENV:', process.env.NODE_ENV);
  
  // Initialize bucket in background
  initializeBucket().catch(err => {
    console.error("Background bucket discovery failed:", err);
  });

  const app = express();
  const PORT = 3000; // MUST be 3000 as per infrastructure

  // Global Request Logger
  app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
    next();
  });

  // Middleware
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  // API Routes
  app.get('/api/health', async (req, res) => {
    console.log('GET /api/health received');
    
    res.json({ 
      status: 'ok', 
      projectId: admin.app().options.projectId || 'default',
      databaseId: firebaseConfig.firestoreDatabaseId,
      currentBucket: bucket ? bucket.name : 'not initialized',
      configBucket: firebaseConfig.storageBucket
    });
  });

  // Check n1n.ai API Key
  app.post('/api/check-key', async (req, res) => {
    let { key } = req.body;
    console.log(`[API_CHECK] Received key: ${key ? 'provided' : 'missing'}`);
    
    // If no key provided or placeholder, try environment variable
    if (!key || key === 'ENV_KEY' || key === 'MY_N1N_API_KEY') {
      key = process.env.N1N_API_KEY || process.env.VITE_N1N_API_KEY || process.env.API_KEY;
      console.log(`[API_CHECK] Using env key: ${key ? 'found' : 'not found'}`);
    }

    if (!key) {
      console.error('[API_CHECK] No API key found in request or environment');
      return res.json({ status: 'missing' });
    }

    try {
      console.log('[API_CHECK] Verifying key with n1n.ai API (models list)...');
      // Use n1n.ai models list endpoint as a standard verification method
      const response = await fetch('https://api.n1n.ai/v1/models', {
        method: 'GET',
        headers: { 
          'Authorization': `Bearer ${key}`
        }
      });

      console.log(`[API_CHECK] n1n.ai API response status: ${response.status}`);

      if (response.ok) {
        console.log('[API_CHECK] Key is VALID');
        res.json({ status: 'ready' });
      } else {
        const data = await response.json().catch(() => ({}));
        console.error('[API_CHECK] Key is INVALID:', data.error?.message || data.message || 'Unknown error');
        res.json({ 
          status: 'invalid',
          error: 'Invalid API Key', 
          message: data.error?.message || data.message || 'Unknown error' 
        });
      }
    } catch (err) {
      console.error('[API_CHECK] Verification request failed:', err);
      // Fallback: if network fails but key exists, we might still want to say it's "ready" or "error"
      res.json({ status: 'error', error: 'Failed to verify API Key', details: String(err) });
    }
  });

  // Server-side Upload Proxy
  app.post('/api/upload', (req, res, next) => {
    console.log(`[UPLOAD] POST /api/upload request started: ${req.url} - ${req.method} - Content-Type: ${req.headers['content-type']}`);
    next();
  }, upload.single('file'), async (req, res) => {
    console.log('[UPLOAD] Multer finished parsing form data');
    try {
      if (!req.file) {
        console.error('[UPLOAD] No file found in the request after multer processing.');
        return res.status(400).json({ error: 'No file uploaded' });
      }

      const { path: storagePath } = req.body;
      if (!storagePath) {
        console.error('[UPLOAD] Storage path is missing in the request body.');
        return res.status(400).json({ error: 'Storage path is required' });
      }

      console.log(`[UPLOAD] File received: ${req.file.originalname}, size: ${req.file.size} bytes, mimetype: ${req.file.mimetype}`);
      
      if (!bucket) {
        console.log('[UPLOAD] Bucket not initialized, attempting to initialize now...');
        await initializeBucket();
      }
      
      if (!bucket) {
        throw new Error("Storage bucket could not be initialized. No valid bucket found.");
      }

      console.log(`[UPLOAD] Proxying upload to: ${storagePath} in bucket: ${bucket.name}`);
      
      let file = bucket.file(storagePath);
      
      try {
        await file.save(req.file.buffer, {
          metadata: {
            contentType: req.file.mimetype,
          },
          resumable: false
        });
      } catch (saveError: any) {
        console.error(`Bucket save failed for bucket ${bucket.name}: ${saveError.message}`);
        // If it fails, try one last time to re-discover
        await initializeBucket();
        file = bucket.file(storagePath);
        await file.save(req.file.buffer, {
          metadata: {
            contentType: req.file.mimetype,
          },
          resumable: false
        });
      }

      console.log(`File saved successfully to bucket: ${bucket.name}. Generating URL...`);
      
      let url;
      try {
        // Try to generate a signed URL, but handle the common IAM API error
        const [signedUrl] = await file.getSignedUrl({
          action: 'read',
          expires: '03-01-2500',
        });
        url = signedUrl;
      } catch (signingError: any) {
        // Fallback: Make the file public and use the direct link
        // This is necessary when IAM Service Account Credentials API is disabled
        try {
          await file.makePublic();
          url = `https://storage.googleapis.com/${bucket.name}/${encodeURIComponent(storagePath)}`;
          console.log(`Fallback to public URL successful: ${url}`);
        } catch (publicError: any) {
          console.error(`Public fallback failed: ${publicError.message}`);
          throw new Error(`Failed to generate access URL: ${signingError.message}`);
        }
      }

      if (!url) {
        throw new Error("Failed to generate access URL for the uploaded file.");
      }

      console.log(`URL generated successfully: ${url.substring(0, 50)}...`);
      
      // Return only the URL to the frontend. 
      // The frontend will handle n1n.ai extraction and Firestore saving.
      res.json({ url });
    } catch (error) {
      console.error('Error in proxy upload:', error);
      res.status(500).json({ 
        error: 'Failed to proxy upload', 
        details: error instanceof Error ? error.message : String(error) 
      });
    }
  });

  // Export Daily Report Endpoint
  app.get('/api/export-daily', async (req, res) => {
    console.log('Generating on-demand excel export');
    try {
      const snapshot = await db.collection('invoices').get();
      const records = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      console.log(`Found ${records.length} records for export`);

      if (records.length === 0) {
        return res.status(404).json({ error: 'No records to export' });
      }

      // Fetch gift mappings
      const giftMappingsSnapshot = await db.collection('settings').doc('inventory').get();
      const giftMappings = giftMappingsSnapshot.exists ? (giftMappingsSnapshot.data()?.giftMappings || []) : [];

      // Fetch column mapping
      const mappingSnapshot = await db.collection('settings').doc('dataProcessing').get();
      const mappingRows = mappingSnapshot.exists ? (mappingSnapshot.data()?.defaultMapping || []) : [];

      const processedOrderIdShipTotal = new Set<string>();

      // Apply gift mappings to records
      const processedRecords = records.map((record: any) => {
        let giftList = record.giftList || '';
        if (giftList && giftMappings.length > 0) {
          giftMappings.forEach((mapping: any) => {
            const regex = new RegExp(mapping.sku, 'g');
            giftList = giftList.replace(regex, mapping.productName);
          });
        }
        
        // Format dates for Excel
        const createdAt = record.createdAt && record.createdAt.toDate ? record.createdAt.toDate().toISOString() : record.createdAt;
        
        // Rename totalProductName5 to orderProductName5 if it exists (for old records)
        const orderProductName5 = record.orderProductName5 || record.totalProductName5 || "";
        
        // Handle shipTotal once per orderId
        let shipTotalValue = 0;
        if (!processedOrderIdShipTotal.has(record.orderId)) {
          shipTotalValue = record.shipTotal || 0;
          processedOrderIdShipTotal.add(record.orderId);
        }

        // Quantity transformation logic: "7包" = 1盒, "14包" = 2盒, etc.
        const transformQuantity = (name: string, currentQty: string) => {
          if (!name) return currentQty;
          const n = String(name);
          const q = String(currentQty);
          if (n.includes("7包")) return "1盒";
          if (n.includes("14包")) return "2盒";
          if (n.includes("21包")) return "3盒";
          if (n.includes("28包")) return "4盒";
          return q;
        };

        // Build a row based on mapping (A-AP) - 42 columns
        // User requested AQ-AV (43-48) to be empty. 
        // We ensure the row is at least 48 columns long and filled with empty strings.
        // We also restrict mapping to columns A-AP (indices 0-41) to ensure AQ-AV remain empty.
        const row = new Array(48).fill(""); 
        
        // Map fields to record keys
        const fieldMap: any = {
          name: record.name || "",
          countryCode: record.countryCode || "",
          phone: record.phone || "",
          allowCampaign: record.allowCampaign || false,
          allowSMS: record.allowSMS || false,
          attribute1: record.attribute1 || "",
          attribute2: record.attribute2 || "",
          channel: record.channel || "",
          address: record.address || "",
          orderId: record.orderId || "",
          orderDate: record.orderDate || "",
          giftList: giftList || "",
          giftDelivery: record.giftDelivery || "",
          shipTotal: shipTotalValue,
          remarks: record.remarks || "", 
          csName: record.csName || "",
          orderTime: record.orderTime || 0
        };

        // Dynamically add all OrderProductName and QTY fields (up to 20)
        for (let i = 1; i <= 20; i++) {
          const nameKey = `orderProductName${i}`;
          const qtyKey = `orderProductQTY${i}`;
          const pascalNameKey = `OrderProductName${i}`;
          const pascalQtyKey = `OrderProductQTY${i}`;
          
          const nameVal = record[nameKey] || record[pascalNameKey] || "";
          const qtyVal = record[qtyKey] || record[pascalQtyKey] || "";
          
          fieldMap[nameKey] = nameVal;
          fieldMap[qtyKey] = transformQuantity(nameVal, qtyVal);
          fieldMap[pascalNameKey] = nameVal;
          fieldMap[pascalQtyKey] = fieldMap[qtyKey];
        }

        // Dynamically add all Ship fields (up to 10)
        for (let i = 1; i <= 10; i++) {
          const shipDateKey = `shipDate${i}`;
          const shipDateKeyPascal = `ShipDate${i}`;
          const shipMethodKey = `shipMethod${i}`;
          const shipMethodKeyPascal = `ShipMethod${i}`;
          const shipLocationKey = `shipLocation${i}`;
          const shipLocationKeyPascal = `ShipLocation${i}`;
          const shipRemainingKey = `shipRemaining${i}`;
          const shipRemainingKeyPascal = `ShipRemaining${i}`;
          const statusKey = `status${i}`;
          const statusKeyPascal = `Status${i}`;
          
          fieldMap[shipDateKey] = record[shipDateKey] || record[shipDateKeyPascal] || "";
          fieldMap[shipMethodKey] = record[shipMethodKey] || record[shipMethodKeyPascal] || "";
          fieldMap[shipLocationKey] = record[shipLocationKey] || record[shipLocationKeyPascal] || "";
          fieldMap[shipRemainingKey] = record[shipRemainingKey] || record[shipRemainingKeyPascal] || "";
          fieldMap[statusKey] = record[statusKey] || record[statusKeyPascal] || "";

          // Handle shipproducts
          for (let j = 1; j <= 10; j++) {
            const key = `${i}shipproducts${j}`;
            const qtyKey = `${i}shipproductsqty${j}`;
            fieldMap[key] = record[key] || "";
            fieldMap[qtyKey] = record[qtyKey] || "";
          }
        }

        mappingRows.forEach((mapping: any) => {
          const colIndex = colLetterToIndex(mapping.input);
          if (colIndex >= 0 && colIndex < 42) { // Only map up to column AP (index 41)
            row[colIndex] = fieldMap[mapping.output] !== undefined ? fieldMap[mapping.output] : "";
          }
        });

        return row;
      });

      // Generate Excel using AOA (Array of Arrays)
      const worksheet = XLSX.utils.aoa_to_sheet(processedRecords);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Invoices');
      const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename=Daily_Report_${new Date().toISOString().split('T')[0]}.xlsx`);
      res.send(buffer);
    } catch (error) {
      console.error('Error in on-demand export:', error);
      res.status(500).json({ error: 'Failed to generate export' });
    }
  });

  // Catch-all for API routes that don't exist to prevent them from falling through to Vite
  app.all('/api/*', (req, res) => {
    console.warn(`API route not found: ${req.method} ${req.url}`);
    res.status(404).json({ error: `API route not found: ${req.url}` });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Global Error Handler
  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    console.error('Unhandled Server Error:', err);
    if (res.headersSent) {
      return next(err);
    }
    res.status(err.status || 500).json({
      error: 'Internal Server Error',
      message: err.message || String(err),
      details: err.details || undefined,
      stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
    });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[${new Date().toISOString()}] SERVER READY: Listening on http://0.0.0.0:${PORT}`);
  });
}

// Global Process Error Handlers
process.on('uncaughtException', (err) => {
  console.error('[CRITICAL] Uncaught Exception:', err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('[CRITICAL] Unhandled Rejection at:', promise, 'reason:', reason);
});

startServer().catch(err => {
  console.error('[CRITICAL] Failed to start server:', err);
});
