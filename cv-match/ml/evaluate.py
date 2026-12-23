"""Đánh giá: python evaluate.py tfidf|e5 [val|test]. Chỉ chạy test khi đã chốt mô hình."""
import json
import sys
import time

from sklearn.metrics import classification_report

from dataset import LABELS, load
from train import load_model


def evaluate(model, rows: list[dict]) -> dict:
    texts = [row["text"] for row in rows]
    model.predict(texts[:1])  # nạp model trước khi đo giờ
    start = time.perf_counter()
    predicted = model.predict(texts)
    elapsed = (time.perf_counter() - start) * 1000
    report = classification_report([row["label"] for row in rows], predicted, labels=list(LABELS),
                                   output_dict=True, zero_division=0)
    return {"macro_f1": report["macro avg"]["f1-score"],
            "per_label": {label: report[label] for label in LABELS},
            "ms_per_sentence": elapsed / len(texts)}


if __name__ == "__main__":
    kind = sys.argv[1] if len(sys.argv) > 1 else "tfidf"
    split = sys.argv[2] if len(sys.argv) > 2 else "val"
    print(json.dumps(evaluate(load_model(f"artifacts/{kind}.joblib"), load(f"data/{split}.jsonl")), indent=2))
