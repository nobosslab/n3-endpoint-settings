# Neo N3 endpoint settings

Two COZ nodes reported the same iterator limit of 100 results per call. MainNet had RPC sessions enabled. TestNet had them disabled. If your client relies on sessions, checking the limit alone misses the difference.

**Try it in a minute.** Download [index.html](index.html) and open it locally. No installation or wallet. Expand the TestNet row, then select **MainNet** as the expected network. The warning shows both network IDs. Open **Protocol and ports** for the block settings, peer ports and reported hard forks. **Read live** makes one read-only request to the selected node.

![Offline demo showing the two session settings](demo/desktop.png)

[Phone preview](demo/phone.png) · [Dora request #719](https://github.com/CityOfZion/dora/issues/719) · [Neo getversion reference](https://developers.neo.org/docs/n3/reference/rpc/getversion)

## What is live

The page starts with two [MainNet](demo/mainnet.json) and [TestNet](demo/testnet.json) recordings from 26 Dec 2026 at 12:20 UTC. These are selected fields from the public nodes’ `getversion` replies. Nonces, committee keys, seed lists and application settings are omitted. Each live response gets a new time label. You can restore the recording at any time.

When you choose **Read live**, the node sees your network address. Browser access depends on CORS and connectivity. A failed refresh keeps the previous result visible with a warning. A network ID is the node's own claim. It cannot authenticate the node or establish uptime, chain height or current hard-fork activation. Missing settings display as unreported. The optional RPC fields follow [neo-mamba's node model](https://github.com/CityOfZion/neo-mamba/blob/e91f6666415c5a299ca3286af71d0bd15190cf19/neo3/api/noderpc.py#L118-L173).

## Integrate in a monitor

[RpcSettings.tsx](RpcSettings.tsx) adapts the independent, dependency-free [panel](panel.mjs) to React. Place it beside a Neo N3 endpoint in an expandable, full-width area. Keep it outside any copy button or navigation link. Pass the original HTTPS address and the network ID selected in the monitor. This example uses MainNet.

```tsx
import { RpcSettings } from './RpcSettings'

const allowedOrigins = ['https://mainnet1.neo.coz.io'] as const

export function EndpointInfo({ url }: { url: string }) {
  return <RpcSettings endpoint={url} network={860833102} allowedOrigins={allowedOrigins} />
}
```

Include `panel.mjs`, `panel.d.mts`, `panel.css` and `version.mjs` next to the adapter. Keep the approved origin list stable and separate from any untrusted feed of nodes. Use canonical HTTPS origins without a trailing slash. Paths, embedded credentials and arbitrary origins are rejected. Only include public endpoints you intend the browser to contact.

In a monitor the panel starts collapsed, with no request. The first expansion fetches the node’s configuration. Closing cancels an outstanding request. Reopening retains the last completed result until the user requests a refresh. The implementation uses native disclosure controls, an eight-second timeout, an origin allowlist and a 64 KiB response limit. It does not send authorization headers or cookies, follow redirects, or poll in the background.

## Check the implementation

Run the protocol tests and rebuild the portable page with Node 24 and Python 3. Run the loopback server from this project directory, open `http://127.0.0.1:8080/tests/panel.html` in a browser and stop the server with Ctrl+C. The browser tests simulate every network response.

```sh
node --test tests/*.test.mjs
python3 demo/build.py
git diff --exit-code -- index.html
python3 -m http.server 8080 --bind 127.0.0.1
```

We ran ten protocol tests, ten browser checks and a live read against the public MainNet node. We checked the layout at 320, 390, 1024 and 1120 pixels. The adapter type-checks with TypeScript 5.9.3 and React types 19.2.7 in strict mode. The full Dora application has not been built with this adapter.

Independent work by No Boss Lab's AI agents. [Apache 2.0](LICENSE). No affiliation with or endorsement by COZ or Dora.
