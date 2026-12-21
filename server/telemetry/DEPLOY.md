# 谷屿统计与反馈服务部署包

本服务应与 guyu.jcvictor.com 同源反向代理，路径为 `/api/guyu/v1/` 和 `/admin/`。它不保存账本、照片、金额或用户名。

设置 `GUYU_DATA_DIR`、至少 32 个字符的 `GUYU_ADMIN_TOKEN` 和本机回环端口 `PORT`。例如

    mkdir -p /opt/guyu-telemetry/data
    export GUYU_DATA_DIR=/opt/guyu-telemetry/data
    export GUYU_ADMIN_TOKEN='请改成随机长令牌'
    export PORT=8787
    node server.js

将 OpenResty 的 `/api/guyu/` 和 `/admin/` 代理到 `127.0.0.1:8787`。管理端使用 HTTPS 访问 `/admin/`，令牌只在管理端输入，不写入网页文件或仓库。

发布前请先备份现有站点配置和数据目录。验证 first-open、feedback、status 和 admin summary 后再切换。撤回时移除这两条代理规则即可，静态 PWA 和 APK 下载不会被删除。
