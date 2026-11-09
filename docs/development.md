# Development notes

```
manifest.json      plugin declaration and setting schema
BarWidget.qml      the widget the bar mounts
AppModel.js        entry normalization, window matching, pin serialization, independent workspace rules and migration
NativeApps.qml     adapter for the installed Omarchy dock's terminal identities and official launch path
scripts/menu-integration.py   patches the installed Apps menu after a compatibility check
bin/test           runs the pure AppModel tests
__tests__/         behavior coverage for AppModel
```

Two things worth knowing before changing this code:

**Settings arrays are not `Array`s.** Values from `shell.json` round-trip
through a QML `property var`, which stores JS arrays as `QVariantList`. What
comes back is array-*like* but fails `Array.isArray`, so `AppModel.toArray`
duck-types on `length` instead. Trusting `Array.isArray` silently drops every
pinned app at cold start while still working under hot-reload, which makes it a
nasty one to catch — always test with `omarchy restart shell`, not just a save.

**Pins and workspace rules are persisted in-process.** Omarchy 4.0.3 capability-scopes plugin
shell access: only kind "bar" plugins may call `mutateShellConfig`, so the
widget persists through `updateEntryInline` — the seam a host permits for
writing its own bar layout entry — and falls back to the ungated mutator on
hosts where `updateEntryInline` is absent. Both write the entry wholesale, so
edits merge the currently stored settings rather than building them from
scratch. The tidier `omarchy bar set <id> apps '[…]' --json` still cannot be
used: it forwards through `qs ipc call`, which splits every argument on
commas, so any array past one element arrives as extra positional arguments
and the call is rejected.

**Workspace preview models contain only plain values.** A Quickshell Repeater
that retains live `HyprlandWorkspace` or toplevel objects can crash while
Hyprland changes its model; [omacom/omarchy#8547](https://github.com/omacom/omarchy/issues/8547)
documents that failure class. The taskbar copies only window identifiers and
text into workspace groups, delays their model update, and skips assignments
when the visible groups did not change.

Files under `~/.config/omarchy/plugins/` hot-reload on save. If you develop from
a checkout elsewhere and symlink it in, `inotify` won't see through the symlink
— reload by hand with `omarchy-shell shell rescanPlugins`, and restart the
shell outright when you touch anything settings-related.

Run the complete test suite with:

```bash
./bin/test
```

To check the installed desktop after login or a shell restart, run:

```bash
./bin/test-installed
```

This opt-in integration test reads `~/.config/omarchy/shell.json` and queries
the running shell and Hyprland without changing them. It checks that the
taskbar remains in the saved layout, is enabled and visible on every connected
monitor, and shows the active workspace and configured numeric slots. It is
skipped by `bin/test`, which must also run without a desktop session.
If it reports a missing layout entry, restore that entry from a configuration
backup, including its pins and workspace rules; restarting the shell alone
cannot recover settings removed from the saved file.

For the workspace keyboard regression in a disposable Omarchy 4.5+ VM, see
[the VM acceptance test](vm-poc.md).

Run it against the official installed stable image with:

```bash
./bin/test-e2e --download-image --image-dir "$HOME/.cache/omarchy-taskbar-vm/stable"
```

**Shared work and event delivery.** The first taskbar instance owns the passive
Hyprland event-delivery monitor, routing queries and icon scan. Other monitors
reuse its icon index. The scan uses a non-login shell so it does not execute
profile activation hooks. A new primary takes ownership when monitor bars change.
`HyprlandConnection.qml` reports lost native events; it never polls an idle desktop
or supplies a replacement rendering model.

**Routing consumes complete command-socket snapshots.** Queries run only on the
primary bar while workspace rules exist. Opening, closing, moving or changing a
window title coalesces a query; focus and unrelated events do not. Snapshots still
include clients, workspaces, monitors and activewindow, with a two-second timeout
and obsolete-result rejection. The first snapshot forms a baseline, preserving
existing windows. Newly observed addresses capture their rules once, so manual
moves and later edits do not reroute processed windows. Enabling routing or
changing the primary starts a fresh baseline.

**Stable delegates.** Workspace and launcher repeaters use keyed ListModels.
Changes insert, move or remove only affected entries; unchanged workspace window
arrays are retained. `Performance.integration.spec.js` checks routing query
suppression and delegate preservation using real headless Quickshell with a fake
`hyprctl` (skipped if `qs` is unavailable).

`omarchy-shell io.github.joeyvigil.taskbar state` reports native connection state,
monitor, active workspace, active window address, window count and routing baseline.
`routingReady` stays false when no workspace rules are configured.

**Native terminal apps.** `NativeApps.qml` imports `claimingEntryId` directly
from the installed `$OMARCHY_PATH/shell/plugins/dock/DockModel.js` (default
`/usr/share/omarchy`). This is an internal Omarchy 4.5 helper: if it is missing,
class-based matching remains available. Associations are cached until desktop
entries change. Both live windows and routing snapshots retain their raw class
and gain the associated desktop ID, so pins, workspace icons and new-window
rules agree without persisting derived identities.

Launches use the host's AppLibrary when available. Because Omarchy 4.5 only
exposes that service to menu plugins, the bar otherwise launches terminal
entries through `omarchy-launch-tui` and graphical entries through
`uwsm-app -- gtk-launch`. Explicit user commands retain their original behavior.
Typing a command inside an ordinary terminal does not give its window a new
identity. `NativeApps.integration.spec.js` exercises the installed native helper
with controlled desktop entries in headless Quickshell, including entry refresh,
workspace routing, launch arguments and the missing-helper fallback.
Its recognition cases also cover the terminal-entry scenarios from
[Omarchy v4.5.0's dock tests](https://github.com/omacom/omarchy/blob/v4.5.0/test/shell.d/dock-test.sh#L86-L95).

The Apps integration embeds `scripts/menu/settings-state.qml` and
`scripts/menu/settings-panel.qml` into the generated Menu.qml. Keep those
fragments with the integration script. The IPC uses primitive arguments; the
panel reads saved state through `appState` and writes both controls through
`configure`. Tests exercise the real widget persistence functions with a host
facade, including failed writes. Menu upgrade checks compare the installed
checksum and a known generated patch before using the original backup.
