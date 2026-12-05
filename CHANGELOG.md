# Changelog

The first release of Omarchy Taskbar Plus is in development.

This changelog follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Omarchy Taskbar Plus uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

The current development version is `0.4.3-beta.1`.

### Added

- Group open apps inside clickable workspace indicators on each monitor. Closed
  pins stay available as launchers. Choose which numeric slots to show, adjust
  the indicators, and use a dot or number for the active workspace.
- Give an app a dedicated named workspace independently of its pin. Existing
  workspace rules migrate automatically. Only new matching windows move, so
  reopening the shell or editing a rule preserves windows you placed by hand.
- Recognize terminal apps through Omarchy's dock so their icons, running windows,
  pins, and workspace rules use the same app identity.
- Manage pins and workspace rules separately or together with the
  [taskbar commands](docs/configuration.md#from-the-command-line).

### Changed

- Give Omarchy Taskbar Plus its own plugin and command ID,
  `io.github.marlonpassos-git.omarchy-taskbar-plus`. Earlier beta installations
  can [migrate their existing configuration](docs/configuration.md#migrate-from-an-earlier-beta).
- Require Omarchy 4.6.0 or later. Workspace indicators read the current monitor
  state and keep the last known workspace block when that state is unavailable.
- Offer the native shell restart action when Hyprland events stop arriving.

### Removed

- Remove the old Apps menu patch for Omarchy 4.0.4, including the `⋯` button
  and the `Ctrl+P` and `Ctrl+Shift+P` shortcuts. Pinning and workspace assignment
  are available through the [taskbar commands](docs/configuration.md#from-the-command-line).
- Retire the bar's `+` picker and helper. Right-click an app icon to open a new
  instance.

### Fixed

- Recover workspace, window, and focus information through bounded Hyprland
  queries when the compositor's event stream stops.
- Refresh themed icons without restarting the shell. Use the app's useful name
  for fallback letters and keep workspace icons sharp at small sizes.
- Match window classes such as `constructor` without confusing them with
  built-in JavaScript properties.

## History before Omarchy Taskbar Plus

These milestones describe the Taskbar code and experiments that preceded the
first Omarchy Taskbar Plus beta.

- **Taskbar 0.3.x** added pinning from the bar and fixed window cycling by
  keeping the cursor over the launcher when focus changed.
- **Taskbar 0.4.x** added unpinned running apps, adapted pin persistence to the
  widget's own settings entry on Omarchy 4.0.3, and bounded background icon
  discovery so icons could resolve without a complete system theme.
- **The Plus fork** added dedicated workspaces for pinned apps. It later moved
  pin and workspace controls into the Omarchy 4.0.4 Apps menu and introduced
  monitor-specific workspace indicators before the Omarchy 4.6 migration.

[Unreleased]: https://github.com/MarlonPassos-git/omarchy-taskbar-plus/tree/master
