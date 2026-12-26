#!/usr/bin/env bash
set -euo pipefail

GRAPHIFY_COMMIT="93060102f482ff4c757344187fe51b0192bdc3ad"
BIND_HOST="${GRAPHIFY_BIND_HOST:-100.114.215.48}"
MCP_PORT="${GRAPHIFY_MCP_PORT:-8080}"
VIEWER_PORT="${GRAPHIFY_VIEWER_PORT:-8081}"

execute=0
for argument in "$@"; do
  case "$argument" in
    --execute) execute=1 ;;
    *) printf '%s\n' "Unknown argument: $argument" >&2; exit 2 ;;
  esac
done

if [[ "$execute" -ne 1 ]]; then
  printf '%s\n' "Plan only: install Graphify-Labs/graphify ($GRAPHIFY_COMMIT) on CT 117 ($BIND_HOST)."
  printf '%s\n' "  - MCP HTTP service on http://$BIND_HOST:$MCP_PORT/mcp (Bearer API key in /etc/tnl/graphify.env)"
  printf '%s\n' "  - Read-only viewer on http://$BIND_HOST:$VIEWER_PORT/ (and /healthz)"
  printf '%s\n' "  - Scheduled AST rebuild timer (boot + every 6h) writing node_exporter textfile metrics"
  printf '%s\n' "Run with --execute after approval."
  exit 0
fi

if [[ "$EUID" -ne 0 ]]; then
  printf '%s\n' "Run as root on CT 117." >&2
  exit 1
fi

script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)

apt-get update -qq
DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends git python3-venv

id graphify >/dev/null 2>&1 || useradd --system --no-create-home --home-dir /var/lib/graphify --shell /usr/sbin/nologin graphify

install -d -m 0755 /opt/graphify /usr/local/lib/tnl-monitoring/graphify
install -d -m 0700 /etc/tnl
install -d -o graphify -g graphify -m 0750 /var/lib/graphify /var/lib/graphify/data /var/lib/graphify/staging /var/lib/graphify/repo

if [[ ! -x /opt/graphify/venv/bin/python ]]; then
  python3 -m venv /opt/graphify/venv
fi
/opt/graphify/venv/bin/pip install --no-cache-dir --upgrade pip
/opt/graphify/venv/bin/pip install --no-cache-dir "graphifyy[mcp] @ git+https://github.com/Graphify-Labs/graphify.git@${GRAPHIFY_COMMIT}"

install -m 0755 "$script_dir/graphify/update-graphify.sh" /usr/local/lib/tnl-monitoring/graphify/update-graphify.sh
install -m 0755 "$script_dir/graphify/graphify-viewer.py" /usr/local/lib/tnl-monitoring/graphify/graphify-viewer.py

if [[ ! -f /etc/tnl/graphify.env ]]; then
  api_key=$(/opt/graphify/venv/bin/python -c 'import secrets; print(secrets.token_hex(32))')
  umask 077
  printf 'GRAPHIFY_API_KEY=%s\n' "$api_key" > /etc/tnl/graphify.env
  chown root:root /etc/tnl/graphify.env
  chmod 0600 /etc/tnl/graphify.env
fi

if [[ ! -d /var/lib/graphify/repo/.git ]]; then
  runuser -u graphify -- git clone --depth 1 --branch main https://github.com/rhaffle87/tnl-website.git /var/lib/graphify/repo
fi

cat > /etc/systemd/system/tnl-graphify.service <<EOF
[Unit]
Description=TNL Graphify MCP HTTP Server (Tailscale only)
After=network-online.target tailscaled.service
Wants=network-online.target

[Service]
Type=simple
User=graphify
Group=graphify
EnvironmentFile=/etc/tnl/graphify.env
ExecStart=/opt/graphify/venv/bin/python -m graphify.serve /var/lib/graphify/data/graph.json --transport http --host ${BIND_HOST} --port ${MCP_PORT} --path /mcp --stateless
Restart=on-failure
RestartSec=5s
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadOnlyPaths=/var/lib/graphify/data /opt/graphify/venv
MemoryMax=1G
CPUQuota=100%

[Install]
WantedBy=multi-user.target
EOF

cat > /etc/systemd/system/tnl-graphify-ui.service <<EOF
[Unit]
Description=TNL Graphify Read-Only Viewer (Tailscale only)
After=network-online.target tailscaled.service
Wants=network-online.target

[Service]
Type=simple
User=graphify
Group=graphify
ExecStart=/opt/graphify/venv/bin/python /usr/local/lib/tnl-monitoring/graphify/graphify-viewer.py --data-dir /var/lib/graphify/data --host ${BIND_HOST} --port ${VIEWER_PORT}
Restart=on-failure
RestartSec=5s
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadOnlyPaths=/var/lib/graphify/data /usr/local/lib/tnl-monitoring/graphify
MemoryMax=256M
CPUQuota=50%

[Install]
WantedBy=multi-user.target
EOF

cat > /etc/systemd/system/tnl-graphify-update.service <<EOF
[Unit]
Description=TNL Graphify AST Index Rebuild
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/local/lib/tnl-monitoring/graphify/update-graphify.sh
Nice=10
MemoryMax=1536M
CPUQuota=100%
PrivateTmp=true
ProtectHome=true
EOF

cat > /etc/systemd/system/tnl-graphify-update.timer <<EOF
[Unit]
Description=Periodic TNL Graphify AST Index Rebuild

[Timer]
OnBootSec=2m
OnUnitActiveSec=6h
RandomizedDelaySec=5m
Persistent=true

[Install]
WantedBy=multi-user.target
EOF

for unit in tnl-graphify.service tnl-graphify-ui.service tnl-graphify-update.service tnl-graphify-update.timer; do
  systemd-analyze verify "/etc/systemd/system/$unit"
done

systemctl daemon-reload
/usr/local/lib/tnl-monitoring/graphify/update-graphify.sh
systemctl enable --now tnl-graphify.service tnl-graphify-ui.service tnl-graphify-update.timer

printf '%s\n' "Graphify MCP, viewer, and rebuild timer are installed and active on CT 117."
