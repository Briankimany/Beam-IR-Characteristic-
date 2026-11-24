from __future__ import annotations

import queue
import threading
import time
from dataclasses import dataclass
from typing import Optional

import serial
from serial.tools import list_ports


@dataclass
class SerialLine:
    ts: float
    direction: str
    source: str
    raw: str


class SerialManager:
    def __init__(self, baud: int = 115200):
        self._baud = baud
        self._serial: Optional[serial.Serial] = None
        self._thread: Optional[threading.Thread] = None
        self._stop = threading.Event()
        self._queue: queue.Queue[SerialLine] = queue.Queue()
        self._lock = threading.RLock()
        self._connected = False
        self._port: Optional[str] = None

    def list_ports(self) -> list[dict[str, str]]:
        ports = []
        for info in list_ports.comports():
            ports.append(
                {
                    "device": info.device,
                    "description": info.description or "",
                    "hwid": info.hwid or "",
                }
            )
        return sorted(ports, key=lambda item: item["device"])

    def state(self) -> dict[str, object]:
        with self._lock:
            return {
                "connected": self._connected,
                "port": self._port,
                "baud": self._baud,
            }

    def connect(self, port: str, baud: Optional[int] = None) -> dict[str, object]:
        if baud is None:
            baud = self._baud
        self.disconnect()
        with self._lock:
            connection = serial.Serial(port=port, baudrate=baud, timeout=1, write_timeout=1)
            self._serial = connection
            self._port = port
            self._baud = baud
            self._connected = True
            self._stop.clear()
            self._thread = threading.Thread(target=self._reader, args=(connection,), daemon=True)
            self._thread.start()
        self._enqueue("SYS", "server", f"CONNECTED,{port}")
        return self.state()

    def disconnect(self) -> dict[str, object]:
        with self._lock:
            connection = self._serial
            thread = self._thread
            port = self._port
            if connection is None and thread is None:
                return self.state()
            self._stop.set()
            self._serial = None
            self._thread = None
            self._connected = False
            self._port = None

        if connection is not None:
            try:
                connection.close()
            except Exception:
                pass
        if thread is not None and thread is not threading.current_thread():
            thread.join(timeout=2)
        self._enqueue("SYS", "server", f"DISCONNECTED,{port or ''}")
        return self.state()

    def send_command(self, command: str) -> None:
        command = command.strip()
        if not command:
            return
        with self._lock:
            connection = self._serial
            connected = self._connected
        if not connected or connection is None:
            raise RuntimeError("not connected")
        try:
            connection.write((command + "\n").encode("utf-8"))
        except Exception as exc:
            self._enqueue("SYS", "server", "SERIAL_ERROR")
            self.disconnect()
            raise RuntimeError("serial write failed") from exc
        self._enqueue("TX", "web", command)

    def get_line(self, timeout: float = 0.2) -> Optional[SerialLine]:
        try:
            return self._queue.get(timeout=timeout)
        except queue.Empty:
            return None

    def _enqueue(self, direction: str, source: str, raw: str) -> None:
        self._queue.put(SerialLine(time.time(), direction, source, raw))

    def _reader(self, connection: serial.Serial) -> None:
        while not self._stop.is_set():
            try:
                payload = connection.readline()
            except Exception:
                break
            if not payload:
                continue
            text = payload.decode("utf-8", errors="replace").rstrip("\r\n")
            if text:
                self._enqueue("RX", "uno", text)
        if not self._stop.is_set():
            self._enqueue("SYS", "server", "SERIAL_ERROR")
            self.disconnect()
