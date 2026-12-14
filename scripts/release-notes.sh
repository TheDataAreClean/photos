#!/usr/bin/env bash
# Prints the CHANGELOG.md block for a version, for use as GitHub release notes.
#   scripts/release-notes.sh 2.1.0
#   gh release create v2.1.0 --title v2.1.0 --notes-file <(scripts/release-notes.sh 2.1.0)
#   gh release edit   v2.1.0 --notes-file <(scripts/release-notes.sh 2.1.0)
set -euo pipefail
v="${1:?usage: release-notes.sh X.Y.Z}"
awk -v v="(v${v#v})" '
  /^## / { if (on) exit; on = index($0, v) }
  on && !/^## / { print }
  /^---$/ { if (on) exit }
' "$(dirname "$0")/../CHANGELOG.md" | sed -e :a -e '/^\n*$/{$d;N;ba' -e '}' | sed '/^---$/d' | sed '/./,$!d'
