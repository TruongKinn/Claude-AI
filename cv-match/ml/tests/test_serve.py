from fastapi.testclient import TestClient

from dataset import load
from serve import create_app
from train import train

client = TestClient(create_app(train("tfidf", load("data/train.jsonl")[::5])))


def test_classifies_each_sentence():
    body = client.post("/classify", json={"sentences": ["Yêu cầu Java", "Ưu tiên biết Kafka"]}).json()
    assert len(body["labels"]) == len(body["scores"]) == 2


def test_empty_list_ok():
    assert client.post("/classify", json={"sentences": []}).json() == {"labels": [], "scores": []}


def test_rejects_more_than_500_sentences():
    assert client.post("/classify", json={"sentences": ["a"] * 501}).status_code == 422
