# SPDX-License-Identifier: Apache-2.0
"""Make a single portable HTML file from the same modules used by the adapter."""
from base64 import b64encode
from hashlib import sha256
import json
from pathlib import Path

here = Path(__file__).resolve().parent
root = here.parent


def capture(network):
    data = json.loads((here / f"{network}.json").read_text())
    assert data["id"] == 1 and data["jsonrpc"] == "2.0"
    assert "nonce" not in data["result"]
    assert not ({"seedlist", "standbycommittee"} & data["result"]["protocol"].keys())
    return json.dumps(data, separators=(",", ":"), ensure_ascii=True).replace("<", "\\u003c")


template = (here / "template.html").read_text()
protocol = (root / "version.mjs").read_text()
panel = (root / "panel.mjs").read_text()
line = "import { approvedOrigin, fetchVersion, readVersion } from './version.mjs'\n"
assert panel.count(line) == 1
script = protocol + "\n" + panel.replace(line, "") + """
const origins = ['https://mainnet1.neo.coz.io', 'https://testnet1.neo.coz.io']
const recordedAt = '26 Dec 2026 · 12:20 UTC'
const panels = [
  mountPanel(document.getElementById('main'), {
    endpoint: origins[0], network: 860833102, allowedOrigins: origins,
    expanded: true, recording: @@MAIN@@, recordedAt,
  }),
  mountPanel(document.getElementById('test'), {
    endpoint: origins[1], network: 894710606, allowedOrigins: origins,
    recording: @@TEST@@, recordedAt,
  }),
]
document.getElementById('expected').addEventListener('change', event => {
  const magic = event.currentTarget.value
  for (const panel of panels) panel.setExpected(magic === '' ? null : Number(magic))
})
"""
script = script.replace("@@MAIN@@", capture("mainnet")).replace("@@TEST@@", capture("testnet"))
assert "</script" not in script.lower()
digest = b64encode(sha256(script.encode()).digest()).decode()
page = template.replace("@@PANEL@@", (root / "panel.css").read_text())
page = page.replace("@@HASH@@", digest).replace("@@SCRIPT@@", script)
(root / "index.html").write_text(page, encoding="utf-8")
