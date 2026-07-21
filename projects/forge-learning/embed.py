import os
import json
import math
import hashlib
import sqlite3
import urllib.request
import store

OLLAMA = "http://localhost:11434"
EMBED_MODEL = "nomic-embed-text"
DB = os.environ.get("EXEMPLAR_DB", "exemplars.sqlite")

con = sqlite3.connect(DB)
con.execute('''
CREATE TABLE IF NOT EXISTS embeddings (
    ihash TEXT PRIMARY KEY,
    vector TEXT NOT NULL
)
''')

def _ihash(instruction: str) -> str:
    return hashlib.sha256(instruction.encode("utf-8")).hexdigest()

def embed(text: str) -> list[float]:
    body = json.dumps({"model": EMBED_MODEL, "input": text}).encode("utf-8")
    req = urllib.request.Request(f"{OLLAMA}/api/embed", data=body,
          headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req) as resp: data = json.loads(resp.read())
    return data["embeddings"][0]

def index_all() -> int:
    new = 0
    for row in store.all_exemplars():
        h = _ihash(row["instruction"])
        if not con.execute("SELECT 1 FROM embeddings WHERE ihash=?", (h,)).fetchone():
            vec = embed(row["instruction"])
            con.execute("INSERT INTO embeddings(ihash, vector) VALUES(?, ?)", (h, json.dumps(vec)))
            new += 1
    con.commit()
    return new

def _cosine(a: list[float], b: list[float]) -> float:
    dot = sum(x*y for x,y in zip(a,b))
    na = math.sqrt(sum(x*x for x in a))
    nb = math.sqrt(sum(y*y for y in b))
    return 0.0 if na == 0 or nb == 0 else dot/(na*nb)

def search(query: str, k: int = 3) -> list[dict]:
    qv = embed(query)
    exemplar_map = { _ihash(row["instruction"]): row for row in store.all_exemplars() }
    results = []
    for ihash, vector in con.execute("SELECT ihash, vector FROM embeddings"):
        if ihash in exemplar_map:
            score = _cosine(qv, json.loads(vector))
            results.append({**exemplar_map[ihash], "score": score})
    return sorted(results, key=lambda x: x["score"], reverse=True)[:k]
