# Workspace acceptance test

The workspace regression runs against a real Omarchy desktop in a disposable
QEMU/KVM VM. It uses an official installed image and its `vm-boot`
launcher, which creates a fresh copy-on-write disk and SSH key for every run.
The host desktop is not the target of any Hyprland command or keypress.

## Run

Use an installed Omarchy image at version 4.6.0 or later.
Host requirements: Linux with readable/writable `/dev/kvm`, Python 3.11+,
OpenSSH, `qemu-system-x86_64` and `qemu-img`. The guest uses 4 GiB RAM and two
virtual CPUs. The first download is several GiB; subsequent runs reuse the
verified image. No host administrative privileges are required.

```bash
./bin/test-e2e --download-image \
  --image-dir "$HOME/.cache/omarchy-taskbar-vm/stable-4.6"
```

If the stable VM feed has yet to publish 4.6, select the official edge image in
a separate cache directory. Edge can differ from the stable release.

```bash
./bin/test-e2e --download-image --image-channel edge \
  --image-dir "$HOME/.cache/omarchy-taskbar-vm/edge-4.6"
```

The test installs the current checkout's plugin and
`scripts/legacy-workspaces.lua` in the guest. To test a different config, pass
`--workspace-config /absolute/path/to/legacy_workspaces.lua`. The config must
implement `DP-1: 1–5` and `HDMI-A-1: 6–0` over Omarchy's per-monitor blocks.

Once downloaded, omit `--download-image` for an offline run:

```bash
./bin/test-e2e --image-dir "$HOME/.cache/omarchy-taskbar-vm/stable-4.6"
```

`image.json` records the installed Omarchy package version, channel, and
SHA-256. The runner checks the version before downloading the disk and
verifies the disk and all four boot files before executing the launcher.
Choose a new directory to test a newer image.

## Watch the test

Add `--watch` to open both guest monitors side by side in an `mpv` window:

```bash
./bin/test-e2e --watch --image-dir "$HOME/.cache/omarchy-taskbar-vm/stable-4.6"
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
8. Empty the guest's monitor state file and open real Foot windows in the
   named workspaces `PrettyZap` and `Obsidian`, one per monitor. Both bars must
   retain their numeric ranges and show the named workspace's window icon.
9. Restore only the physical identities in the state file, leaving connector
   fields empty. Restart the shell while both named workspaces are active;
   verify the same numeric ranges and named workspaces without duplicate
   numbers. Restore the original guest state file afterward.
10. With the named workspaces still occupied, create occupied numeric
    workspaces outside each monitor's configured range. Verify that each
    window stays on its monitor and moves into a free reachable slot without
    a reload.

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

Validated on 2026-12-05 with the official Edge image `2026.12.05.531`
(`4.6.0.r8907.ge4d74ab-1`). All 40 keyboard cases passed, along with migration,
named workspaces after a shell restart, and new workspaces on both monitors.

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
runner targets Omarchy 4.6 and later.
