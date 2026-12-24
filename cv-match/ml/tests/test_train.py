import numpy as np

from dataset import LABELS, load
from evaluate import evaluate
from train import load_model, save_model, train

ROWS = load("data/train.jsonl")[::5]


class FakeEmbedder:
    def __call__(self, texts):
        return np.array([[float("ưu" in t.lower()), float("yêu" in t.lower()), len(t) / 100] for t in texts])


def test_same_seed_same_predictions():
    texts = [row["text"] for row in ROWS[:50]]
    assert train("tfidf", ROWS).predict(texts) == train("tfidf", ROWS).predict(texts)


def test_e5_kind_uses_embedder():
    model = train("e5", ROWS, embedder=FakeEmbedder())
    assert set(model.predict(["Yêu cầu Java"])) <= set(LABELS)


def test_saved_model_reloads(tmp_path):
    model = train("tfidf", ROWS)
    save_model(model, tmp_path / "m.joblib")
    assert load_model(tmp_path / "m.joblib").predict(["Ưu tiên biết Java"]) == model.predict(["Ưu tiên biết Java"])


def test_report_has_all_labels():
    report = evaluate(train("tfidf", ROWS), load("data/val.jsonl"))
    assert set(report["per_label"]) == set(LABELS)
    assert 0 <= report["macro_f1"] <= 1
    assert report["ms_per_sentence"] > 0
