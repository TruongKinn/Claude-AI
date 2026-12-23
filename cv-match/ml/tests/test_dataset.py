from collections import Counter

from dataset import LABELS, load

SPLITS = {name: load(f"data/{name}.jsonl") for name in ("train", "val", "test")}
ALL = [row for rows in SPLITS.values() for row in rows]


def test_labels_valid():
    assert {row["label"] for row in ALL} == set(LABELS)


def test_no_source_in_two_splits():
    sources = [{row["source_id"] for row in rows} for rows in SPLITS.values()]
    assert sum(map(len, sources)) == len(set().union(*sources))


def test_no_duplicate_text():
    texts = [row["text"].lower().strip() for row in ALL]
    assert len(texts) == len(set(texts))


def test_each_label_at_least_15_percent():
    for rows in SPLITS.values():
        counts = Counter(row["label"] for row in rows)
        assert all(counts[label] >= 0.15 * len(rows) for label in LABELS)


def test_train_is_large_enough():
    assert len(SPLITS["train"]) >= 1000
