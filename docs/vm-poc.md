# Workspace acceptance test

The workspace regression runs against a real Omarchy desktop in a disposable
QEMU/KVM VM. It uses the official installed stable image and its `vm-boot`
launcher, which creates a fresh copy-on-write disk and SSH key for every run.
The host desktop is not the target of any Hyprland command or keypress.

## Run

Host requirements: Linux with readable/writable `/dev/kvm`, Python 3.11+,
OpenSSH, `qemu-system-x86_64` and `qemu-img`. The guest uses 4 GiB RAM and two
virtual CPUs. The first download is several GiB; subsequent runs reuse the
verified image. No host administrative privileges are required.

```bash
./bin/test-e2e --download-image \
  --image-dir "$HOME/.cache/omarchy-taskbar-vm/stable"
```

The test reads the installed compatibility configuration from
`~/.config/hypr/legacy_workspaces.lua`. To test another revision, pass
`--workspace-config /absolute/path/to/legacy_workspaces.lua`. It copies that
file and the current checkout's plugin into the guest, without changing either
host installation. The config must implement the `DP-1: 1–5`,
`HDMI-A-1: 6–0` layout over Omarchy's per-monitor blocks.
The repository version is `scripts/legacy-workspaces.lua`; pass
`--workspace-config scripts/legacy-workspaces.lua` to test it before installing.

Once downloaded, omit `--download-image` for an offline run:

```bash
./bin/test-e2e --image-dir "$HOME/.cache/omarchy-taskbar-vm/stable"
```

`image.json` records the upstream version and SHA-256. The runner verifies the
disk and all four boot files before executing the official launcher. An
existing directory keeps its recorded version; choose a new directory to test
a newer stable image. Checksums detect corruption, not independent publisher
authentication.

## Watch the test

Add `--watch` to open both guest monitors side by side in an `mpv` window:

```bash
./bin/test-e2e --watch --image-dir "$HOME/.cache/omarchy-taskbar-vm/stable"
```

This mode additionally requires `mpv` and a graphical session on the host. After the fixture is ready,
the window titled `Taskbar E2E - ao vivo` shows the guest desktop at about two
frames per second. The preview sends no keyboard or mouse input to the VM;
closing it does not stop the test. It keeps the final frame after the run.
Preview errors are recorded in `live-preview.log` alongside the test artifacts.

The preview uses guest screenshots streamed over SSH. The guest's two headless
outputs are absent from QEMU's VNC framebuffer, so opening VNC port 5905 does
not show this scenario. The separate upstream `omarchy-iso-test` runner enables
that VNC port for its own VM display.

## Scenario

1. Start the complete installed Omarchy desktop and verify the guest's unique
   VM identity before configuring it.
2. Create two headless outputs named `DP-1` and `HDMI-A-1`, install the plugin,
   disable the bootstrap display, and configure the persistent slots to `1–5`
   and `6–0` respectively. The monitor setup survives config reloads.
3. Open a real Foot window on the right monitor's local slot 1, reproducing the
   duplicate label and workspace outside the configured keyboard range.
   The old global bindings are loaded from a guest config file so automatic
   Hyprland reloads cannot revert the negative control to native bindings.
4. Load the compatibility configuration and reload Hyprland. Assert that the
   same window stays on the same monitor and becomes reachable through slot 6.
5. Check both mounted widgets' displayed workspace groups. There must be no
   duplicated numeric labels across the two ranges.
6. From each monitor, send every `Super+1` through `Super+0` through QMP's
   virtual keyboard. Verify the focused monitor, actual workspace and bar's
   active indicator. The test never invokes the shortcut callbacks to stand
   in for keyboard input.
7. Reload Hyprland, restart the complete shell and repeat those keyboard and
   bar checks. The migrated window must survive.
8. After migration and reload checks, create occupied numeric workspaces
   outside each monitor's configured range. Without another reload, verify
   that each window stays on its monitor, moves into a free reachable slot,
   and that the bar returns to its configured numeric range. This protects
   against workspaces created later by native navigation or applications.
9. Empty the guest's monitor state file and open real Foot windows in the
   named workspaces `PrettyZap` and `Obsidian`, one per monitor. Both bars must
   retain their numeric ranges and show the named workspace's window icon.
10. Restore only the physical identities in the state file, leaving connector
   fields empty. Restart the shell while both named workspaces are active;
   verify the same numeric ranges and named workspaces without duplicate
   numbers. Restore the original guest state file afterward.

`state` IPC exposes `workspaceViews`, with each mounted widget's screen,
active workspace and the groups used by its delegates. This makes assertions
against the real widget state possible without OCR of tiny workspace digits.
Per-monitor screenshots remain available for visual inspection; this is not a
pixel comparison or a bar mouse-click test. Headless guest outputs exercise
compositor routing, not physical GPU/display hotplug behavior.

## Results

Runs save `report.json`, launcher output, before/after/restart screenshots and
Hyprland/plugin snapshots under
`~/.cache/omarchy-taskbar-vm/e2e-runs/<timestamp>/`. Use `--artifacts` to choose
another new directory. Failures collect an additional screenshot/state set
and the user journal when the guest is reachable. The report records the image
metadata and hashes of the configuration and plugin under test.

The official launcher stops the guest and removes the temporary overlay on
exit. The verified base image and test artifacts remain. This suite is
separate from `./bin/test`; it must not run implicitly on a normal unit-test or
headless CI invocation.

Validated on 2026-11-06 against the official stable image `4.5.0-3`: migration,
both bar views and all 40 keyboard cases passed. Running the regression with
the pre-fix configuration failed at the expected workspace migration check.
The same 40 cases also passed with `--watch`, with both headless monitors
visible in the live player and the temporary VM removed after completion.

On 2026-11-07, the runtime workspace regression failed against the previously
installed compatibility config: a newly created right-hand local workspace 1
remained outside the configured range. With `scripts/legacy-workspaces.lua`,
the same regression passed on both monitors, including window/monitor/focus
preservation and unique numeric bar labels. The full run also passed the 40
keyboard cases and named-workspace checks.

## Upstream ecosystem and previous POC

Omarchy's [acceptance guide](https://github.com/omacom/omarchy/blob/quattro/agents/skills/acceptance-tests.md)
and the [ISO harness](https://github.com/omacom/omarchy-iso#acceptance-testing-the-iso)
provide the broader desktop/install acceptance workflow. Its guidance uses QMP
for compositor shortcuts: typing with `wtype` does not reliably validate a
global Hyprland binding. The published
[installed VM images](https://github.com/omacom/omarchy-iso#vm-images) avoid
repeating the installer for this focused regression.

The earlier local POC and installed 4.0.3 base remain in
`~/.cache/omarchy-taskbar-vm/`. Its October 5 artifacts include a completed
plugin lifecycle scenario. This checkout no longer contained `bin/poc-vm` or
the scenario source, and 4.0.3 predates per-monitor workspace blocks. The new
runner targets 4.5+ and does not change that historical base.
