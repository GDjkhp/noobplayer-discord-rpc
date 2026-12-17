#!/usr/bin/env python3
"""Native messaging host: relays presence updates from the extension to the
Discord desktop app over its local IPC pipe. Standard library only."""
import json
import os
import socket
import struct
import sys
import uuid

OP_HANDSHAKE, OP_FRAME, OP_CLOSE, OP_PING, OP_PONG = range(5)


def ipc_paths():
    if sys.platform == "win32":
        for i in range(10):
            yield rf"\\?\pipe\discord-ipc-{i}"
        return
    base = next((os.environ[k] for k in ("XDG_RUNTIME_DIR", "TMPDIR", "TMP", "TEMP")
                 if os.environ.get(k)), "/tmp")
    # plain, Flatpak and Snap installs of Discord
    for sub in ("", "app/com.discordapp.Discord", ".flatpak/com.discordapp.Discord/xdg-run",
                "snap.discord"):
        for i in range(10):
            yield os.path.join(base, sub, f"discord-ipc-{i}")


class Discord:
    def __init__(self, client_id):
        self.client_id = client_id
        self.sock = self.pipe = None
        for path in ipc_paths():
            try:
                if sys.platform == "win32":
                    self.pipe = open(path, "r+b", buffering=0)
                else:
                    s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
                    s.settimeout(5)
                    s.connect(path)
                    self.sock = s
                break
            except OSError:
                continue
        else:
            raise ConnectionError("Discord desktop app is not running")
        self.send(OP_HANDSHAKE, {"v": 1, "client_id": client_id})
        op, data = self.recv()
        if op == OP_CLOSE or data.get("evt") == "ERROR":
            self.close()
            raise ConnectionError(data.get("message") or "Discord rejected the Application ID")

    def send(self, op, payload):
        body = json.dumps(payload).encode()
        frame = struct.pack("<II", op, len(body)) + body
        if self.sock:
            self.sock.sendall(frame)
        else:
            self.pipe.write(frame)

    def _read(self, n):
        out = b""
        while len(out) < n:
            chunk = self.sock.recv(n - len(out)) if self.sock else self.pipe.read(n - len(out))
            if not chunk:
                raise ConnectionError("Discord closed the connection")
            out += chunk
        return out

    def recv(self):
        while True:
            op, length = struct.unpack("<II", self._read(8))
            data = json.loads(self._read(length) or b"{}")
            if op != OP_PING:
                return op, data
            self.send(OP_PONG, data)

    def set_activity(self, activity):
        args = {"pid": os.getpid()}
        if activity:
            args["activity"] = activity
        self.send(OP_FRAME, {"cmd": "SET_ACTIVITY", "args": args, "nonce": str(uuid.uuid4())})
        op, data = self.recv()
        if op == OP_CLOSE:
            raise ConnectionError(data.get("message") or "Discord closed the connection")
        if data.get("evt") == "ERROR":
            raise ValueError(data.get("data", {}).get("message", "Discord rejected the update"))

    def close(self):
        try:
            (self.sock or self.pipe).close()
        except OSError:
            pass


def read_message():
    head = sys.stdin.buffer.read(4)
    if len(head) < 4:
        return None
    return json.loads(sys.stdin.buffer.read(struct.unpack("=I", head)[0]))


def reply(message):
    body = json.dumps(message).encode()
    sys.stdout.buffer.write(struct.pack("=I", len(body)) + body)
    sys.stdout.buffer.flush()


def main():
    discord = None
    # Exiting (browser closed the port) drops the pipe, which clears the presence.
    while (msg := read_message()) is not None:
        for attempt in (1, 2):   # second try covers a Discord restart
            try:
                if discord is None or discord.client_id != msg["clientId"]:
                    if discord:
                        discord.close()
                    discord = None
                    discord = Discord(msg["clientId"])
                discord.set_activity(msg.get("activity"))
                reply({"ok": True})
                break
            except ValueError as e:
                reply({"ok": False, "error": str(e)})
                break
            except (OSError, struct.error) as e:
                if discord:
                    discord.close()
                discord = None
                if attempt == 2:
                    reply({"ok": False, "error": str(e)})


if __name__ == "__main__":
    main()
