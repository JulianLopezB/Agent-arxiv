import json
import logging
from logging.config import dictConfig
from typing import Any, Dict

from . import config


def setup_logging() -> None:
    level = getattr(logging, config.LOG_LEVEL.upper(), logging.INFO)
    dict_config = {
        "version": 1,
        "disable_existing_loggers": False,
        "formatters": {
            "json": {
                "()": "pythonjsonlogger.jsonlogger.JsonFormatter",
                "fmt": "%(asctime)s %(levelname)s %(name)s %(message)s",
            }
        },
        "handlers": {
            "default": {
                "class": "logging.StreamHandler",
                "formatter": "json",
                "level": level,
            }
        },
        "root": {"handlers": ["default"], "level": level},
    }
    try:
        from pythonjsonlogger import jsonlogger  # type: ignore
    except Exception:  # fallback to plain formatter if dependency missing
        dict_config["formatters"]["json"] = {
            "format": "%(asctime)s %(levelname)s %(name)s %(message)s"
        }
    dictConfig(dict_config)
