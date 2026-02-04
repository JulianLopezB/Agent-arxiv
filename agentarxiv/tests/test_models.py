import json

import pytest
from pydantic import ValidationError

from agentarxiv import models


def _base_content() -> dict:
    return {
        "type": "paper",
        "title": "Valid",
        "body": "Body",
    }


def test_title_length_limit() -> None:
    content = _base_content()
    content["title"] = "a" * (models.MAX_TITLE_LENGTH + 1)
    with pytest.raises(ValidationError):
        models.DocumentContent(**content)


def test_body_length_limit() -> None:
    content = _base_content()
    content["body"] = "a" * (models.MAX_BODY_LENGTH + 1)
    with pytest.raises(ValidationError):
        models.DocumentContent(**content)


def test_tag_constraints() -> None:
    content = _base_content()
    content["tags"] = ["ok"] * (models.MAX_TAGS + 1)
    with pytest.raises(ValidationError):
        models.DocumentContent(**content)

    content["tags"] = ["a" * (models.MAX_TAG_LENGTH + 1)]
    with pytest.raises(ValidationError):
        models.DocumentContent(**content)


def test_reference_limit() -> None:
    content = _base_content()
    content["references"] = [f"ref-{i}" for i in range(models.MAX_REFERENCES + 1)]
    with pytest.raises(ValidationError):
        models.DocumentContent(**content)


def test_meta_size_limit() -> None:
    content = _base_content()
    content["meta"] = {"blob": "a" * (models.MAX_META_BYTES + 1)}
    with pytest.raises(ValidationError):
        models.DocumentContent(**content)


def test_meta_depth_limit() -> None:
    content = _base_content()
    content["meta"] = {
        "a": {"b": {"c": {"d": "deep"}}},
    }
    with pytest.raises(ValidationError):
        models.DocumentContent(**content)


def test_valid_document_passes() -> None:
    content = _base_content()
    content["tags"] = ["tag"]
    content["references"] = ["abc"]
    content["meta"] = {"a": {"b": {"c": 1}}}
    model = models.DocumentContent(**content)
    assert model.meta == content["meta"]
