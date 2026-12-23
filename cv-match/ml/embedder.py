"""multilingual-e5-small chạy bằng ONNX trên CPU. Tải model một lần từ huggingface.co."""
import urllib.request
from pathlib import Path

import numpy as np

BASE = "https://huggingface.co/intfloat/multilingual-e5-small/resolve/main/"
FILES = {"model.onnx": "onnx/model.onnx", "tokenizer.json": "tokenizer.json"}


class E5Embedder:
    def __init__(self, folder: str = "artifacts/e5"):
        self.folder = Path(folder)
        self._session = None

    def _load(self):
        import onnxruntime
        from tokenizers import Tokenizer

        self.folder.mkdir(parents=True, exist_ok=True)
        for name, remote in FILES.items():
            if not (self.folder / name).exists():
                partial = self.folder / (name + ".part")
                urllib.request.urlretrieve(BASE + remote, partial)
                partial.rename(self.folder / name)
        self._tokenizer = Tokenizer.from_file(str(self.folder / "tokenizer.json"))
        self._tokenizer.enable_truncation(max_length=512)
        self._tokenizer.enable_padding()
        self._session = onnxruntime.InferenceSession(str(self.folder / "model.onnx"))

    def __call__(self, texts: list[str]) -> np.ndarray:
        if self._session is None:
            self._load()
        wanted = {i.name for i in self._session.get_inputs()}
        out = []
        for start in range(0, len(texts), 32):
            encoded = self._tokenizer.encode_batch(["query: " + t for t in texts[start:start + 32]])
            ids = np.array([e.ids for e in encoded], dtype=np.int64)
            mask = np.array([e.attention_mask for e in encoded], dtype=np.int64)
            feed = {"input_ids": ids, "attention_mask": mask, "token_type_ids": np.zeros_like(ids)}
            hidden = self._session.run(None, {k: v for k, v in feed.items() if k in wanted})[0]
            pooled = (hidden * mask[..., None]).sum(1) / mask.sum(1, keepdims=True)
            out.append(pooled / np.linalg.norm(pooled, axis=1, keepdims=True))
        return np.vstack(out)
