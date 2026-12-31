"""Make the README screenshots again, with demo data.

Starts a throwaway Home Assistant with made-up prices at a fixed moment, puts
this version of the integration in it and photographs the cards. Nothing is
read from a real installation.

    pip install -r requirements_test.txt time-machine pyspeex-noise
    python docs/screenshots/make.py              # all pictures, in docs/images
    python docs/screenshots/make.py hours-card   # only this one

Needs Node with Playwright (`npm install --no-save playwright` and
`npx playwright install chromium`). When the demo moment changes, change the
texts in the README that mention it as well.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

HERE = Path(__file__).parent
REPO = HERE.parent.parent
PORT = 8129
URL = f"http://127.0.0.1:{PORT}"
# A Sunday, just after a round five minutes, so no statistics are added while
# the pictures are taken.
MOMENT = os.environ.get("EPG_MOMENT", "2026-10-11T13:10:05+02:00")

CONFIGURATION = f"""
homeassistant:
  name: Demo
  latitude: 52.09
  longitude: 5.12
  elevation: 0
  unit_system: metric
  currency: EUR
  country: NL
  language: en
  time_zone: Europe/Amsterdam
http:
  server_host: 127.0.0.1
  server_port: {PORT}
config:
frontend:
history:
energy:
epg_demo:
"""

# All fields of the step "Markers in the graph".
OPTIONS = {
    "show_now_line": True,
    "show_hours_card": True,
    "highlight_negative": True,
    "show_average_line": True,
    "cheapest_hours": 3,
    "expensive_hours": 3,
    "block_hours": 2,
}


def request(path: str, body: dict | None = None, token: str = "", form=False):
    """Call the API of the demo Home Assistant."""
    data = None
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    if body is not None:
        data = (urllib.parse.urlencode(body) if form else json.dumps(body)).encode()
        headers["Content-Type"] = (
            "application/x-www-form-urlencoded" if form else "application/json"
        )
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    req = urllib.request.Request(URL + path, data, headers)
    with opener.open(req, timeout=20) as response:
        return json.loads(response.read() or "null")


def wait_for(process: subprocess.Popen, path: str, token: str = "") -> None:
    """Wait until the demo Home Assistant answers on a path."""
    for _ in range(120):
        if process.poll() is not None:
            raise SystemExit("Home Assistant stopped, see the log above")
        try:
            request(path, token=token)
            return
        except (urllib.error.URLError, ConnectionError):
            time.sleep(0.5)
    raise SystemExit("Home Assistant did not start in time")


def sign_in() -> dict:
    """Create the demo user; returns the tokens for the browser."""
    client = f"{URL}/"
    user = {
        "client_id": client,
        "name": "Demo",
        "username": "demo",
        "password": "demo",
        "language": "en",
    }
    code = request("/api/onboarding/users", user)["auth_code"]
    grant = {"grant_type": "authorization_code", "code": code, "client_id": client}
    tokens = request("/auth/token", grant, form=True)
    access = tokens["access_token"]
    for step in ("core_config", "analytics"):
        request(f"/api/onboarding/{step}", {}, access)
    done = {"client_id": client, "redirect_uri": client}
    request("/api/onboarding/integration", done, access)
    return {**tokens, "hassUrl": URL, "clientId": client}


def add_integration(token: str) -> None:
    """Add the integration and set the options through the normal menus."""
    flows = "/api/config/config_entries"
    flow = request(f"{flows}/flow", {"handler": "energy_price_graph"}, token)
    while flow["type"] == "form":
        flow = request(f"{flows}/flow/{flow['flow_id']}", {}, token)
    entry = flow["result"]["entry_id"]
    flow = request(f"{flows}/options/flow", {"handler": entry}, token)
    path = f"{flows}/options/flow/{flow['flow_id']}"
    request(path, {"next_step_id": "markers"}, token)
    result = request(path, OPTIONS, token)
    if result["type"] != "create_entry":
        raise SystemExit(f"Could not save the options: {result}")


def main() -> None:
    """Start Home Assistant, take the pictures and clean up."""
    with tempfile.TemporaryDirectory(prefix="epg-demo-") as folder:
        config = Path(folder)
        (config / "configuration.yaml").write_text(CONFIGURATION, "utf-8")
        components = config / "custom_components"
        ignore = shutil.ignore_patterns("__pycache__")
        for source in (
            REPO / "custom_components" / "energy_price_graph",
            HERE / "epg_demo",
        ):
            shutil.copytree(source, components / source.name, ignore=ignore)
        process = subprocess.Popen(
            [sys.executable, str(HERE / "run_ha.py"), MOMENT, "--config", folder]
        )
        try:
            wait_for(process, "/api/onboarding")
            tokens = sign_in()
            token = tokens["access_token"]
            wait_for(process, "/api/states/sensor.electricity_price", token)
            add_integration(token)
            subprocess.run(
                ["node", str(HERE / "capture.mjs"), *sys.argv[1:]],
                check=True,
                env={
                    **os.environ,
                    "EPG_TOKENS": json.dumps(tokens),
                    "EPG_MOMENT": MOMENT,
                    "TZ": "Europe/Amsterdam",
                },
            )
        finally:
            process.terminate()
            process.wait(30)


if __name__ == "__main__":
    main()
