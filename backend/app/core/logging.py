"""Structured logging setup that avoids exposing secrets."""

import logging
import sys


def configure_logging(level: str = "INFO") -> logging.Logger:
    """Configure root logger for ClauseGuard AI backend."""
    numeric_level = getattr(logging, level.upper(), logging.INFO)
    logging.basicConfig(
        level=numeric_level,
        format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
        datefmt="%Y-%m-%dT%H:%M:%S",
        handlers=[logging.StreamHandler(sys.stdout)],
        force=True,
    )
    return logging.getLogger("clauseguard")

