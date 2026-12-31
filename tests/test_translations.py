"""The texts of the integration must be complete in every language."""

import json
from pathlib import Path
import re
from typing import Any

import pytest

_PATH = Path(__file__).parent.parent / "custom_components" / "energy_price_graph"
_LANGUAGES = sorted(p.stem for p in (_PATH / "translations").glob("*.json"))


def _texts(path: Path) -> dict[str, str]:
    """All texts of a file by their path in it."""

    def flat(value: Any, prefix: str = "") -> dict[str, str]:
        if not isinstance(value, dict):
            return {prefix: value}
        out: dict[str, str] = {}
        for key, item in value.items():
            out.update(flat(item, f"{prefix}/{key}"))
        return out

    return flat(json.loads(path.read_text(encoding="utf-8")))


def test_english_is_the_source() -> None:
    """strings.json (the source) and the English translation are the same."""
    assert _texts(_PATH / "strings.json") == _texts(_PATH / "translations" / "en.json")


@pytest.mark.parametrize("language", _LANGUAGES)
def test_complete(language: str) -> None:
    """Every text is there, with the same placeholders."""
    source = _texts(_PATH / "strings.json")
    texts = _texts(_PATH / "translations" / f"{language}.json")
    assert texts.keys() == source.keys()
    for key, text in texts.items():
        assert text.strip(), key
        assert set(re.findall(r"{\w+}", text)) == set(
            re.findall(r"{\w+}", source[key])
        ), key
