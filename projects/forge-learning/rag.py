import sys
import embed

def build_context(query: str, k: int = 3) -> str:
    results = embed.search(query, k)
    if not results:
        return ""
    context = "# 過去の類似タスクと受理された実装（参考）\n\n"
    for i, r in enumerate(results, start=1):
        context += f"## 例{i}（類似度 {r['score']:.2f}, 出典 {r['source']}）\n"
        context += f"指示:\n{r['instruction']}\n\n"
        context += f"受理された実装:\n{r['output']}\n\n"
    return context

if __name__ == "__main__":
    query = " ".join(sys.argv[1:]).strip() or "テスト"
    print(build_context(query))
