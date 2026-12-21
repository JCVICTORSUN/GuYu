# 谷屿匿名统计与反馈服务

这是一个独立的 Node.js 服务。它只接收以下内容：

- `download`、`first_open`、`feedback_submit` 事件
- 应用版本、平台、随机实例 ID、时间
- 用户主动填写的反馈文字

它不接收用户名、IP 名称、谷子名称、角色、金额、图片、备份、搜索词、通讯录或定位。

## 启动

```powershell
$env:GUYU_ADMIN_TOKEN = "请在服务器环境变量中设置随机长令牌"
$env:GUYU_DATA_DIR = "/opt/guyu-telemetry/data"
$env:PORT = "8787"
node server.js
```

在 1Panel 中用反向代理把 `https://guyu.jcvictor.com/api/` 指向此服务的 `/api/`，把 `/admin/` 指向同一服务。不要把令牌写进公开仓库或网页。建议只允许你自己的管理入口访问 `/admin/`，并使用 HTTPS。

公开接口是 `/api/guyu/v1/first-open`、`/api/guyu/v1/download`、`/api/guyu/v1/feedback`、`/api/guyu/v1/status` 和 `/api/guyu/v1/erase`。管理端地址为 `/admin/`，需要 `Authorization: Bearer <GUYU_ADMIN_TOKEN>`。统计和反馈保存在 `data/events.jsonl`、`data/feedback.jsonl`、`data/deletions.jsonl`，部署前请做好服务器备份。
