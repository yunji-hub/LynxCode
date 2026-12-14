# Publishing LynxCode

Publish the Windows x64 EXE and the macOS x64 and arm64 DMGs as assets of the existing GitHub Release. Gitee Release download links refer to those GitHub assets. Keep installers, build outputs and credentials out of Git.

Use English commit messages on GitHub (`main`) and Chinese commit messages on Gitee (`gitee-main` locally, published as `main`). Their source trees must match. Maintain separate histories and update each remote Release tag to the corresponding commit for the same source version. Automatic source archives follow those tags.

Before publication, run the Node regression tests, build the frontend, verify packaged resources, and compare local and remote SHA-256 hashes. macOS signing, notarization and installation checks must run on macOS. A Windows-side checksum does not validate Apple signing or notarization.
