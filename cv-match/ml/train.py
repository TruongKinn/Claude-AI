"""Huấn luyện: python train.py tfidf|e5"""
import sys
from pathlib import Path

import joblib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline

from dataset import load


class Model:
    def __init__(self, kind, estimator, embedder=None):
        self.kind, self.estimator, self.embedder = kind, estimator, embedder

    def _features(self, texts):
        return self.embedder(texts) if self.kind == "e5" else texts

    def predict_with_scores(self, texts: list[str]) -> tuple[list[str], list[float]]:
        probabilities = self.estimator.predict_proba(self._features(texts))
        best = probabilities.argmax(axis=1)
        return ([str(self.estimator.classes_[i]) for i in best],
                [float(row[i]) for row, i in zip(probabilities, best)])

    def predict(self, texts: list[str]) -> list[str]:
        return self.predict_with_scores(texts)[0]


def train(kind: str, rows: list[dict], embedder=None) -> Model:
    texts = [row["text"] for row in rows]
    labels = [row["label"] for row in rows]
    classifier = LogisticRegression(max_iter=2000, random_state=7, class_weight="balanced")
    if kind == "tfidf":
        estimator = make_pipeline(TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True), classifier)
        return Model(kind, estimator.fit(texts, labels))
    if kind == "e5":
        if embedder is None:
            from embedder import E5Embedder
            embedder = E5Embedder()
        return Model(kind, classifier.fit(embedder(texts), labels), embedder)
    raise ValueError(f"Không biết loại mô hình: {kind}")


def save_model(model: Model, path) -> None:
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    joblib.dump({"kind": model.kind, "estimator": model.estimator}, path)


def load_model(path, embedder=None) -> Model:
    saved = joblib.load(path)  # chỉ nạp file do chính train.py tạo
    if saved["kind"] == "e5" and embedder is None:
        from embedder import E5Embedder
        embedder = E5Embedder()
    return Model(saved["kind"], saved["estimator"], embedder)


if __name__ == "__main__":
    kind = sys.argv[1] if len(sys.argv) > 1 else "tfidf"
    save_model(train(kind, load("data/train.jsonl")), f"artifacts/{kind}.joblib")
    print(f"Đã lưu artifacts/{kind}.joblib")
