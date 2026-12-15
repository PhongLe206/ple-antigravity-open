#!/usr/bin/env bash
set -euo pipefail

resolve_kit_root() {
  local script_dir="$1"
  cd -P "$script_dir/.." && pwd
}

resolve_node_bin() {
  local kit_root="$1"
  if [[ -n "${AGK_NODE_BIN:-}" && -x "${AGK_NODE_BIN:-}" ]]; then
    printf '%s' "$AGK_NODE_BIN"
    return 0
  fi
  local candidates=(
    "$kit_root/.runtime/node-linux-x64/bin/node"
    "$kit_root/.runtime/node/bin/node"
  )
  for c in "${candidates[@]}"; do
    if [[ -x "$c" ]]; then
      printf '%s' "$c"
      return 0
    fi
  done
  if command -v node >/dev/null 2>&1; then
    command -v node
    return 0
  fi
  return 1
}

run_agk_bootstrap() {
  local cmd="$1"
  local script_dir="$2"
  shift 2

  local kit_root
  kit_root="$(resolve_kit_root "$script_dir")"

  local want_json=0
  local want_help=0
  local cli_args=("$kit_root/bin/agk.mjs" "$cmd")

  while [[ $# -gt 0 ]]; do
    case "$1" in
      --offline)
        export AGK_OFFLINE=1
        cli_args+=("$1")
        shift
        ;;
      --json)
        want_json=1
        cli_args+=("$1")
        shift
        ;;
      -h|--help)
        want_help=1
        shift
        ;;
      *)
        cli_args+=("$1")
        shift
        ;;
    esac
  done

  local os_name arch_name
  os_name="$(uname -s)"
  arch_name="$(uname -m)"

  local node_bin=""
  if ! node_bin="$(resolve_node_bin "$kit_root")"; then
    if [[ $want_json -eq 1 ]]; then
      printf '{"error":"Node.js >= 20 is required on PATH or .runtime/","code":"MISSING_NODE","os":"%s","arch":"%s"}\n' "$os_name" "$arch_name" >&2
    else
      printf 'Error: Node.js >= 20 is required (os=%s arch=%s)\n' "$os_name" "$arch_name" >&2
    fi
    return 3
  fi

  local agk_entry="$kit_root/bin/agk.mjs"
  if [[ ! -f "$agk_entry" ]]; then
    printf '{"error":"Missing bin/agk.mjs entry point","code":"MISSING_CLI"}\n' >&2
    return 2
  fi

  export PYTHONDONTWRITEBYTECODE=1
  if [[ $want_help -eq 1 ]]; then
    exec "$node_bin" "$agk_entry" --help
  fi

  exec "$node_bin" "${cli_args[@]}"
}
