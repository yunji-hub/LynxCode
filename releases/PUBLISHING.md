# GitHub publication / GitHub 发布

Prepared version: `v0.1.0` (provisional until confirmed). Release archives are local outputs under `.release/v0.1.0/`; do not commit archives or credentials.

暂定版本：`v0.1.0`，以最终确认为准。归档产物位于本地 `.release/v0.1.0/`，不要提交归档或凭据。

Before publication, confirm the GitHub repository and version, review the release notes, and check the manifest's source commit. The existing `origin` remote points to Codeup; use a separate `github` remote. No GitHub push, tag or public Release has been created during preparation.

发布前确认 GitHub 仓库与版本号、审核发布说明，并核对清单中的源码提交。现有 `origin` 指向 Codeup，GitHub 应使用独立的 `github` 远程。准备阶段不推送 GitHub、不创建标签或公开 Release。

After access is available, push the selected branch and version tag, create a draft GitHub Release with the bilingual notes, attach both ZIP archives, the checksum file and manifest, verify the uploaded files, then publish. GitHub-generated source archives do not include submodule contents. The existing `docs` gitlink has no `.gitmodules` mapping; the maintained user guides are in `documentation/` and are included in the prepared source archive. Do not use recursive submodule checkout for this snapshot.

权限就绪后推送选定分支及版本标签，使用双语说明创建草稿 Release，上传两个 ZIP、校验文件和清单，核对后发布。GitHub 自动源码包不包含子模块内容。现有 `docs` gitlink 没有 `.gitmodules` 映射，本次维护的指南位于 `documentation/` 并已纳入源码包，此快照不要使用递归子模块检出。

Release tags identify the release version. The current package metadata remains `0.0.0` and declares ISC while the repository LICENSE is MIT. Align package metadata with the maintainer's confirmed version and license before a final public release; do not describe the prepared snapshot as a published npm package.

Release 标签标识发布版本。当前软件包元数据仍为 `0.0.0`，且声明 ISC，而仓库 LICENSE 为 MIT。正式公开发布前需按维护者确认的版本和许可证统一元数据；本快照不是已发布的 npm 包。
