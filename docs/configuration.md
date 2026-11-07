# Advanced configuration

Everything here is optional. The official menu's Apps tab covers pinning with
`Ctrl+P` and workspace configuration with `Ctrl+Shift+P` — see the [README](../README.md) for the basics
and the settings table.

## Requirements

- Omarchy 4+ (`omarchy-shell`) for the bar; the Apps menu patch requires exactly
  `4.0.4-1` and checks the installed QML before applying.
- The built-in `omarchy.menu` plugin, enabled, for interactive pinning.

No other external tools, services, or network access.

## Where settings live

All of it sits inline on the widget's entry in `~/.config/omarchy/shell.json`:

```json
{
  "id": "io.github.joeyvigil.taskbar",
  "apps": ["Alacritty", "chromium", "code"],
  "workspaceRules": [{ "desktopId": "obsidian", "workspace": "Notes" }],
  "showAppSettingsButton": true,
  "iconSize": 17,
  "spacing": 2,
  "runningIndicator": true,
  "dimWhenClosed": true,
  "cycleWindows": true,
  "showRunningApps": true,
  "showWorkspaceApps": true,
  "workspaceActiveDot": true,
  "workspaceMaxIcons": 4,
  "workspaceIconSize": 16,
  "workspaceGroupGap": 5,
  "workspacePillPadding": 8,
  "workspaceLabelGap": 7,
  "workspaceIconGap": 5,
  "workspacePillRadius": 9,
  "workspaceActiveOpacity": 0.26,
  "workspaceOccupiedOpacity": 0.10,
  "workspaceSlotsByMonitor": {}
}
```

## Widget settings

All fields are optional. These defaults are supplied by the plugin manifest:

| Key | Default | Meaning |
|---|---|---|
| `apps` | `[]` | Pinned app entries, in bar order |
| `workspaceRules` | `[]` | Independent app matching records with a named workspace |
| `showAppSettingsButton` | `true` | Show the ⋯ button on the interacting Apps row; the keyboard shortcut remains available when hidden |
| `iconSize` | `17` | Icon edge length in pixels |
| `spacing` | `2` | Gap between icons in pixels |
| `runningIndicator` | `true` | Draw the running/focused indicator |
| `dimWhenClosed` | `true` | Fade icons for apps with no open window |
| `cycleWindows` | `true` | Re-clicking a focused app advances to its next window |
| `showRunningApps` | `true` | Show unpinned open apps in the classic strip when workspace pills are off |
| `showWorkspaceApps` | `true` | Show workspace indicators and occupied workspace pills |
| `workspaceActiveDot` | `true` | Show a dot instead of the active workspace number |
| `workspaceMaxIcons` | `4` | Maximum icons per workspace group; remaining windows show as `+N` |
| `workspaceIconSize` | `16` | Icon size inside workspace pills, capped by bar height |
| `workspaceGroupGap` | `5` | Space between workspace indicators |
| `workspacePillPadding` | `8` | Horizontal padding on each side of an occupied pill |
| `workspaceLabelGap` | `7` | Space between the workspace number and app icons |
| `workspaceIconGap` | `5` | Space between app icons in one pill |
| `workspacePillRadius` | `9` | Rounded corner radius of an occupied pill |
| `workspaceActiveOpacity` | `0.26` | Fill opacity for the active occupied pill |
| `workspaceOccupiedOpacity` | `0.10` | Fill opacity for other occupied pills |
| `workspaceSlotsByMonitor` | `{}` | Optional monitor name to persistent workspace IDs, such as `{"DP-1":[1,2,3,4,5]}` |

## App icons by workspace

With `showWorkspaceApps` on, workspace indicators remain visible (five by
default). The active workspace uses Omarchy's dot by default, including when its
pill contains open app icons. Set `workspaceActiveDot` to `false` to show its number instead.
Occupied workspaces become rounded pills with app icons inside and `+N` when
there are more windows than `workspaceMaxIcons`. Named app workspaces also
appear as compact icon pills; scratchpads are excluded. Click anywhere on a
pill to switch to it. Icons are visual indicators and do not open hover previews.

Open apps appear only in their workspace pill. Closed pinned apps remain beside
the pills as launchers. Set `showWorkspaceApps` to `false` to use the original
pinned and running app strip with a separate workspace widget.

For monitor-specific persistent slots, set `workspaceSlotsByMonitor` in the
widget's `shell.json` entry, for example
`{"DP-1":[1,2,3,4,5],"HDMI-A-1":[6,7,8,9,10]}`. Other occupied workspaces
on each monitor appear after these slots.

The pill spacing, horizontal padding, number-to-icon gap, icon-to-icon gap,
radius, icon size, and fill opacities can be adjusted with the settings shown
above. Spacing values follow Omarchy's theme spacing scale. The defaults keep
empty workspace indicators visually identical to the native widget.

## Running apps that are not pinned

With `showWorkspaceApps` off and `showRunningApps` on (both defaults are on),
any open window no pinned entry claims gets its own icon after the pinned strip,
grouped one icon per application and removed when its last window closes. In
workspace mode, open windows are shown inside their workspace pills instead.

These are derived from what the compositor reports, never from `shell.json`,
and are matched on exactly the app id or window class the window reported —
anchored, unlike the looser word-boundary pattern a hand-written pin gets, so
two unrelated classes can never collapse into one icon. They are ordered
alphabetically, because the compositor reorders its own window list as focus
moves and an icon that shifts under the pointer is worse than no icon.

