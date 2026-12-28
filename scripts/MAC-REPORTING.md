# macOS reporting and update checks

Production packaging requires this project's `electron/report-config.local.json`
with its server-issued `reportToken`, or `OPEN_CORE_REPORT_TOKEN` in the build
environment. Credentials are copied into the staged app, never into tracked source.
Use the same project-specific configuration as the working Windows publisher.
The configuration file must remain ignored by Git.

The app checks versions and sends pending usage once the window loads, then
reports every five minutes. Failed reports stay queued; startup version checks
retry twice at 15-second intervals. Closing and reopening a macOS window checks
again without duplicating the reporting timer.

If a signed app cannot connect, check macOS System Settings > Privacy & Security
> Local Network for the app. Terminal curl and the signed app have independent
network permissions. Packaging includes a local-network usage description.

Diagnostics: `open-core-diagnostics.log` in the app's Electron userData directory
under `~/Library/Application Support`. The log is bounded to about 64 KiB and
contains stage/status codes, not credentials, titles or report payloads.
`report_token_missing` means configuration is missing; `report_http` 401/403
means server authentication rejected it; `version_network`/`report_network`
identify connection failures; `update_ready` means update data reached IPC.
`initialize_module` or `initialize_window` means initialization failed.

Windows-based regression tests simulate macOS lifecycle and network responses;
they do not replace testing the signed DMG on a real Mac.
