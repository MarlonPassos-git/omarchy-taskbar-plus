# Changelog

Notable changes to this project are documented here, with the newest version first.

This changelog uses the [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format.
Version numbers follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Unreleased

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
