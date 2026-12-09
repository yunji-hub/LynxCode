# Unreleased / 未发布

- Fetch provider model catalogs with pagination and deduplication, isolate provider failures, and support refresh plus custom model IDs.
- Improve reference-image reconstruction instructions, preserve concurrent uploads, and pass images to prompt enhancement.
- Support up to three PNG/JPEG/WebP/GIF images, 5MB each and 15MB total. Keep original image data, use OpenAI high detail, and retain default model reasoning for image tasks.
- 自动读取模型目录，支持分页、去重、失败回退、刷新及自定义模型 ID。
- 完善按图还原约束，修复并发上传覆盖，提示词优化同时读取参考图。
- 最多三张 PNG/JPEG/WebP/GIF，单张 5MB、总计 15MB；保留原图数据，OpenAI 使用高清细节，图片任务保留默认推理。

Validation / 验证：39 standalone Node regression tests passed. No full production build, real-key provider validation or screenshot fidelity comparison has been completed for these changes.
39 项独立 Node 回归测试通过；本轮未完成生产构建、真实密钥逐厂商验证或截图还原对比。

These changes describe source behavior. Existing release installers have not been rebuilt and may not contain them.
以上为源码变更；既有 Release 安装包尚未重建，可能不包含这些改动。
