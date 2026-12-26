#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="${GRAPHIFY_REPO_DIR:-/var/lib/graphify/repo}"
DATA_DIR="${GRAPHIFY_DATA_DIR:-/var/lib/graphify/data}"
STAGING_DIR="${GRAPHIFY_STAGING_DIR:-/var/lib/graphify/staging}"
VENV_PY="${GRAPHIFY_VENV_PY:-/opt/graphify/venv/bin/python}"
PROM_DIR="${GRAPHIFY_PROM_DIR:-/var/lib/prometheus/node-exporter}"
PROM_FILE="${PROM_DIR}/graphify.prom"
RUN_USER="${GRAPHIFY_USER:-graphify}"
BRANCH="${GRAPHIFY_BRANCH:-main}"

write_failure_metric() {
  local now_ts
  now_ts=$(date +%s)
  local prev_ts="0"
  if [[ -f "$PROM_FILE" ]]; then
    prev_ts=$(awk '/^tnl_graphify_last_timestamp_seconds / { print $2; exit }' "$PROM_FILE" || echo "0")
    prev_ts="${prev_ts:-0}"
  fi
  if [[ -d "$PROM_DIR" ]]; then
    local tmp_prom
    tmp_prom=$(mktemp "${PROM_DIR}/.graphify.prom.XXXXXX")
    cat > "$tmp_prom" <<EOF
# HELP tnl_graphify_build_success Whether the latest Graphify AST rebuild succeeded (1=ok, 0=fail).
# TYPE tnl_graphify_build_success gauge
tnl_graphify_build_success 0
# HELP tnl_graphify_last_timestamp_seconds Unix timestamp of the last successful Graphify AST rebuild.
# TYPE tnl_graphify_last_timestamp_seconds gauge
tnl_graphify_last_timestamp_seconds ${prev_ts}
EOF
    chmod 0644 "$tmp_prom"
    mv -f -- "$tmp_prom" "$PROM_FILE"
  fi
  printf '%s\n' "[graphify-update] failed at ${now_ts}" >&2
}

trap write_failure_metric ERR

start_ts=$(date +%s)

if [[ ! -d "$REPO_DIR/.git" ]]; then
  printf '%s\n' "Repository checkout missing at $REPO_DIR" >&2
  exit 1
fi

runuser -u "$RUN_USER" -- git -C "$REPO_DIR" fetch --depth 1 origin "$BRANCH"
runuser -u "$RUN_USER" -- git -C "$REPO_DIR" reset --hard "origin/${BRANCH}"
runuser -u "$RUN_USER" -- git -C "$REPO_DIR" clean -fd -e graphify-out

commit_sha=$(runuser -u "$RUN_USER" -- git -C "$REPO_DIR" rev-parse --short=7 HEAD)

rm -rf -- "$STAGING_DIR"
install -d -o "$RUN_USER" -g "$RUN_USER" -m 0750 "$STAGING_DIR"

runuser -u "$RUN_USER" -- "$VENV_PY" - "$REPO_DIR" "$STAGING_DIR" "$commit_sha" <<'PY'
import json
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path

from graphify.export import to_html
from graphify.serve import _communities_from_graph, _read_graph
from graphify.watch import _rebuild_code

repo_dir = Path(sys.argv[1]).resolve()
staging_dir = Path(sys.argv[2]).resolve()
commit_sha = sys.argv[3]

ok = _rebuild_code(repo_dir, force=True)
if not ok:
    raise RuntimeError("graphify _rebuild_code returned False")

out_dir = repo_dir / "graphify-out"
graph_json = out_dir / "graph.json"
report_md = out_dir / "GRAPH_REPORT.md"
if not graph_json.is_file():
    raise RuntimeError("graph.json was not produced")

G = _read_graph(str(graph_json))
communities = _communities_from_graph(G)

html_path = staging_dir / "graph.html"
to_html(G, communities, str(html_path), node_limit=4000)

