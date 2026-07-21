#!/usr/bin/env python3
"""Ollama窓口（ブラックボックス）: タスクを渡すと実装を返す。

使い方:
  python3 bin/ollama_ask.py --task "FizzBuzz を Python で。関数1つだけ。"
  python3 bin/ollama_ask.py --task "docstring を足して" --file path/to/foo.py

標準出力: モデルの回答本文のみ
標準エラー: メタ情報とログパス
ログ: logs/<timestamp>-<label>.json に全やり取りを保存
"""
import argparse
import json
import os
import pathlib
import re
import sys
import time
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent

DEFAULTS = {
    'OLLAMA_MODEL': 'qwen2.5-coder:7b',
    'OLLAMA_HOST': 'http://localhost:11434',
    'NUM_CTX': '8192',
    'TEMPERATURE': '0.1',
    'NUM_PREDICT': '4096',
    'WORK_REPO': '',
    'MAX_RETRIES': '2',
    'MAX_TASKS': '50',
    'MAX_MINUTES': '480',
}

SYSTEM_PROMPT = (
    'You are a precise coding worker. Implement exactly what the task asks. '
    'Output ONLY the requested file content or code. '
    'No explanations, no surrounding prose, no markdown fences unless explicitly requested.'
)


def load_env():
    """config/worker.env を読む。環境変数が優先。"""
    env = dict(DEFAULTS)
    envfile = ROOT / 'config' / 'worker.env'
    if envfile.exists():
        for line in envfile.read_text(encoding='utf-8').splitlines():
            line = line.strip()
            if not line or line.startswith('#') or '=' not in line:
                continue
            k, v = line.split('=', 1)
            env[k.strip()] = os.path.expandvars(v.strip().strip('"').strip("'"))
    for k in env:
        if k in os.environ:
            env[k] = os.environ[k]
    return env


def strip_think(text):
    """思考タグを除去（qwen3 等の thinking モデルに差し替えた場合の保険）"""
    return re.sub(r'<think>.*?</think>\s*', '', text, flags=re.S)


def ask(task, files=(), label='ask', timeout=600, env=None):
    """タスクを Ollama に投げ、(回答本文, 所要秒, ログパス) を返す"""
    env = env or load_env()
    parts = [task]
    for f in files:
        p = pathlib.Path(f)
        body = p.read_text(encoding='utf-8', errors='replace') if p.exists() else '(file not found)'
        parts.append(f'--- FILE: {f} ---\n{body}')
    payload = {
        'model': env['OLLAMA_MODEL'],
        'messages': [
            {'role': 'system', 'content': SYSTEM_PROMPT},
            {'role': 'user', 'content': '\n\n'.join(parts)},
        ],
        'stream': False,
        'options': {
            'num_ctx': int(env['NUM_CTX']),
            'temperature': float(env['TEMPERATURE']),
            'num_predict': int(env['NUM_PREDICT']),
        },
    }
    req = urllib.request.Request(
        env['OLLAMA_HOST'].rstrip('/') + '/api/chat',
        data=json.dumps(payload).encode(),
        headers={'Content-Type': 'application/json'},
    )
    t0 = time.time()
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = json.loads(resp.read())
    elapsed = time.time() - t0
    reply = strip_think(data.get('message', {}).get('content', ''))

    logdir = ROOT / 'logs'
    logdir.mkdir(exist_ok=True)
    ts = time.strftime('%Y%m%d-%H%M%S')
    logpath = logdir / f'{ts}-{label}.json'
    logpath.write_text(
        json.dumps({'request': payload, 'response': data, 'elapsed_sec': elapsed},
                   ensure_ascii=False, indent=2),
        encoding='utf-8')
    return reply, elapsed, logpath


def main():
    ap = argparse.ArgumentParser(description='Ollama窓口: タスク→実装')
    ap.add_argument('--task', required=True, help='モデルへの指示')
    ap.add_argument('--file', action='append', default=[], help='文脈として渡すファイル（複数可）')
    ap.add_argument('--label', default='ask', help='ログファイルのラベル')
    ap.add_argument('--timeout', type=int, default=600,
                    help='秒。タイムアウトは Python 側で実装（timeout コマンド非依存）')
    args = ap.parse_args()
    try:
        reply, elapsed, logpath = ask(args.task, args.file, args.label, args.timeout)
    except (urllib.error.URLError, TimeoutError) as e:
        print(f'[ollama_ask] ERROR: Ollama API に接続できません: {e}', file=sys.stderr)
        sys.exit(1)
    print(reply)
    env = load_env()
    print(f"[ollama_ask] model={env['OLLAMA_MODEL']} elapsed={elapsed:.1f}s log={logpath}",
          file=sys.stderr)


if __name__ == '__main__':
    main()
