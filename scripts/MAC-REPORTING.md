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

## Independent executable UUIDs (local network permissions)

Electron's prebuilt macOS executables share LC_UUID values across products.
macOS uses the main executable UUID when tracking local network access, so two
products can be associated with the wrong permission entry even with different
bundle IDs and valid Developer ID signatures.

The x64 and ARM64 scripts use `scripts/mac-executable-uuid.cjs` as an
electron-builder `afterPack` hook. Before code signing, it assigns a deterministic
UUID to every Mach-O executable in the app's main/Frameworks directories,
including Electron Helpers and the crash handler. LynxCode's bundled Node copies
also receive separate UUIDs. UUIDs are scoped by bundle ID, relative executable
path and CPU architecture, and stay stable on repeated builds. Shared libraries,
application data and the original Electron download are left untouched.

The hook changes only existing LC_UUID bytes and fails if an executable has no
valid UUID command. The existing Developer ID signing and notarization follow
the hook. After packaging, the script checks UUIDs without modifying the signed
app and runs `codesign --verify --deep --strict`. Never run the mutating hook on
an installed or already signed distribution app.

Regression checks (also runnable on Windows):

```bash
node --test scripts/test-mac-executable-uuid.cjs
```

Pull the updated source and rebuild the Mac DMG using the usual signing and
notarization command. Quit the old app completely, install the new app into
`/Applications`, then launch it from Finder. Allow local network access if macOS
asks. Verify the startup update prompt and management server usage data. A
Terminal launch can inherit Terminal's access and is not an equivalent test.
Inspect the installed main program with `dwarfdump --uuid`; LynxCode and
LynxCodeDocs must no longer have the same UUID. If macOS retains an old identity
mapping, restart the Mac after replacing both apps and test from Finder again.
This change only affects Mac packages; Windows EXE installers need no rebuild.

Reference: Apple TN3179, Build-time considerations:
https://developer.apple.com/documentation/technotes/tn3179-understanding-local-network-privacy
