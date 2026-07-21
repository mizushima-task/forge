#!/usr/bin/env python3
"""夜間ドライバ: tasks/*.task を1件ずつ qwen に実装させ、Claudeゲートに通す。

PASS → コミット。MAX_RETRIES 回差し戻しても通らなければ [NEEDS-REVIEW] として
退避コミットし次へ進む（翌朝の人間レビュー対象）。人間の承認は挟まない。
作業は WORK_REPO（未設定なら work/scratch）で行い、push は一切しない。

稼働は NIGHT_START:00〜NIGHT_END:00 の時間窓内のみ（タスク境界で判定するので
実装/コミット中に切られることはない）。窓外に入ったらその走行は終了する。

使い方:
  python3 bin/drive.py             # 手動で1回
  bash bin/run_overnight.sh        # 夜間無人（ログ複製付き）

タスク形式（tasks/NN-name.task）:
  TARGET: src/foo.ts      ← WORK_REPO からの相対パス
  ---
  qwen への指示（1ファイルに閉じる粒度で書く）

消化したタスクは .done / .needs-review にリネームされ、再走行では処理されない。
"""
import os
import pathlib
import re
import subprocess
import sys
import time

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'bin'))
from ollama_ask import ask, load_env  # noqa: E402


def sh(args, cwd, check=True):
    r = subprocess.run(args, cwd=str(cwd), capture_output=True, text=True)
    if check and r.returncode != 0:
        raise RuntimeError(f'command failed: {args}\n{r.stderr}')
    return r.stdout


def strip_fences(text):
    """qwen がコードフェンスで包んできた場合に中身だけ取り出す"""
    t = text.strip()
    m = re.match(r'^```[\w.+-]*\n(.*)\n```$', t, re.S)
    return (m.group(1) if m else t) + '\n'


def parse_task(path):
    m = re.match(r'TARGET:\s*(.+?)\s*\n---\s*\n(.*)', path.read_text(encoding='utf-8'), re.S)
    if not m:
        return None, None
    return m.group(1).strip(), m.group(2).strip()


def claude_gate(content, label):
    """claude_review.sh に stdin で渡す。hermetic 化はスクリプト側で行う"""
    r = subprocess.run(
        ['bash', str(ROOT / 'bin' / 'claude_review.sh'), label],
        input=content, capture_output=True, text=True)
    return r.stdout


def build_prompt(instruction, target, current, feedback):
    p = [f'Task: produce the complete content of the file `{target}`.', '', instruction]
    if current:
        p += ['', '--- CURRENT FILE CONTENT (needs revision) ---', current]
    if feedback:
        p += ['', '--- REVIEWER FEEDBACK (address this) ---', feedback]
    p += ['', 'Output ONLY the full file content. No explanations, no markdown fences.']
    return '\n'.join(p)


def in_window(night_start, night_end):
    """現在時刻が稼働時間窓 [night_start, night_end) 内なら True。
    NIGHT_START <= NIGHT_END を前提（例 2..9）。0..24 なら常時 True。"""
    hour = time.localtime().tm_hour
    return night_start <= hour < night_end


