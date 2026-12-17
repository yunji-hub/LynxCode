# Publishing LynxCode

Publish the Windows x64 EXE and the macOS x64 and arm64 DMGs as assets of the existing GitHub Release. Gitee Release download links refer to those GitHub assets. Keep installers, build outputs and credentials out of Git.

Use English commit messages on GitHub (`main`) and Chinese commit messages on Gitee (`gitee-main` locally, published as `main`). Their source trees must match. Maintain separate histories and update each remote Release tag to the corresponding commit for the same source version. Automatic source archives follow those tags.

Before publication, run the Node regression tests, build the frontend, verify packaged resources, and compare local and remote SHA-256 hashes. macOS signing, notarization and installation checks must run on macOS. A Windows-side checksum does not validate Apple signing or notarization.

## License / 许可

License: Apache-2.0 + Trademark Notice. Include LICENSE, NOTICE and TRADEMARKS.md in source and installer distributions. Third-party components retain their original licenses. For this license update, replace only the Windows EXE; preserve existing macOS arm64/x64 DMG assets byte-for-byte. Mac installer contents are unchanged and do not include this license-file update.

许可：Apache-2.0 + 商标声明。源码和安装包均应包含 LICENSE、NOTICE、TRADEMARKS.md，第三方组件保留原许可。本次许可更新仅替换 Windows EXE，现有 macOS arm64/x64 DMG 附件保持字节不变；Mac 安装包尚未包含此次许可文件更新。
