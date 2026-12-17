#!/usr/bin/env python3
"""Registers host.py with Chrome / Chromium / Brave / Edge for the current user.
Run again if you move this folder. `install.py --uninstall` removes it."""
import json
import os
import shlex
import sys
from pathlib import Path

NAME = "com.gdjkhp.noobplayer_discord_rpc"
HERE = Path(__file__).resolve().parent


def main():
    remove = "--uninstall" in sys.argv
    ext_id = (HERE / "extension_id.txt").read_text().strip()
    host = HERE / "host.py"
    if sys.platform == "win32":
        launcher = HERE / "host.bat"
        script = f'@echo off\r\n"{sys.executable}" -u "{host}" %*\r\n'
    else:
        launcher = HERE / "host.sh"
        script = f'#!/bin/sh\nexec {shlex.quote(sys.executable)} -u {shlex.quote(str(host))} "$@"\n'
    manifest = json.dumps({
        "name": NAME, "description": "noobplayer discord rpc", "path": str(launcher),
        "type": "stdio", "allowed_origins": [f"chrome-extension://{ext_id}/"],
    }, indent=2)
    if not remove:
        launcher.write_text(script, newline="")
        launcher.chmod(0o755)

    if sys.platform == "win32":
        import winreg
        path = HERE / f"{NAME}.json"
        if not remove:
            path.write_text(manifest)
        for browser in (r"Google\Chrome", "Chromium", r"Microsoft\Edge",
                        r"BraveSoftware\Brave-Browser"):
            key = rf"Software\{browser}\NativeMessagingHosts\{NAME}"
            if remove:
                try:
                    winreg.DeleteKey(winreg.HKEY_CURRENT_USER, key)
                except FileNotFoundError:
                    pass
            else:
                winreg.SetValue(winreg.HKEY_CURRENT_USER, key, winreg.REG_SZ, str(path))
    else:
        if sys.platform == "darwin":
            root = Path.home() / "Library/Application Support"
            browsers = ["Google/Chrome", "Chromium", "Microsoft Edge", "BraveSoftware/Brave-Browser"]
        else:
            root = Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config")
            browsers = ["google-chrome", "chromium", "microsoft-edge", "BraveSoftware/Brave-Browser"]
        for i, browser in enumerate(browsers):
            path = root / browser / "NativeMessagingHosts" / f"{NAME}.json"
            if remove:
                path.unlink(missing_ok=True)
            elif i == 0 or (root / browser).exists():
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(manifest)
    print("Removed." if remove else "Installed. Restart your browser.")


if __name__ == "__main__":
    main()
