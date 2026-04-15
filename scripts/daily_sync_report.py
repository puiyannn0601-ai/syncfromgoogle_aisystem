import firebase_admin
from firebase_admin import credentials, firestore
import pandas as pd
from datetime import datetime
import os

# 1. Setup Firebase Admin SDK
# You need to download your service account key from Firebase Console -> Project Settings -> Service Accounts
# and save it as 'serviceAccountKey.json' in the same directory as this script.
cred = credentials.Certificate('serviceAccountKey.json')
firebase_admin.initialize_app(cred)

db = firestore.client()

def export_member_data():
    print(f"[{datetime.now()}] Starting Member Data Sync...")
    
    # 2. Read data from Firestore
    # Assuming 'invoices' is the unified profile source
    docs = db.collection('invoices').stream()
    
    data = []
    errors = []
    
    for doc in docs:
        doc_data = doc.to_dict()
        doc_data['id'] = doc.id
        
        # 3. Data Validation Logic
        is_valid = True
        error_msg = []
        
        # Validate Phone (Example: Hong Kong 8-digit number)
        phone = str(doc_data.get('phone', ''))
        if not phone.isdigit() or len(phone) < 8:
            is_valid = False
            error_msg.append(f"Invalid Phone: {phone}")
            
        # Validate Name
        name = doc_data.get('name', '')
        if not name or len(name.strip()) == 0:
            is_valid = False
            error_msg.append("Missing Name")
            
        if is_valid:
            data.append(doc_data)
        else:
            doc_data['validation_errors'] = "; ".join(error_msg)
            errors.append(doc_data)
            
    # 4. Export to Excel
    df = pd.DataFrame(data)
    error_df = pd.DataFrame(errors)
    
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    output_file = f"Member_Report_{timestamp}.xlsx"
    error_log = f"Validation_Errors_{timestamp}.xlsx"
    
    with pd.ExcelWriter(output_file) as writer:
        df.to_excel(writer, index=False, sheet_name='Unified_Profiles')
        
    if not error_df.empty:
        with pd.ExcelWriter(error_log) as writer:
            error_df.to_excel(writer, index=False, sheet_name='Errors')
        print(f"⚠️ Found {len(errors)} invalid records. Check {error_log}")
    
    print(f"✅ Exported {len(data)} valid records to {output_file}")

if __name__ == "__main__":
    export_member_data()

# --- CRON JOB SETUP (Linux) ---
# 1. Open crontab: crontab -e
# 2. Add line for daily execution at 2 AM:
# 0 2 * * * /usr/bin/python3 /path/to/your/script/export_script.py >> /path/to/your/script/sync.log 2>&1

# --- SCHEDULED TASK SETUP (Windows) ---
# 1. Open Task Scheduler
# 2. Create Basic Task -> Name: "Daily Member Sync"
# 3. Trigger: Daily -> Time: 02:00:00
# 4. Action: Start a Program -> Program/script: python.exe
# 5. Add arguments: C:\path\to\your\script\export_script.py