Select it in the official Apps menu and press `Ctrl+P` to store its desktop
entry id, so the pin survives the app closing.

## Pinned entries

The short form is a desktop entry id, without the `.desktop` suffix:

```json
"apps": ["Alacritty", "org.gnome.Nautilus", "code"]
```

The long form takes overrides:

```json
"apps": [
  "Alacritty",
  { "desktopId": "code", "match": "^Code$", "label": "Editor" },
  "obsidian",
  { "label": "Scratch VM", "icon": "computer", "exec": "uwsm-app -- virt-manager", "match": "virt-manager" }
]
```

| Field | Meaning |
|---|---|
| `desktopId` | Desktop entry id. Supplies the icon, name, and launch command. |
| `match` | Regex matched case-insensitively against window app id and class. Used **raw** — add your own `^…$` or `\b…\b` if you want anchoring. Defaults to a word-boundary match on the desktop id. |
| `exec` | Launch command override. Takes precedence over `desktopId`. |
| `icon` | Icon name or absolute path override. |
| `label` | Tooltip override. |
| `matchTitle` | Also match the regex against window titles. Off by default — titles produce false positives for browsers. |
| `workspace` | Named workspace on a `workspaceRules` record; supported on legacy pins for compatibility. |

## Independent workspace rules

```json
"workspaceRules": [
  { "desktopId": "obsidian", "workspace": "Notes" },
  { "match": "^CustomApp$", "exec": "custom-app", "workspace": "Tools" }
]
```

Rules use the same identity, StartupWMClass, web-app and manual matching as pins.
An app need not be pinned. Unpinning preserves its rule; clearing its rule
preserves its pin. Equal names route apps to the same named workspace.

Legacy `apps[].workspace` remains readable. The first app edit migrates those
rules in the same settings write and removes their legacy workspace fields.
Explicit rules take precedence for the same identity. Migration keeps pin order,
custom match/exec records, overrides and unrelated settings.

Only new matching windows are routed. Existing windows form a baseline at cold
start; saving, renaming or clearing a rule does not move them. Windows discovered
without an identity retain the rule snapshot from their first observation until
matching becomes possible. Closed addresses are retired so a reopened window
can be routed again. Command-socket snapshots preserve this tracking during event
socket recovery. Manual moves are not reverted.

The active new window follows its move; background windows move silently. The
plugin does not create empty persistent or special workspaces. Reorder `apps`
to change launcher order.

## Smart matching

The running indicator only lights up if the plugin can tell which windows
belong to a pinned app. When you pin through the Apps menu, it works this out for you:

- Apps declaring `StartupWMClass` get that class stored as their match.
- Omarchy web apps get a pattern derived from their URL, because Chromium
  reports them with classes like `chrome-discord.com__channels_@me-Default`.
- Apps whose window class already resembles their desktop id get nothing
  stored, keeping the config clean.

So pinning Google Maps from the Apps menu just works, without you ever finding out
what a window class is.

## When an icon never lights up

Check what the compositor actually reports, then set `match` accordingly:

```bash
hyprctl clients -j | jq -r '.[] | "\(.class)\t\(.title)"'
```

## From the command line

```bash
omarchy-shell io.github.joeyvigil.taskbar list             # current pins, as JSON
omarchy-shell io.github.joeyvigil.taskbar pin obsidian     # pin by desktop entry id
omarchy-shell io.github.joeyvigil.taskbar unpin obsidian   # unpin
omarchy-shell io.github.joeyvigil.taskbar toggle obsidian  # pin or unpin
omarchy-shell io.github.joeyvigil.taskbar workspace obsidian "My Notes"
omarchy-shell io.github.joeyvigil.taskbar workspace obsidian --clear
omarchy-shell io.github.joeyvigil.taskbar configure obsidian false true "My Notes"
omarchy-shell io.github.joeyvigil.taskbar appState obsidian # saved state, as JSON
```

`configure <desktopId> <pinned> <ownWorkspace> <name>` saves both controls in one
write. `workspace` edits only the rule and accepts names with spaces. Enabled
rules require non-empty names without commas or control characters.

`pin`, `unpin`, `toggle`, `workspace`, and `configure` report a save failure instead of claiming success
when the shell cannot persist the change. The Apps menu derives its indicator
from the shell's current config; the menu stays open after `Ctrl+P`. Enter still
launches the app and Delete still opens Omarchy's uninstall confirmation.

## Menu patch and reversal

Run `scripts/menu-integration.py check` before `apply`. The command checks the
Omarchy package version and exact patch points, then runs `qmllint` against a
temporary patched copy. `apply` uses `pkexec install` to update the packaged
menu, keeping its original content in
`~/.local/state/omarchy-taskbar/menu-integration/Menu.qml.original`. Root only
installs prepared data; it never executes a user-editable setup script. Use
`scripts/menu-integration.py revert` to restore that backup, then run
`omarchy restart shell`. Reversal refuses to overwrite a menu changed since
setup. The known previous pin-only integration can be upgraded using the same commands
without replacing the original backup. Unknown changes are refused. A package
update may replace the patched menu; check the version again
before applying. No automatic post-update hook is installed: a future package
version needs an explicit compatibility review, and background updates should
not prompt for administrative authentication.
