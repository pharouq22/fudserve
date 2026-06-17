import sys
sys.path.insert(0, 'c:\\Users\\user\\OneDrive\\Desktop\\fudserve\\fudserve_1\\backend')

import os
os.chdir('c:\\Users\\user\\OneDrive\\Desktop\\fudserve\\fudserve_1\\backend')

from dotenv import load_dotenv
load_dotenv('c:\\Users\\user\\OneDrive\\Desktop\\fudserve\\fudserve_1\\backend\\.env')

import psycopg2
import psycopg2.extras

try:
    conn = psycopg2.connect(
        host=os.getenv("DB_HOST", "localhost"),
        port=os.getenv("DB_PORT", 5432),
        dbname=os.getenv("DB_NAME", "fudserve_db"),
        user=os.getenv("DB_USER", "postgres"),
        password=os.getenv("DB_PASSWORD", ""),
        cursor_factory=psycopg2.extras.RealDictCursor,
    )
    cur = conn.cursor()
    cur.execute("SELECT * FROM services_view ORDER BY created_at DESC")
    rows = cur.fetchall()
    print(f"Query successful! Got {len(rows)} services")
    for row in rows:
        print(dict(row))
    conn.close()
except Exception as e:
    print(f"Error: {e}")
    import traceback
    traceback.print_exc()