shutil.copy2(graph_json, staging_dir / "graph.json")
if report_md.is_file():
    shutil.copy2(report_md, staging_dir / "GRAPH_REPORT.md")
else:
    (staging_dir / "GRAPH_REPORT.md").write_text("# Graphify Report\n\nNo report generated.\n", encoding="utf-8")

stats = {
    "ok": True,
    "commit": commit_sha,
    "nodes": G.number_of_nodes(),
    "edges": G.number_of_edges(),
    "communities": len(communities),
    "updated_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
}
(staging_dir / "status.json").write_text(json.dumps(stats, indent=2) + "\n", encoding="utf-8")
PY

prev_hash=""
if [[ -f "$DATA_DIR/graph.json" ]]; then
  prev_hash=$(sha256sum "$DATA_DIR/graph.json" | awk '{print $1}')
fi
new_hash=$(sha256sum "$STAGING_DIR/graph.json" | awk '{print $1}')

for artifact in graph.json GRAPH_REPORT.md graph.html status.json; do
  if [[ -f "$STAGING_DIR/$artifact" ]]; then
    install -o "$RUN_USER" -g "$RUN_USER" -m 0644 "$STAGING_DIR/$artifact" "$DATA_DIR/.${artifact}.new"
    mv -f -- "$DATA_DIR/.${artifact}.new" "$DATA_DIR/${artifact}"
  fi
done
rm -rf -- "$STAGING_DIR"

end_ts=$(date +%s)
duration=$((end_ts - start_ts))

nodes=$("$VENV_PY" -c 'import json,sys; print(json.load(open(sys.argv[1]))["nodes"])' "$DATA_DIR/status.json")
edges=$("$VENV_PY" -c 'import json,sys; print(json.load(open(sys.argv[1]))["edges"])' "$DATA_DIR/status.json")
communities=$("$VENV_PY" -c 'import json,sys; print(json.load(open(sys.argv[1]))["communities"])' "$DATA_DIR/status.json")

if [[ -d "$PROM_DIR" ]]; then
  tmp_prom=$(mktemp "${PROM_DIR}/.graphify.prom.XXXXXX")
  cat > "$tmp_prom" <<EOF
# HELP tnl_graphify_build_success Whether the latest Graphify AST rebuild succeeded (1=ok, 0=fail).
# TYPE tnl_graphify_build_success gauge
tnl_graphify_build_success 1
# HELP tnl_graphify_last_timestamp_seconds Unix timestamp of the last successful Graphify AST rebuild.
# TYPE tnl_graphify_last_timestamp_seconds gauge
tnl_graphify_last_timestamp_seconds ${end_ts}
# HELP tnl_graphify_nodes Number of nodes in the published Graphify AST graph.
# TYPE tnl_graphify_nodes gauge
tnl_graphify_nodes ${nodes}
# HELP tnl_graphify_edges Number of edges in the published Graphify AST graph.
# TYPE tnl_graphify_edges gauge
tnl_graphify_edges ${edges}
# HELP tnl_graphify_communities Number of communities in the published Graphify AST graph.
# TYPE tnl_graphify_communities gauge
tnl_graphify_communities ${communities}
# HELP tnl_graphify_build_duration_seconds Wall-clock duration of the latest Graphify AST rebuild.
# TYPE tnl_graphify_build_duration_seconds gauge
tnl_graphify_build_duration_seconds ${duration}
EOF
  chmod 0644 "$tmp_prom"
  mv -f -- "$tmp_prom" "$PROM_FILE"
fi

if [[ "$prev_hash" != "$new_hash" ]] && systemctl is-enabled tnl-graphify.service >/dev/null 2>&1; then
  systemctl restart tnl-graphify.service
fi

trap - ERR
printf '%s\n' "[graphify-update] ok commit=${commit_sha} nodes=${nodes} edges=${edges} communities=${communities} duration=${duration}s"
