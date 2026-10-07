#!/bin/sh
# Give `mise bootstrap` the environment a login shell will have once it's done;
# everything else is declared in mise.toml.
set -eu
cd "$(dirname "$0")"
if ! test -x ~/.local/bin/mise; then
  installer=$(curl -fsSL https://mise.run)
  sh -c "$installer"
fi
export PATH="$HOME/.local/bin:/opt/homebrew/bin:$PATH"
export MISE_GLOBAL_CONFIG_FILE="$PWD/src/dot-config/mise/config.toml"
mise bootstrap "$@"
