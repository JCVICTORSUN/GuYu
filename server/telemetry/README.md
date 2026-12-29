# 谷屿匿名统计与反馈服务

这是一个独立的 Node.js 服务。它只接收以下内容

- `download`、`first_open`、`session_start`、`session_end` 事件
- 应用版本、平台、随机会话标识摘要、服务端接收时间和前台时长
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

公开接口是 `/api/guyu/v1/first-open`、`/api/guyu/v1/download`、`/api/guyu/v1/metric`、`/api/guyu/v1/feedback`、`/api/guyu/v1/status` 和 `/api/guyu/v1/erase`。管理端地址为 `/admin/`，需要 `Authorization: Bearer <GUYU_ADMIN_TOKEN>`。统计和反馈保存在 `data/events.jsonl`、`data/feedback.jsonl`、`data/deletions.jsonl`，部署前请做好服务器备份。

## 会话口径

公开 Android 和 PWA 从 1.4.1 起使用毫秒时长。请在客户端升级前更新接收端。


新版计时客户端向 `/api/guyu/v1/metric` 发送 `kind`、单次随机 `id`、`platform`、`version`、非负整数 `durationMs`。开始为 0，结束为本次前台经过的毫秒数。服务以平台、版本渠道、随机标识摘要和开始或结束类型去重，重试不会加倍。`android_personal` 归入 Android，同时作为 `personalStats` 子集显示，禁止再叠加。

`totalSessionMs` 为收到的去重结束记录累加值，`totalSessionSeconds` 将该值换算为秒。`avgSessionSeconds` 用总毫秒数除以已结束次数，展示时保留到毫秒。没有结束的会话不计入分母。断网、异常关闭和系统强制停止可能影响送达。平台和渠道以客户端自报为准。

旧 `duration` 字段以秒为单位，后台保留原值。旧公开版（截至 1.4.0）在客户端按 30 秒向下取整，单次最多 3600 秒。已舍去的时间无法恢复。旧版开始和结束收件间隔仅在同一个 30 秒区间内时作单独参考，排除封顶、异常或配对失败的记录。它受网络延迟影响，不写回旧日志，也不加入总时长。

`platformStats.android` 和 `platformStats.pwa` 分列首次打开、会话开始、会话结束、时长及最近会话。PWA 包括主屏幕入口和浏览器等所有网页端。`byPlatform` 和 `byVersion` 保持原有的事件数口径。下载事件、首次打开标识和会话均不能直接换算成独立用户人数。