def main():
    env = load_env()
    work_repo = os.path.expanduser(
        os.path.expandvars(env.get('WORK_REPO', '') or str(ROOT / 'work' / 'scratch')))
    max_retries = int(env['MAX_RETRIES'])
    max_tasks = int(env['MAX_TASKS'])
    max_minutes = float(env['MAX_MINUTES'])
    night_start = int(env.get('NIGHT_START', '0'))
    night_end = int(env.get('NIGHT_END', '24'))

    work = pathlib.Path(work_repo)
    work.mkdir(parents=True, exist_ok=True)
    if not (work / '.git').exists():
        sh(['git', 'init'], cwd=work)
        sh(['git', 'commit', '--allow-empty', '-m', 'drive: init'], cwd=work)

    taskfiles = sorted((ROOT / 'tasks').glob('*.task'))
    started = time.time()
    ts_run = time.strftime('%Y%m%d-%H%M%S')
    done, needs_review, skipped = [], [], []
    lines = [f'# drive report {ts_run}', '', f'- WORK_REPO: {work}', f'- tasks: {len(taskfiles)}',
             f'- 稼働窓: {night_start:02d}:00-{night_end:02d}:00', '']

    for tf in taskfiles:
        if len(done) + len(needs_review) >= max_tasks:
            lines.append(f'- MAX_TASKS={max_tasks} に到達。残りは次回。')
            break
        if (time.time() - started) / 60 >= max_minutes:
            lines.append(f'- MAX_MINUTES={max_minutes:.0f} に到達。残りは次回。')
            break
        if not in_window(night_start, night_end):
            lines.append(f'- 稼働窓 {night_start:02d}:00-{night_end:02d}:00 の外'
                         f'（現在 {time.localtime().tm_hour:02d}時台）。停止して次回へ。')
            break

        target, instruction = parse_task(tf)
        if not target:
            skipped.append(tf.name)
            lines.append(f'## {tf.name}: SKIP（形式不正: TARGET/--- が見つからない）')
            continue

        print(f'[drive] {tf.name} → {target}', file=sys.stderr)
        tpath = work / target
        tpath.parent.mkdir(parents=True, exist_ok=True)

        verdict, feedback = 'REVISE', ''
        for attempt in range(1, max_retries + 2):
            current = tpath.read_text(encoding='utf-8') if (tpath.exists() and attempt > 1) else ''
            reply, elapsed, _log = ask(
                build_prompt(instruction, target, current, feedback),
                label=f'drive-{tf.stem}-a{attempt}')
            tpath.write_text(strip_fences(reply), encoding='utf-8')
            sh(['git', 'add', '-A'], cwd=work)
            diff = sh(['git', 'diff', '--cached'], cwd=work, check=False)
            if not diff.strip():
                feedback = ('The new content is identical to the previous attempt. '
                            'Produce a corrected, materially different implementation.')
                print(f'[drive]   attempt {attempt}: no diff, retrying', file=sys.stderr)
                continue
            review = claude_gate(
                f'TASK: {instruction}\n\n--- DIFF ---\n{diff}', f'{tf.stem}-a{attempt}')
            m = re.search(r'VERDICT:\s*(PASS|REVISE)', review, re.I)
            verdict = m.group(1).upper() if m else 'REVISE'
            feedback = review
            print(f'[drive]   attempt {attempt}: {verdict} (gen {elapsed:.0f}s)', file=sys.stderr)
            if verdict == 'PASS':
                break

        summary = instruction.splitlines()[0][:60]
        if verdict == 'PASS':
            sh(['git', 'commit', '-m', f'drive: {tf.stem} - {summary}'], cwd=work)
            tf.rename(tf.with_name(tf.name + '.done'))
            done.append(tf.name)
            lines.append(f'## {tf.name}: DONE → {target}')
        else:
            sh(['git', 'commit', '-m', f'[NEEDS-REVIEW] drive: {tf.stem} - {summary}'],
               cwd=work, check=False)
            tf.rename(tf.with_name(tf.name + '.needs-review'))
            needs_review.append(tf.name)
            lines += [f'## {tf.name}: NEEDS-REVIEW → {target}', '', '```',
                      feedback.strip(), '```', '']

    (ROOT / 'logs').mkdir(exist_ok=True)
    report = ROOT / 'logs' / f'drive-{ts_run}.md'
    lines += ['', f'## 集計: done={len(done)}, needs-review={len(needs_review)}, skip={len(skipped)}']
    report.write_text('\n'.join(lines) + '\n', encoding='utf-8')

    # SYNC.md 追記は無人運用の"あれば良い"更新。書き込み失敗（権限等）で
    # 走行全体を落とさない — 警告して続行する。
    sync = ROOT / 'SYNC.md'
    if sync.exists():
        try:
            sync.write_text(
                sync.read_text(encoding='utf-8').rstrip('\n')
                + f'\n- {ts_run} drive: done={len(done)}, needs-review={len(needs_review)}'
                + f' → logs/drive-{ts_run}.md\n',
                encoding='utf-8')
        except OSError as e:
            print(f'[drive] warning: SYNC.md を更新できませんでした: {e}', file=sys.stderr)

    print(f'[drive] done={len(done)} needs-review={len(needs_review)} report={report}',
          file=sys.stderr)


if __name__ == '__main__':
    main()
