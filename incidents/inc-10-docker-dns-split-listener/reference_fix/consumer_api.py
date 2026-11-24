"""Hardened containerized Kafka consumer API configuration and record handler."""

from __future__ import annotations

import os
from typing import Any, Mapping


def get_bind_config(environ: Mapping[str, str] | None = None) -> dict[str, object]:
    """Return container-reachable HTTP bind host and port configuration."""
    env = os.environ if environ is None else environ
    host = env.get("APP_HOST", "0.0.0.0")
    port = int(env.get("APP_PORT", "8080"))
    return {"host": host, "port": port}


def get_broker_bootstrap(environ: Mapping[str, str] | None = None) -> str:
    """Return internal Docker Compose DNS Kafka/Redpanda bootstrap address."""
    env = os.environ if environ is None else environ
    return env.get("KAFKA_BOOTSTRAP", "redpanda:9092")


class ConsumerApiService:
    """Offline model of the hardened containerized consumer API service."""

    def __init__(self, environ: Mapping[str, str] | None = None) -> None:
        self.bind_config = get_bind_config(environ)
        self.broker_bootstrap = get_broker_bootstrap(environ)
        self.consumed: list[dict[str, Any]] = []

    def healthcheck(self) -> dict[str, object]:
        return {
            "status": "ok",
            "host": self.bind_config["host"],
            "port": self.bind_config["port"],
            "broker": self.broker_bootstrap,
        }

    def consume_record(
        self,
        record: dict[str, Any],
        reachable_brokers: set[str] | None = None,
    ) -> dict[str, object]:
        brokers = {"redpanda:9092"} if reachable_brokers is None else reachable_brokers
        if self.broker_bootstrap not in brokers:
            raise ConnectionRefusedError(
                f"Cannot reach broker {self.broker_bootstrap!r} from container network (reachable={sorted(brokers)})"
            )
        self.consumed.append(dict(record))
        return {"accepted": True, "broker": self.broker_bootstrap, "count": len(self.consumed)}
