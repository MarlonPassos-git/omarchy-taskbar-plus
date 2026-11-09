# Omarchy Taskbar Plus

> An independently maintained fork of [Joey Vigil's omarchy-taskbar](https://github.com/joeyvigil/omarchy-taskbar),
> with workspace-aware app indicators and dedicated workspaces. Thanks to Joey
> for the original app and foundation.

Pinned app launchers, running-window status, and workspace switching for the
[Omarchy](https://omarchy.org/) bar.

## Preview

![Taskbar Plus showing a running app inside its active workspace pill](docs/bar.png)

![Animated preview of pinned launchers, running workspace icons, and active workspace markers](docs/taskbar-demo.gif)

The still shows Foot running in the active workspace pill. The animation cycles
through the empty state, a closed pin, a running workspace icon, and dot/number
active markers. These captures come from the disposable Omarchy VM run
documented in [the VM proof of concept](docs/vm-poc.md). The pinning flow below
is an illustration; the menu integration is version-gated separately.

## Omarchy 4.5 monitor workspaces

Workspace numbers follow Omarchy's persistent monitor blocks in
`~/.local/state/omarchy/monitor-workspaces` (or `$XDG_STATE_HOME/omarchy/monitor-workspaces`).
Each bar shows local labels `1`–`9` and `0`; clicking a numeric workspace uses
Omarchy's monitor-aware action, matching keyboard shortcuts. The first five
slots remain visible, with other open workspaces and dedicated named app
workspaces included. `workspaceSlotsByMonitor` selects the local slots shown persistently on each
monitor. This installation uses `1–5` on DP-1 and `6–0` on HDMI-A-1, paired
with the global shortcuts in `~/.config/hypr/legacy_workspaces.lua`.
The compatibility configuration is tracked in `scripts/legacy-workspaces.lua`.
It also normalizes numeric workspaces created or moved during the session,
keeping their windows and monitor while a slot in the configured range is free.
If all five destination IDs are occupied, it preserves the extra workspace
instead of overwriting another one.
If the state file omits or changes a connector, the bar uses the monitor's
unique physical identity. Named workspaces such as `PrettyZap` or `Obsidian`
keep their names and the same numeric slots alongside them. If the state file
is unavailable, each widget retains its last known monitor block until a new
assignment or numeric workspace is available.

## Features

- By default, show five workspace indicators; open windows appear as app icons
  in rounded workspace pills. Click a pill to switch to that workspace.
- Pin or unpin apps from Omarchy's **Apps** menu with `Ctrl+P`; a pin marker
  shows which apps are saved.
- Give a pinned app its own named workspace, including when it is launched from
  a keyboard shortcut, launcher, or terminal.
- Match pinned apps to their windows automatically, including Omarchy web apps.
- Recognize terminal apps launched through Omarchy, showing their own icons and
  grouping their windows with the corresponding pins (Omarchy 4.5+).
- Launch closed pins, focus running windows, and cycle through an app's windows.
- Show unpinned apps while they are running, and recover taskbar state when
  Hyprland stops delivering events.

### Pinning workflow

In the Omarchy menu's **Apps** tab, select an app and press `Ctrl+P`. The pin
marker appears or disappears, and the menu stays open.

![Illustrated pin and unpin workflow in the Omarchy Apps menu](docs/pinning-workflow.svg)

## Install

The bar widget needs Omarchy 4+. The Apps menu integration requires Omarchy
`4.0.4-1` and the built-in `omarchy.menu` plugin. `omarchy plugin add` does not
run setup hooks, so run the separate integration commands:

```bash
omarchy plugin add https://github.com/MarlonPassos-git/omarchy-taskbar.git --enable --yes
omarchy bar move io.github.joeyvigil.taskbar --section left
python3 ~/.config/omarchy/plugins/io.github.joeyvigil.taskbar/scripts/menu-integration.py check
python3 ~/.config/omarchy/plugins/io.github.joeyvigil.taskbar/scripts/menu-integration.py apply
omarchy restart shell
```

`check` validates the installed menu and a patched temporary copy. `apply`
backs up the original menu before editing the installed file. Repeat `apply`
safely if already installed. After an Omarchy update, run `check` and review
compatibility before applying again. See
[advanced configuration](docs/configuration.md) for reversal.

This fork retains the original plugin ID, `io.github.joeyvigil.taskbar`, for
compatibility with existing settings and commands. The upstream project and
Plus cannot be installed side by side. Before switching, back up the widget
entry in `~/.config/omarchy/shell.json` so you can restore its pins and settings.

## Using it

| Input | What it does |
|---|---|
| **Left click** | Launch the app, or focus it if it is already running |
| **Left click** (already focused) | Cycle to that app's next window |
| **Middle or right click** | Launch a new instance |
| **Apps menu `Ctrl+P`** | Pin or unpin the selected app without closing the menu |
| **Apps menu `Ctrl+Shift+P` or ⋯** | Configure pinning and a named workspace independently |
| **Click an occupied workspace pill** | Switch to that workspace; app icons inside are indicators, not separate buttons |
| **Hover an app launcher** | Show the app name and, when relevant, its window count |

Open unpinned apps appear in their workspace pills while they have windows and
disappear when their last window closes. With workspace pills disabled,
`showRunningApps` controls whether those apps appear in the classic icon strip.

## Dedicated workspaces

In the Apps menu, select an app and press `Ctrl+Shift+P` or click its ⋯ button.
Choose whether to pin it, whether to use a named workspace, and its workspace
name. Save applies both choices together; Cancel or Esc discards the draft.
The name is editable only while the workspace option is enabled. Hover a row
to see its shortcuts. In the panel, use `h/j/k/l` to navigate, `i` to focus
the workspace name, and Enter or Space to activate a control. While editing
the name, letters remain text; `Ctrl+j/k` navigates between controls. Esc cancels.

Workspace rules work without a pin and apply to new windows launched from the
menu, a shortcut, or a terminal. Saving, renaming, or restarting the shell
preserves existing windows and manual moves. Apps using the same workspace name
share that workspace.

## Settings and app data

Settings and pins are stored inline on the widget entry in
`~/.config/omarchy/shell.json`; the Apps menu writes to the same place. The
workspace pills are on by default. Set `showWorkspaceApps` to `false` to use
the classic pinned/running app strip, or `workspaceActiveDot` to `false` to
show the active workspace number instead of its dot. The complete settings
table and per-app examples are in
[advanced configuration](docs/configuration.md).

> **Disabling or removing the widget discards its pins.** Copy the `apps` array
> out of `shell.json` first if you plan to disable and re-enable it.

## Remove

Revert the Apps menu integration before removing the widget:

```bash
python3 ~/.config/omarchy/plugins/io.github.joeyvigil.taskbar/scripts/menu-integration.py revert
omarchy restart shell
omarchy plugin remove io.github.joeyvigil.taskbar
```

## Compare with upstream

See [what Plus adds, changes, and removes compared with the original project](docs/upstream-comparison.md).

## More

- [Advanced configuration](docs/configuration.md) — per-app overrides, custom
  launch commands, CLI usage, and window matching.
- [Development notes](docs/development.md) — code layout, implementation
  constraints, and test commands.
- [Changelog](CHANGELOG.md) — feature and behavior history.

## License

MIT
