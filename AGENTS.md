# SonarQube Cloud

- For SonarQube requests, use organization `marlonpassos` and project
  `MarlonPassos-git_omart-taskbar-plus`. Use `master` for the published baseline
  unless the user names another branch.
- The project MCP uses OAuth (`codex mcp login sonarqube`) for read-only
  measures, findings, and Quality Gate status. Without a Sonar session, use the
  public `https://sonarcloud.io/api/measures/component`,
  `https://sonarcloud.io/api/issues/search`, and
  `https://sonarcloud.io/api/qualitygates/project_status` endpoints.
- Report the analyzed branch and distinguish missing metrics or an uncomputed
  Quality Gate from a passing result.
