import json

LABELS = ("MUST", "NICE", "OTHER")


def load(path: str) -> list[dict]:
    with open(path, encoding="utf-8") as file:
        return [json.loads(line) for line in file if line.strip()]
