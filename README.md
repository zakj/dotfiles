# Configuring a new machine

Install the Xcode Command Line Tools and wait for the installer to finish:

```
xcode-select --install
```

Install mise, then have it clone this repository and set up everything else:

```
curl -fsSL https://mise.run | sh
export PATH="$HOME/.local/bin:/opt/homebrew/bin:$PATH"
mise bootstrap \
  --from https://github.com/zakj/dotfiles \
  --from-dir ~/etc \
  --config-dir src/dot-config/mise
```

Bootstrap prints any follow-up steps, like logging out or adding the new ssh key to GitHub.

## Manual settings

* Messages: Turn off "Play sound effects"
