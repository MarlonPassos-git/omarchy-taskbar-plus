# Development notes

```
manifest.json      plugin declaration and setting schema
BarWidget.qml      the widget the bar mounts
AppModel.mjs        entry normalization, window matching, pin serialization, independent workspace rules and migration
NativeApps.qml     adapter for the installed Omarchy dock's terminal identities and official launch path
bin/test           runs headless Quickshell integration tests
__tests__/         unit, integration and workspace acceptance tests
```

Two things worth knowing before changing this code:

**Settings arrays are not `Array`s.** Values from `shell.json` round-trip
through a QML `property var`, which stores JS arrays as `QVariantList`. What
comes back is array-*like* but fails `Array.isArray`, so `AppModel.toArray`
duck-types on `length` instead. Trusting `Array.isArray` silently drops every
pinned app at cold start while still working under hot-reload, which makes it a
nasty one to catch — always test with `omarchy restart shell`, not just a save.

**Pins and workspace rules are persisted in-process.** The widget writes its
own bar layout entry through Omarchy's `updateEntryInline` API. Edits merge the
currently stored settings before writing the entry. The command
`omarchy bar set <id> apps '[…]' --json` still cannot be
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

Install the development dependencies and run the unit and headless suites with:

```bash
pnpm install --frozen-lockfile
pnpm test
```

Use `pnpm test:unit` for Vitest, `pnpm test:qml` for the Qt Quick Test cases, or
`pnpm test:integration` for the headless Quickshell suite. Qt Quick Test exercises
the Hyprland snapshot library in the Qt engine and writes `reports/qml-junit.xml`.
Set `QMLTESTRUNNER` if the Qt 6 test runner is installed elsewhere. Widgets that
import Quickshell modules are exercised by the headless suite, which runs in the
Quickshell process.

GitHub Actions uses Node.js 26 LTS, Arch Linux's Quickshell, and the shell
components from the pinned Omarchy 4.6.0 release. Pull requests and pushes to
`master` run Biome, Ruff, Vitest, the QML checks, and the headless suite in parallel.
The headless job also checks the manifest, Lua and Python syntax. Documentation-only
changes skip the workflow. The VM suite runs separately.

```bash
pnpm install --frozen-lockfile
pnpm lint
pnpm lint:qml
uvx --from ruff==0.17.6 ruff check .
pnpm test:coverage
```

Biome uses the [Marlon Passos Toolkit base preset](https://github.com/MarlonPassos-git/marlon-passos-toolkit/tree/main/packages/biome-config)
for JSON and Node.js tests. The pnpm patch fixes the preset's relative path to
its bundled rule. The Qt 6 `qmllint` check covers QML and both Qt JavaScript
libraries, including syntax, imports, and duplicate bindings. It defaults to
the installed Omarchy shell and Qt 6 tools. Set `OMARCHY_PATH` for a different
Omarchy tree or `QMLLINT` for a different Qt 6 executable.
The Arch CI job reports import diagnostics as warnings because its Quickshell
build reports an import diagnostic for `Quickshell.Hyprland`.

### SonarQube Cloud

The SonarQube job runs in parallel with the other checks. Vitest produces
`coverage/lcov.info` for `AppModel.mjs` and `HyprlandSnapshot.mjs`. It also writes
unit test results to `reports/vitest-sonar.xml`. The scan imports these reports and checks code quality and
security. The workflow also uploads the Vitest and Qt Quick Test reports as
artifacts. SonarQube's test execution import requires a recognized source
language, so the QML report is available in GitHub Actions.

To switch the existing SonarQube Cloud project from automatic analysis to CI
analysis, add a repository secret named `SONAR_TOKEN`, turn off automatic
analysis in SonarQube Cloud, and set the GitHub repository variable
`SONAR_CI_ENABLED` to `true`. The CI scan runs on `master` and on pull
requests from branches in this repository. PRs from forks run the local checks
without the scan credentials.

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

For the workspace keyboard regression in a disposable Omarchy 4.6+ VM, see
[the VM acceptance test](vm-poc.md).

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

`omarchy-shell io.github.marlonpassos-git.omarchy-taskbar-plus state` reports native connection state,
monitor, active workspace, active window address, window count and routing baseline.
`routingReady` stays false when no workspace rules are configured.

**Native terminal apps.** `NativeApps.qml` imports `claimingEntryId` directly
from the installed `$OMARCHY_PATH/shell/plugins/dock/DockModel.js` (default
`/usr/share/omarchy`). If the internal Omarchy helper is missing,
class-based matching remains available. Associations are cached until desktop
entries change. Both live windows and routing snapshots retain their raw class
and gain the associated desktop ID, so pins, workspace icons and new-window
rules agree without persisting derived identities.

The bar launches terminal entries through `omarchy-launch-tui` and graphical entries through
`uwsm-app -- gtk-launch`. Explicit user commands retain their original behavior.
Typing a command inside an ordinary terminal does not give its window a new
identity. `NativeApps.integration.spec.js` exercises the installed native helper
with controlled desktop entries in headless Quickshell, including entry refresh,
workspace routing, launch arguments and the missing-helper fallback.
Its recognition cases also cover the terminal-entry scenarios from
[Omarchy v4.5.0's dock tests](https://github.com/omacom/omarchy/blob/v4.5.0/test/shell.d/dock-test.sh#L86-L95).
