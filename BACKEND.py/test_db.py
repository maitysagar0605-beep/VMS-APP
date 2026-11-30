# test_db.py
import mysql.connector
from config import DB_CONFIG

try:
    conn = mysql.connector.connect(**DB_CONFIG)
    if conn.is_connected():
        print("✅ SUCCESS: MySQL80 is running and connected to Python!")
        cursor = conn.cursor()
        cursor.execute("SHOW TABLES;")
        tables = cursor.fetchall()
        print("Tables found in vms_db:", tables)
        cursor.close()
        conn.close()
except Exception as e:
    print("❌ CONNECTION FAILED:", e)