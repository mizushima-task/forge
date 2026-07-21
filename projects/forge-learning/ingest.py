import os
import sys
import re
import argparse
import glob
import store

SECRET = re.compile(r"sk-[A-Za-z0-9]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}")

def redact(text):
    return SECRET.sub("<REDACTED>", text)

def process_task_file(taskfile, work_repo):
    with open(taskfile, 'r') as f:
        text = f.read()
    
    match = re.match(r"TARGET:\s*(.+?)\s*\n---\s*\n(.*)", text, re.S)
    if not match:
        print(f"Skipping {taskfile}: no match", file=sys.stderr)
        return False
    
    target = match.group(1)
    instruction = match.group(2).strip()
    
    produced = os.path.join(work_repo, target)
    if not os.path.isfile(produced):
        print(f"Skipping {taskfile}: missing produced file {produced}", file=sys.stderr)
        return False
    
    with open(produced, 'r') as f:
        output = f.read().strip()
    
    if not output:
        print(f"Skipping {taskfile}: empty output", file=sys.stderr)
        return False
    
    redacted_output = redact(output)
    added = store.add_exemplar(instruction, redacted_output, source=os.path.basename(taskfile))
    return added

def main():
    parser = argparse.ArgumentParser(description="Ingest completed task files into the exemplar store.")
    parser.add_argument("--tasks-dir", default=os.path.expanduser("~/projects/forge-bridge/tasks"), help="Directory containing completed task files named '*.task.done'")
    parser.add_argument("--work-repo", default=os.path.expanduser("~/projects/forge-app"), help="Directory containing the produced files.")
    
    args = parser.parse_args()
    
    new = 0
    skipped = 0
    
    for taskfile in sorted(glob.glob(os.path.join(args.tasks_dir, "*.task.done"))):
        if process_task_file(taskfile, args.work_repo):
            new += 1
        else:
            skipped += 1
    
    print(f"ingested={new} skipped={skipped} total_in_store={store.count()}")

if __name__ == "__main__":
    main()
