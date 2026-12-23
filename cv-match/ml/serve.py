"""Chạy: python serve.py  (chỉ lắng nghe 127.0.0.1:8096)."""
import os

from fastapi import FastAPI
from pydantic import BaseModel, Field


class Request(BaseModel):
    sentences: list[str] = Field(max_length=500)


def create_app(model) -> FastAPI:
    app = FastAPI()

    @app.post("/classify")
    def classify(request: Request):
        if not request.sentences:
            return {"labels": [], "scores": []}
        labels, scores = model.predict_with_scores(request.sentences)
        return {"labels": labels, "scores": scores}

    return app


if __name__ == "__main__":
    import uvicorn

    from train import load_model

    model = load_model(os.environ.get("CVMATCH_MODEL_PATH", "artifacts/tfidf.joblib"))
    uvicorn.run(create_app(model), host="127.0.0.1", port=8096)
