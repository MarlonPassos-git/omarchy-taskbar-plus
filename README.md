# Omart Taskbar Plus

[![Plugin version 0.4.3](https://img.shields.io/badge/version-0.4.3-blue)](manifest.json)
[![CI](https://github.com/MarlonPassos-git/omart-taskbar-plus/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/MarlonPassos-git/omart-taskbar-plus/actions/workflows/ci.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![SonarQube Cloud Quality Gate][sonar-quality-gate]][sonar-dashboard]
[![SonarQube Cloud security rating][sonar-security]][sonar-dashboard]
[![SonarQube Cloud reliability rating][sonar-reliability]][sonar-dashboard]
[![SonarQube Cloud maintainability rating][sonar-maintainability]][sonar-dashboard]
[![SonarQube Cloud duplicated lines][sonar-duplication]][sonar-dashboard]

Pin and switch apps from the [Omarchy](https://omarchy.org/) bar, see where
their windows are open, and send new windows to dedicated workspaces.

![Omart Taskbar Plus showing an open app inside its workspace indicator](docs/bar.png)

## Features

- Keep favorite apps one click away and cycle through their open windows.
- Switch workspaces by clicking their indicators and see the open apps on each monitor.
- Route new windows for selected apps to named workspaces, including terminal and web apps.

## Requirements

- [Omarchy](https://github.com/omacom/omarchy/releases/tag/v4.6.0) >= 4.6.0

## Install

```bash
omarchy plugin add https://github.com/MarlonPassos-git/omart-taskbar-plus.git --enable --yes
omarchy bar move io.github.joeyvigil.taskbar --section left
```

Plus shares the original Taskbar's plugin ID and settings format. Back up the
original widget entry in `~/.config/omarchy/shell.json` before switching.

## Usage

Click an app to launch or focus it. Click again to cycle through its windows,
or use middle or right click to open a new instance. Use the
[Taskbar commands](docs/configuration.md#from-the-command-line) to pin apps or
assign dedicated workspaces.

- [Configuration](docs/configuration.md)
- [Development](docs/development.md)
- [Comparison with other taskbars](docs/upstream-comparison.md)
- [Changelog](CHANGELOG.md)

Omart Taskbar Plus is an independent fork of
[Joey Vigil's Taskbar](https://github.com/joeyvigil/omarchy-taskbar).

[sonar-dashboard]: https://sonarcloud.io/summary/overall?id=MarlonPassos-git_omart-taskbar-plus&branch=master
[sonar-quality-gate]: https://sonarcloud.io/api/project_badges/measure?project=MarlonPassos-git_omart-taskbar-plus&branch=master&metric=alert_status
[sonar-security]: https://sonarcloud.io/api/project_badges/measure?project=MarlonPassos-git_omart-taskbar-plus&branch=master&metric=security_rating
[sonar-reliability]: https://sonarcloud.io/api/project_badges/measure?project=MarlonPassos-git_omart-taskbar-plus&branch=master&metric=reliability_rating
[sonar-maintainability]: https://sonarcloud.io/api/project_badges/measure?project=MarlonPassos-git_omart-taskbar-plus&branch=master&metric=sqale_rating
[sonar-duplication]: https://sonarcloud.io/api/project_badges/measure?project=MarlonPassos-git_omart-taskbar-plus&branch=master&metric=duplicated_lines_density
