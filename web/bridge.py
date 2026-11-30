from __future__ import annotations

import hmac
import math
import threading
import time
from collections import deque
from typing import Any

from serial_manager import SerialLine


class BridgeUnavailable(RuntimeError):
    pass


class BridgeHub:
    def __init__(
        self,
        store: Any,
        token: str,
        online_window: float = 6.0,
        command_ttl: float = 10.0,
        max_lines: int = 1000,
        max_commands: int = 100,
    ):
        self._store = store
        self._token = token
        self._online_window = max(1.0, float(online_window))
        self._command_ttl = max(1.0, float(command_ttl))
        self._max_lines = max(1, int(max_lines))
        self._max_commands = max(1, int(max_commands))
        self._lock = threading.RLock()
        self._commands: deque[dict[str, Any]] = deque()
        self._next_id = 1
        self._last_seen = 0.0
        self._serial_connected = False
        self._port = ""
        self._baud = 115200
        self._agent_version = ""
        self._last_command_id = 0

    def token_ok(self, authorization: str) -> bool:
        if not self._token:
            return False
        expected = ("Bearer " + self._token).encode("utf-8")
        return hmac.compare_digest((authorization or "").encode("utf-8"), expected)

    def state(self) -> dict[str, Any]:
        now = time.time()
        with self._lock:
            self._prune_locked(now)
            online = self._online_locked(now)
            serial_connected = online and self._serial_connected
            return {
                "remote": True,
                "connected": online and serial_connected,
                "port": self._port,
                "baud": self._baud,
                "bridge_online": online,
                "serial_connected": serial_connected,
                "bridge_last_seen": self._last_seen,
                "bridge_age_s": round(now - self._last_seen, 3) if self._last_seen else None,
                "bridge_pending": len(self._commands),
                "bridge_agent_version": self._agent_version,
                "bridge_last_command_id": self._last_command_id,
            }

    def queue_command(self, command: str) -> dict[str, Any]:
        command = str(command or "").strip()
        if not command or "\n" in command or "\r" in command:
            raise BridgeUnavailable("invalid command")
        if len(command) > 500:
            raise BridgeUnavailable("command too long")
        now = time.time()
        with self._lock:
            self._prune_locked(now)
            if not self._online_locked(now):
                raise BridgeUnavailable("bridge offline")
            if not self._serial_connected:
                raise BridgeUnavailable("bridge serial offline")
            if len(self._commands) >= self._max_commands:
                raise BridgeUnavailable("bridge queue full")
            item = {
                "id": self._next_id,
                "cmd": command,
                "created_at": now,
                "expires_at": now + self._command_ttl,
            }
            self._next_id += 1
            self._commands.append(item)
            return dict(item)

    def sync(self, payload: dict[str, Any]) -> dict[str, Any]:
        now = time.time()
        serial = payload.get("serial") if isinstance(payload.get("serial"), dict) else {}
        lines = payload.get("lines") if isinstance(payload.get("lines"), list) else []

        with self._lock:
            self._last_seen = now
            self._serial_connected = bool(serial.get("connected"))
            port = str(serial.get("port", "")).strip()
            if port:
                self._port = port[:80]
            try:
                self._baud = int(serial.get("baud", self._baud))
            except (TypeError, ValueError):
                pass
            self._agent_version = str(payload.get("agent_version", ""))[:40]
            self._last_command_id = self._as_int(payload.get("last_command_id"), self._last_command_id)
            self._prune_locked(now)
            if not self._serial_connected:
                self._commands.clear()
            commands = [
                {"id": item["id"], "cmd": item["cmd"]}
                for item in self._commands
            ]
            self._commands.clear()

        for line in lines[: self._max_lines]:
            converted = self._line(line, now)
            if converted is not None:
                self._store.add_line(converted)

        return {
            "ok": True,
            "commands": commands,
            "server_time": now,
            "bridge": self.state(),
        }

    def _online_locked(self, now: float) -> bool:
        return self._last_seen > 0.0 and (now - self._last_seen) <= self._online_window

    def _prune_locked(self, now: float) -> None:
        while self._commands and self._commands[0]["expires_at"] <= now:
            self._commands.popleft()

    def _line(self, item: Any, now: float) -> SerialLine | None:
        if not isinstance(item, dict):
            return None
        direction = str(item.get("direction", "")).strip().upper()
        if direction not in ("RX", "TX", "SYS"):
            return None
        raw = str(item.get("raw", "")).replace("\r", "").replace("\n", "").strip()
        if not raw or len(raw) > 8192:
            return None
        try:
            ts = float(item.get("ts", now))
        except (TypeError, ValueError):
            ts = now
        if not math.isfinite(ts) or ts <= 0.0:
            ts = now
        source = str(item.get("source", "")).strip()
        if not source:
            source = "uno" if direction == "RX" else "web" if direction == "TX" else "server"
        return SerialLine(ts, direction, source[:32], raw)

    @staticmethod
    def _as_int(value: Any, default: int) -> int:
        try:
            return int(value)
        except (TypeError, ValueError):
            return default
