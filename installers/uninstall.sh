#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd -P "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=installers/common.sh
source "$SCRIPT_DIR/common.sh"
run_agk_bootstrap uninstall "$SCRIPT_DIR" "$@"
