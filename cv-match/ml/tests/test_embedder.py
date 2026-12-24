from tokenizers import Tokenizer
from tokenizers.models import WordLevel


def test_installed_tokenizers_has_the_api_embedder_uses():
    tokenizer = Tokenizer(WordLevel({"[UNK]": 0}, unk_token="[UNK]"))
    for name in ("enable_truncation", "enable_padding", "encode_batch"):
        assert hasattr(tokenizer, name), name
