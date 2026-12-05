# Advanced configuration

See the [README](../README.md) for installation and basic usage. Use the
[Taskbar commands](#from-the-command-line) to manage pins and workspace rules.

## Requirements

- Omarchy 4.6.0 or later.

## Migrate from an earlier beta

Earlier betas used the original Taskbar's ID. To keep your pins, workspace rules,
and bar position, back up `~/.config/omarchy/shell.json` and install the new plugin
without enabling it.

```bash
omarchy plugin add https://github.com/MarlonPassos-git/omarchy-taskbar-plus.git --yes
```

In `~/.config/omarchy/shell.json`, find your existing taskbar entry under
`bar.layout`. Change its `id` from `io.github.joeyvigil.taskbar` to
`io.github.marlonpassos-git.omarchy-taskbar-plus` and keep the other fields in
that entry. If the entry is just a string, replace that string.
The shell reloads the layout on save. Verify your pins with:

```bash
omarchy-shell io.github.marlonpassos-git.omarchy-taskbar-plus list
```

## Where settings live

All of it sits inline on the widget's entry in `~/.config/omarchy/shell.json`:

```json
{
  "id": "io.github.marlonpassos-git.omarchy-taskbar-plus",
  "apps": ["Alacritty", "chromium", "code"],
  "workspaceRules": [{ "desktopId": "obsidian", "workspace": "Notes" }],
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

To keep a running app after it closes, pin its desktop entry ID using the
[command-line interface](#from-the-command-line). The Apps menu pin shortcuts
belonged to the old Omarchy 4.0.4 integration. The Apps grid's **Keep in Dock**
action saves the pin to Omarchy's built-in dock.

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
omarchy-shell io.github.marlonpassos-git.omarchy-taskbar-plus list             # current pins, as JSON
omarchy-shell io.github.marlonpassos-git.omarchy-taskbar-plus pin obsidian     # pin by desktop entry id
omarchy-shell io.github.marlonpassos-git.omarchy-taskbar-plus unpin obsidian   # unpin
omarchy-shell io.github.marlonpassos-git.omarchy-taskbar-plus toggle obsidian  # pin or unpin
omarchy-shell io.github.marlonpassos-git.omarchy-taskbar-plus workspace obsidian "My Notes"
omarchy-shell io.github.marlonpassos-git.omarchy-taskbar-plus workspace obsidian --clear
omarchy-shell io.github.marlonpassos-git.omarchy-taskbar-plus configure obsidian false true "My Notes"
omarchy-shell io.github.marlonpassos-git.omarchy-taskbar-plus appState obsidian # saved state, as JSON
```

`configure <desktopId> <pinned> <ownWorkspace> <name>` saves both controls in one
write. `workspace` edits only the rule and accepts names with spaces. Enabled
rules require non-empty names without commas or control characters.

`pin`, `unpin`, `toggle`, `workspace`, and `configure` report a save failure
when the shell cannot persist the change.

## Upgrading from the Omarchy 4.0.4 menu patch

If your Omarchy 4.0.4 installation still has the patched menu, see the
[archived reversal instructions](https://github.com/MarlonPassos-git/omarchy-taskbar-plus/blob/5871d7e0ed87ead5e8a4589d0a4aa96cbc7757da/docs/configuration.md#legacy-menu-patch-and-reversal)
before upgrading Omarchy.
