#!/usr/bin/env python3
"""QLoRA が載るかの実測スモーク。

使い方:
  python qlora_smoke.py <model_name> <max_seq_len>
例:
  python qlora_smoke.py unsloth/Qwen2.5-Coder-3B-Instruct-bnb-4bit 1024
  python qlora_smoke.py unsloth/Qwen2.5-Coder-7B-Instruct-bnb-4bit 1024

出力の最終行に RESULT ... を1行で出す。OOM は捕捉して報告する。
"""
import sys
import torch

def main():
    model_name = sys.argv[1] if len(sys.argv) > 1 else "unsloth/Qwen2.5-Coder-3B-Instruct-bnb-4bit"
    max_seq = int(sys.argv[2]) if len(sys.argv) > 2 else 1024

    from unsloth import FastLanguageModel
    from trl import SFTTrainer, SFTConfig
    from datasets import Dataset

    torch.cuda.reset_peak_memory_stats()

    model, tokenizer = FastLanguageModel.from_pretrained(
        model_name=model_name,
        max_seq_length=max_seq,
        load_in_4bit=True,
        dtype=None,
    )
    load_peak = torch.cuda.max_memory_reserved() / 1e9

    model = FastLanguageModel.get_peft_model(
        model,
        r=16,
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj",
                        "gate_proj", "up_proj", "down_proj"],
        lora_alpha=16,
        lora_dropout=0,
        bias="none",
        use_gradient_checkpointing="unsloth",
        random_state=3407,
    )

    # bridge のゲートlog を模した最小の教師データ（instruction→gold）
    samples = [
        {"text": tokenizer.apply_chat_template(
            [{"role": "user", "content": f"Write a Python function add{i}(a,b) that returns a+b."},
             {"role": "assistant", "content": f"def add{i}(a, b):\n    return a + b"}],
            tokenize=False)} for i in range(32)
    ]
    ds = Dataset.from_list(samples)

    trainer = SFTTrainer(
        model=model,
        tokenizer=tokenizer,
        train_dataset=ds,
        args=SFTConfig(
            per_device_train_batch_size=1,
            gradient_accumulation_steps=4,
            warmup_steps=1,
            max_steps=10,
            learning_rate=2e-4,
            logging_steps=5,
            optim="adamw_8bit",
            weight_decay=0.01,
            lr_scheduler_type="linear",
            seed=3407,
            max_seq_length=max_seq,
            output_dir="/tmp/qlora_smoke_out",
            report_to="none",
        ),
    )
    trainer.train()
    train_peak = torch.cuda.max_memory_reserved() / 1e9

    print(f"RESULT model={model_name} seq={max_seq} status=FIT "
          f"load_peak_GB={load_peak:.2f} train_peak_GB={train_peak:.2f}")


if __name__ == "__main__":
    try:
        main()
    except torch.cuda.OutOfMemoryError as e:
        peak = torch.cuda.max_memory_reserved() / 1e9
        model_name = sys.argv[1] if len(sys.argv) > 1 else "?"
        max_seq = sys.argv[2] if len(sys.argv) > 2 else "?"
        print(f"RESULT model={model_name} seq={max_seq} status=OOM peak_GB={peak:.2f}")
        print(f"OOM detail: {e}", file=sys.stderr)
        sys.exit(0)
