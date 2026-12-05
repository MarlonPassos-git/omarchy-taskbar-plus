# Omarchy Taskbar Plus

[![SonarQube Cloud security rating][sonar-security]][sonar-dashboard]
[![SonarQube Cloud reliability rating][sonar-reliability]][sonar-dashboard]
[![SonarQube Cloud maintainability rating][sonar-maintainability]][sonar-dashboard]
[![SonarQube Cloud duplicated lines][sonar-duplication]][sonar-dashboard]

[sonar-dashboard]: https://sonarcloud.io/summary/overall?id=MarlonPassos-git_omarchy-taskbar&branch=master
[sonar-security]: https://sonarcloud.io/api/project_badges/measure?project=MarlonPassos-git_omarchy-taskbar&branch=master&metric=security_rating
[sonar-reliability]: https://sonarcloud.io/api/project_badges/measure?project=MarlonPassos-git_omarchy-taskbar&branch=master&metric=reliability_rating
[sonar-maintainability]: https://sonarcloud.io/api/project_badges/measure?project=MarlonPassos-git_omarchy-taskbar&branch=master&metric=sqale_rating
[sonar-duplication]: https://sonarcloud.io/api/project_badges/measure?project=MarlonPassos-git_omarchy-taskbar&branch=master&metric=duplicated_lines_density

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
documented in [the VM proof of concept](docs/vm-poc.md).

## Workspaces by monitor

Workspace numbers follow Omarchy's persistent monitor blocks in
`${XDG_STATE_HOME:-$HOME/.local/state}/omarchy/monitors/workspaces`.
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
- Pin or unpin apps through the [Taskbar commands](docs/configuration.md#from-the-command-line).
- Give a pinned app its own named workspace, including when it is launched from
  a keyboard shortcut, launcher, or terminal.
- Match pinned apps to their windows automatically, including Omarchy web apps.
- Recognize terminal apps launched through Omarchy, showing their own icons and
  grouping their windows with the corresponding pins.
- Launch closed pins, focus running windows, and cycle through an app's windows.
- Show unpinned apps while they are running.
- Restart the Omarchy shell from the taskbar alert when Hyprland stops delivering events.

## Requirements

- [Omarchy](https://github.com/omacom/omarchy/releases/tag/v4.6.0) >= 4.6.0

## Install

```bash
omarchy plugin add https://github.com/MarlonPassos-git/omarchy-taskbar.git --enable --yes
omarchy bar move io.github.joeyvigil.taskbar --section left
```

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
| **Click an occupied workspace pill** | Switch to that workspace; app icons inside are indicators, not separate buttons |
| **Hover an app launcher** | Show the app name and, when relevant, its window count |

Open unpinned apps appear in their workspace pills while they have windows and
disappear when their last window closes. With workspace pills disabled,
`showRunningApps` controls whether those apps appear in the classic icon strip.

## Dedicated workspaces

Use the [Taskbar workspace commands](docs/configuration.md#from-the-command-line)
to assign an app to a named workspace.

Workspace rules work without a pin and apply to new windows launched from the
menu, a shortcut, or a terminal. Saving, renaming, or restarting the shell
preserves existing windows and manual moves. Apps using the same workspace name
share that workspace.

## Settings and app data

Settings and pins are stored inline on the widget entry in
`~/.config/omarchy/shell.json`. The
workspace pills are on by default. Set `showWorkspaceApps` to `false` to use
the classic pinned/running app strip, or `workspaceActiveDot` to `false` to
show the active workspace number instead of its dot. The complete settings
table and per-app examples are in
[advanced configuration](docs/configuration.md).

> **Disabling or removing the widget discards its pins.** Copy the `apps` array
> out of `shell.json` first if you plan to disable and re-enable it.

## Remove

```bash
omarchy plugin remove io.github.joeyvigil.taskbar
```

## Comparison

[Compare Taskbar Plus with the built-in dock, the original Taskbar, and marketplace alternatives](docs/upstream-comparison.md).

## More

- [Advanced configuration](docs/configuration.md) — per-app overrides, custom
  launch commands, CLI usage, and window matching.
- [Development notes](docs/development.md) — code layout, implementation
  constraints, and test commands.
- [Changelog](CHANGELOG.md) — feature and behavior history.

## License

MIT
