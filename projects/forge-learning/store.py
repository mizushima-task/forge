import sqlite3
import hashlib
import datetime
import os

DB_PATH = os.getenv("EXEMPLAR_DB", "exemplars.sqlite")

def init_db():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS exemplars (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ts TEXT NOT NULL,
            instruction TEXT NOT NULL,
            output TEXT NOT NULL,
            source TEXT,
            ihash TEXT UNIQUE NOT NULL
        )
    ''')
    conn.commit()
    conn.close()

init_db()  # Initialize the database at import time

def add_exemplar(instruction: str, output: str, source: str = "") -> bool:
    ihash = hashlib.sha256(instruction.encode()).hexdigest()
    ts = datetime.datetime.now(datetime.timezone.utc).isoformat()
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    try:
        cursor.execute('''
            INSERT OR IGNORE INTO exemplars (ts, instruction, output, source, ihash)
            VALUES (?, ?, ?, ?, ?)
        ''', (ts, instruction, output, source, ihash))
        conn.commit()
        return cursor.rowcount == 1
    except sqlite3.IntegrityError:
        return False
    finally:
        conn.close()

def count() -> int:
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('SELECT COUNT(*) FROM exemplars')
    result = cursor.fetchone()[0]
    conn.close()
    return result

def all_exemplars() -> list[dict]:
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('SELECT id, ts, instruction, output, source FROM exemplars ORDER BY id DESC')
    rows = cursor.fetchall()
    conn.close()
    return [{'id': row[0], 'ts': row[1], 'instruction': row[2], 'output': row[3], 'source': row[4]} for row in rows]

if __name__ == "__main__":
    print(count())
