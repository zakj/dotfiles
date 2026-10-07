# Configuring a new machine

Install the Xcode Command Line Tools and wait for the installer to finish:

```
xcode-select --install
```

Clone this repository and bootstrap everything else with mise:

```
git clone https://github.com/zakj/dotfiles ~/etc
~/etc/bootstrap.sh
```

Bootstrap prints any follow-up steps, like logging out or adding the new ssh key to GitHub.

## Manual settings

* Hammerspoon:
  * Launch Hammerspoon at login
  * Turn off "Show menu icon"
  * Enable Accessibility
* Messages: Turn off "Play sound effects"
* Raycast: Appearance: Hide Raycast icon in the menu bar
