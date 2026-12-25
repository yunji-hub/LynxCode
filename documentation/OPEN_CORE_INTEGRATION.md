# Open Core 接入

项目标识 lynxcode，本机服务 http://127.0.0.1:3080。统计持续开启，每 5 分钟上报，北京时间按天统计。仅在前台使用且系统非闲置时累计时长。生成文件产生后按项目当天去重，不依赖任务最终状态，打开历史项目不计生成。项目标识仅在本地哈希去重，不上传。

错误包括桌面运行、模型请求、模型返回、生成执行、存储、导入、导出和更新。只发送分类代码，不上传提示词、API Key、源码、项目名称或模型内容。错误缓存、限量、去重与退避重试；上报异常不会改变原操作结果或阻塞桌面程序。

启动检查版本；弹框复用 LynxCodeDocs 样式，直接从 yunji-hub/LynxCode 的 GitHub Releases 下载安装包，失败可打开发布页。

运行配置使用 OPEN_CORE_API_URL / OPEN_CORE_REPORT_TOKEN，或本地忽略文件 electron/report-config.local.json 的 reportToken。生产发布前应配置可访问的服务地址。

验证：node tests/test-telemetry.cjs；node tests/test-update.cjs；node --test tests/*.test.mjs；npm run build。
