# Graphify on CT 117 (`labtnl-monitor`)

Self-hosted `Graphify-Labs/graphify` (pinned commit `93060102f482ff4c757344187fe51b0192bdc3ad`,
`v8` / `graphifyy[mcp]`) running on **CT 117 (`100.114.215.48`)** over Tailscale only.
It is never proxied through public CT 102 (`labtnl.site`).

## Architecture & Services

| Unit | Bind Address | Purpose |
| --- | --- | --- |
| `tnl-graphify.service` | `100.114.215.48:8080/mcp` | Streamable HTTP MCP server (`--stateless`, Bearer API key required) |
| `tnl-graphify-ui.service` | `100.114.215.48:8081` | Read-only static viewer (`/`, `/graph.html`, `/GRAPH_REPORT.md`, `/healthz`) |
| `tnl-graphify-update.timer` | — | Runs `tnl-graphify-update.service` on boot (+2m) and every 6 hours |

Paths on CT 117:
- `/opt/graphify/venv` — Python 3.12 virtualenv (`graphifyy[mcp]`).
- `/var/lib/graphify/repo` — Read-only shallow clone of `https://github.com/rhaffle87/tnl-website.git` (`main`).
- `/var/lib/graphify/data` — Published artifacts (`graph.json`, `GRAPH_REPORT.md`, `graph.html`, `status.json`).
- `/etc/tnl/graphify.env` — `root:root` `0600` file containing `GRAPHIFY_API_KEY`.
- `/var/lib/prometheus/node-exporter/graphify.prom` — Textfile collector metrics.

## Connecting MCP Clients (Tailscale Only)

Read the API key over SSH (do not commit it):

```bash
ssh root@100.114.215.48 "grep '^GRAPHIFY_API_KEY=' /etc/tnl/graphify.env | cut -d= -f2-"
```

Configure your MCP client with:
- URL: `http://100.114.215.48:8080/mcp`
- Header: `Authorization: Bearer <GRAPHIFY_API_KEY>` (or `X-API-Key: <GRAPHIFY_API_KEY>`)

For interactive architecture exploration in a browser on Tailscale:
- `http://100.114.215.48:8081/graph.html`
- `http://100.114.215.48:8081/GRAPH_REPORT.md`
- `http://100.114.215.48:8081/healthz`

## Monitoring & Alerts

Prometheus scrapes via existing loopback `tnl-blackbox-exporter` and `node_exporter` textfile collector:
- Jobs: `graphify_mcp` (`tcp_connect` on `100.114.215.48:8080`), `graphify_viewer` (`http_2xx` on `100.114.215.48:8081/healthz`).
- Metrics: `tnl_graphify_build_success`, `tnl_graphify_last_timestamp_seconds`, `tnl_graphify_nodes`, `tnl_graphify_edges`, `tnl_graphify_communities`, `tnl_graphify_build_duration_seconds`.
- Alerts in `scripts/monitoring/alert_rules.yml`: `GraphifyMcpDown`, `GraphifyViewerDown`, `GraphifyBuildFailed`, `GraphifyIndexStale` (>24h), `GraphifyMetricMissing`.

## Operations & Rollback

Trigger a manual rebuild:

```bash
ssh root@100.114.215.48 "systemctl start tnl-graphify-update.service && journalctl -u tnl-graphify-update.service -n 30 --no-pager"
```

Installer (dry-run by default):

```bash
bash scripts/monitoring/install-ct117-graphify.sh --execute
```

Disable/rollback without touching Prometheus/Grafana/Alertmanager:

```bash
ssh root@100.114.215.48 "systemctl disable --now tnl-graphify-update.timer tnl-graphify.service tnl-graphify-ui.service"
```
