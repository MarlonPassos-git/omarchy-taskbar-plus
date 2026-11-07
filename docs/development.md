# Development notes

```
manifest.json      plugin declaration and setting schema
BarWidget.qml      the widget the bar mounts
AppModel.js        entry normalization, window matching, pin serialization, independent workspace rules and migration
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

For the workspace keyboard regression in a disposable Omarchy 4.5+ VM, see
[the VM acceptance test](vm-poc.md).

Run it against the official installed stable image with:

```bash
./bin/test-e2e --download-image --image-dir "$HOME/.cache/omarchy-taskbar-vm/stable"
```

**Event socket recovery.** Quickshell can remain responsive after reporting
`Hyprland event socket error: QLocalSocket::PeerClosedError`, leaving its
Hyprland models stale. `HyprlandRecovery.qml` queries the command socket after
1.5 seconds without events and retries every second. Queries cannot overlap,
time out after two seconds, and preserve the previous snapshot on failure.
Native events restore the normal model path. This keeps taskbar information
current after a disconnect; it does not fix the original shell stall or other
plugins' event connections. Idle desktops also use this fallback because the
Quickshell API does not expose connection health.

`omarchy-shell io.github.joeyvigil.taskbar state` reports the current data source,
monitor, active workspace, active window address, and window count. The recovery
integration test runs the real Quickshell component against a fake `hyprctl`;
it is skipped when `qs` is unavailable.

**Routing consumes complete command-socket snapshots.** `HyprlandRecovery`
queries after events as well as during idle fallback and emits `snapshotRead`
only after a complete validated response. The first response forms a baseline;
failed or obsolete queries preserve tracking. The pure tracker retains a rule
snapshot for each new address and marks matching windows processed once, so
focus events and manual moves cannot route them again. Each bar tracks the same
baseline, while only the primary widget dispatches moves.

The Apps integration embeds `scripts/menu/settings-state.qml` and
`scripts/menu/settings-panel.qml` into the generated Menu.qml. Keep those
fragments with the integration script. The IPC uses primitive arguments; the
panel reads saved state through `appState` and writes both controls through
`configure`. Tests exercise the real widget persistence functions with a host
facade, including failed writes. Menu upgrade checks compare the installed
checksum and a known generated patch before using the original backup.
