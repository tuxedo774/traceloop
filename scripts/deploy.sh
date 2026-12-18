#!/usr/bin/env bash
# Register, deploy and install TraceLoop on a Rovo-enabled demo site.
# Prompts (terms, developer space, site choice) are answered by you in the terminal.
set -euo pipefail
cd "$(dirname "$0")/.."

forge whoami || { echo "Not logged in. Set FORGE_EMAIL / FORGE_API_TOKEN as Codespaces secrets and rebuild, or run: forge login" >&2; exit 1; }

if grep -q '00000000-0000-0000-0000-000000000000' manifest.yml; then
  forge register TraceLoop
fi
forge deploy -e development

if [ "${SKIP_PROVISION:-0}" != "1" ]; then
  forge site provision || echo "(site provision failed or a demo site already exists; continuing)"
fi
forge install --demo-site --product confluence -e development
forge install --demo-site --product jira -e development
echo "Done. Open your demo site and follow docs/SETUP_ja.md from step 'デモデータ'."
