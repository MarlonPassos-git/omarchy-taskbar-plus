# Changelog

Notable changes to this project are documented here, with the newest version first.

This changelog uses the [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format.
Version numbers follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Unreleased

### Added

- Terminal apps reuse Omarchy 4.5's dock recognition and TUI launcher, keeping
  their icons, running groups, pins and dedicated workspace rules aligned.
- Vim navigation (`h/j/k/l`) in the app settings panel, with `i` for the
  workspace name and `Ctrl+j/k` navigation while editing it.
- Apps settings panel with `Ctrl+Shift+P`, an optional ⋯ button and native
  shortcut tooltips. Pinning and named workspace rules can be saved independently
  in one operation; `workspace`, `configure` and `appState` extend the IPC.
- Independent `workspaceRules`, with migration of legacy pin workspaces that
  preserves custom matching and settings. Only newly opened windows are routed;
  cold restarts, rule edits and event-socket recovery preserve existing windows
  and manual moves.
- The official Omarchy Apps menu can toggle Taskbar pins with `Ctrl+P`, showing
  saved pins without a second app list. A separate setup command validates,
  backs up, applies, and reverses the local Omarchy 4.0.4 menu patch.
- The `toggle` IPC command uses the existing pin persistence and window matching.
- Persistent workspace indicators use Omarchy's native style when empty and
  rounded pills to group open app icons on each bar's monitor.
  `showWorkspaceApps` enables the view by default, `workspaceMaxIcons` limits
  the icons per pill, and `workspaceSlotsByMonitor` assigns numeric slots to
  specific monitors. Open apps no longer repeat in a separate icon strip;
  closed pins remain available as launchers. No hover preview is included.
- Pill padding, gaps, icon size, radius, and fill opacity can be tuned in the
  widget settings, with roomier defaults.
- The active workspace uses Omarchy's dot marker by default, including inside
  occupied pills. Set `workspaceActiveDot` to `false` to show its number.

### Changed

- Require Omarchy 4.5 or later. The alert for lost Hyprland events uses the
  native notification action to restart the Omarchy shell.
- Hovering an occupied workspace pill shows a pointer cursor to clarify that
  clicking it switches workspaces.

### Fixed

- Recover taskbar window, workspace, and focus information through bounded
  command-socket queries when Quickshell stops receiving Hyprland events.

- Removed the bar's `+` picker and the `taskbar-pick` helper. Right-click now
  launches another instance; workspace assignment and pin ordering are edited
  in `shell.json`.
- Fallback icon letters use the app name after a reverse-DNS prefix, and
  workspace icons decode at higher resolution for the small bar size.

### Tests

- A disposable Omarchy VM scenario installs the current local plugin and
  exercises its lifecycle, pin persistence, and workspace icon visibility.

## 0.4.2 (Plus)

### Added

- Open apps without a pin now appear after pinned apps while running. Right-click
  one to pin it, or set `showRunningApps` to `false` to hide these icons.

### Fixed

- Pin, unpin, reorder, and dedicated workspace settings persist on Omarchy
  4.0.3 and later through the widget's own settings entry.
- App icons resolve even when the configured system icon theme is unavailable.
  The background icon scan has bounded time, depth, and output.

## 0.4.0 (Plus)

### Added

- Optional dedicated workspaces for pinned apps, configurable
  from the right-click menu. Includes the upstream 0.3.1 window-cycling fix.

## 0.3.1

### Fixed

- Clicking a pinned icon repeatedly now really does cycle through
  that app's windows. Focusing a window makes Hyprland warp the pointer to the
  middle of it (`cursor:no_warps` defaults to `false`), which moved the pointer
  off the icon, so the second click landed on the window instead of the bar and
  cycling never got past the first window. The pointer is now put back where it
  was, so repeated clicks keep landing on the icon.

## 0.3.0

### Added

- Pin and unpin from the bar itself.
