# 谷屿更新日志

## v1.4.0 · 反馈、回复与可选统计

- **反馈与建议。** 在「我的」里按功能建议、遇到问题、好用之处或其他分类提交。发送失败会保留在本机，稍后可以重试。
- **查看开发者回复。** 每条反馈都有独立回执，只能在保留回执的设备上查看进度和回复。反馈与收藏账本分开保存。
- **首次打开统计默认关闭。** 你可以在首次说明里自愿勾选。只在完成引导进入首页时发送一次平台、版本和随机去重码，离线时稍后补发。
- **隐私文本更新。** 明确收藏、照片、金额和用户名不会上传。下载量按完整 APK 传输次数汇总，重复下载会重复计数。

<a href="docs/assets/v1.4.0/feedback.png"><img src="docs/assets/v1.4.0/feedback.png" width="24%" alt="反馈与建议"></a> <a href="docs/assets/v1.4.0/reply.png"><img src="docs/assets/v1.4.0/reply.png" width="24%" alt="反馈详情与回复"></a> <a href="docs/assets/v1.4.0/privacy.png"><img src="docs/assets/v1.4.0/privacy.png" width="24%" alt="更新后的隐私政策"></a> <a href="docs/assets/v1.4.0/profile.png"><img src="docs/assets/v1.4.0/profile.png" width="24%" alt="我的页面入口"></a>

按 Android 安装包中的版本号排列。每一版的源码、截图和安装包固定在对应标签。

## v1.3.0 · 角色、预售与应用内更新

[发布页](https://github.com/JCVICTORSUN/GuYu/releases/tag/v1.3.0) · [本版图片](https://github.com/JCVICTORSUN/GuYu/blob/v1.3.0/GALLERY.md) · [本版源码](https://github.com/JCVICTORSUN/GuYu/tree/v1.3.0) · [APK](https://github.com/JCVICTORSUN/GuYu/releases/download/v1.3.0/Guyu-1.3.0-Android.apk) · [SHA-256](https://github.com/JCVICTORSUN/GuYu/releases/download/v1.3.0/SHA256SUMS.txt)

- 按 IP 内的角色筛选，角色支持批量补填、追加和替换。
- 预售支持定金、预计尾款和实际尾款，按实付月份统计。
- 「我的 → 软件更新」可手动检查，Android 版从官网下载安装包，PWA 版使用同源缓存更新。
- 更新日志海报、界面截图和双端使用说明已随本版整理。

## v1.2.3 · 横向切页更轻松，减少斜滑误触

[发布页](https://github.com/JCVICTORSUN/GuYu/releases/tag/v1.2.3) · [本版图片](https://github.com/JCVICTORSUN/GuYu/blob/v1.2.3/GALLERY.md) · [本版源码](https://github.com/JCVICTORSUN/GuYu/tree/v1.2.3) · [APK](https://github.com/JCVICTORSUN/GuYu/releases/download/v1.2.3/Guyu-1.2.3-Android.apk) · [SHA-256](https://github.com/JCVICTORSUN/GuYu/releases/download/v1.2.3/SHA256SUMS.txt)

- **横向少滑一点就能翻页。** 慢滑距离由屏幕宽度的 23.5% 调至 21.5%，短促横滑的速度要求也略微降低。
- **斜着翻看时更稳。** 起手和松手都会判断方向。手指先横移、随后明显转向上下时，会取消本次翻页。
- 保留原有跟手动画、短拖回弹、系统边缘返回和 IP 长按操作。筛选、编辑或多选时不会切页。

## v1.2.2 · 长按整理 IP，单选改名、多选删除

[发布页](https://github.com/JCVICTORSUN/GuYu/releases/tag/v1.2.2) · [本版图片](https://github.com/JCVICTORSUN/GuYu/blob/v1.2.2/GALLERY.md) · [本版源码](https://github.com/JCVICTORSUN/GuYu/tree/v1.2.2) · [APK](https://github.com/JCVICTORSUN/GuYu/releases/download/v1.2.2/Guyu-1.2.2-Android.apk) · [SHA-256](https://github.com/JCVICTORSUN/GuYu/releases/download/v1.2.2/SHA256SUMS.txt)

- **直接长按。** 在 IP 库长按任意一行，或点右上角「管理」。单选可以重命名、修改别名，轻点一行仍会打开作品详情。
- **多选清理。** 点选多行，或全选当前筛选结果。切换筛选条件时保留勾选，并提示还有多少选中项未显示。
- **保护有关联的 IP。** 删除前列出将移除和会保留的 IP。只删除空 IP，有收藏或回收站记录的作品会保留。
- **误删可以撤销。** 确认后，在出现的提示中立即点「撤销」即可恢复刚删掉的空 IP。

## v1.2.1 · 闲鱼成交手续费自动估算

[发布页](https://github.com/JCVICTORSUN/GuYu/releases/tag/v1.2.1) · [本版图片](https://github.com/JCVICTORSUN/GuYu/blob/v1.2.1/GALLERY.md) · [本版源码](https://github.com/JCVICTORSUN/GuYu/tree/v1.2.1) · [APK](https://github.com/JCVICTORSUN/GuYu/releases/download/v1.2.1/Guyu-1.2.1-Android.apk) · [SHA-256](https://github.com/JCVICTORSUN/GuYu/releases/download/v1.2.1/SHA256SUMS.txt)

- **按成交总价自动预填。** 在闲鱼记录售出时，以商品成交总价的 0.6% 估算手续费，按分取整。成交 ¥100 时预填 ¥0.60。
- **邮费单独算。** 包邮、另收邮费和自提都使用同一个手续费基数。另收的邮费不计入估算基数。
- **可按账单修正。** 手动填费后，修改成交价会保留手填值。点「恢复自动」可重新估算。已有成交保留原手续费，其他平台继续手填。
- **显示参考值。** 费率提示列出个人卖家 0.6% 和鱼小铺 1.6%。这是应用内的估算参考，请以实际账单为准。

## v1.2.0 · 复数均价、多平台挂单与分批出谷

[发布页](https://github.com/JCVICTORSUN/GuYu/releases/tag/v1.2.0) · [本版图片](https://github.com/JCVICTORSUN/GuYu/blob/v1.2.0/GALLERY.md) · [本版源码](https://github.com/JCVICTORSUN/GuYu/tree/v1.2.0) · [APK](https://github.com/JCVICTORSUN/GuYu/releases/download/v1.2.0/Guyu-1.2.0-Android.apk) · [SHA-256](https://github.com/JCVICTORSUN/GuYu/releases/download/v1.2.0/SHA256SUMS.txt)

- **同款买多件。** 数量默认 1，支持加减和直接输入。填这批的总价，自动显示每件均价，购买统计只累计一次总价。
- **分别记挂单。** 在谷子详情进入「出谷管理」，可为闲鱼、QQ 群等平台单独设置件数、单件标价、邮费方式和费用。挂单共用库存。
- **分批记成交。** 可从挂单标记售出，也可以直接登记。按成交件数扣减库存，根据成交总价、另收邮费、寄件费和手填手续费计算实收。
- **分开看买入和卖出。** 「我的 → 出谷管理」展示待卖、已售、可出谷。出谷实收按成交日期统计，购买花费按下单日期统计。出谷明细可另导出 CSV。
- **换上实物示例。** 首次引导和示例收藏改用 3 个 IP 的 9 件实物图，保留对应的品名、谷价和下单日期。

## v1.1.1 · 左右滑动切页与轻量动效

[发布页](https://github.com/JCVICTORSUN/GuYu/releases/tag/v1.1.1) · [本版图片](https://github.com/JCVICTORSUN/GuYu/blob/v1.1.1/GALLERY.md) · [本版源码](https://github.com/JCVICTORSUN/GuYu/tree/v1.1.1) · [APK](https://github.com/JCVICTORSUN/GuYu/releases/download/v1.1.1/Guyu-1.1.1-Android.apk) · [SHA-256](https://github.com/JCVICTORSUN/GuYu/releases/download/v1.1.1/SHA256SUMS.txt)

- **主页面跟手滑动。** 向左依次经过首页、IP 库、统计、我的，向右返回。轻拖可以取消，快速滑动能切页。
- **保留当前浏览位置。** 切页后再回来可以接着看。纵向滚动、横向筛选条和编辑表单等操作各自处理手势。
- **对话框与页面过渡更轻。** 详情、底部弹层和提示采用不同的缓动曲线。系统关闭动画或要求减少动态效果时会相应收敛。

[▶ 查看 12.9 秒滑动演示（MP4）](https://github.com/JCVICTORSUN/GuYu/releases/download/v1.1.1/Guyu-1.1.1-Motion.mp4)

## v1.1 · 首次公开发布 · 从空白收藏开始

[发布页](https://github.com/JCVICTORSUN/GuYu/releases/tag/v1.1) · [本版图片](https://github.com/JCVICTORSUN/GuYu/blob/v1.1/GALLERY.md) · [本版源码](https://github.com/JCVICTORSUN/GuYu/tree/v1.1) · [APK](https://github.com/JCVICTORSUN/GuYu/releases/download/v1.1/Guyu-1.1-Android.apk) · [SHA-256](https://github.com/JCVICTORSUN/GuYu/releases/download/v1.1/SHA256SUMS.txt)

- **每个人都有独立的空白账本。** 首次打开设置本机用户名，首页和 IP 库从零开始。增加隐私说明、用户协议和三步引导。
- **先看示例再上手。** 首页的「看示例」打开只读收藏。示例包含 3 个作品、9 件虚构谷子，使用当时版本的 AI 配图，退出后不会写进自己的账本。
- **统一必填信息。** 新增时填写 IP、谷子名称、谷价、下单日期和到货状态。角色、图片、购买渠道、群名和备注按需填写。
- **精简购买渠道和状态。** 预设 QQ 群、乐酷淘、闲鱼、线下和微信群，支持自定义。选择 QQ 群才出现群名、群号或昵称输入框，不预填个人联系人。

首个公开版在安装包中标作 `1.1`。这里沿用该版本号。

## v1.0.0 · 个人收藏手账 · 空账本归档版

[发布页](https://github.com/JCVICTORSUN/GuYu/releases/tag/v1.0.0) · [本版图片](https://github.com/JCVICTORSUN/GuYu/blob/v1.0.0/GALLERY.md) · [本版源码](https://github.com/JCVICTORSUN/GuYu/tree/v1.0.0) · [APK](https://github.com/JCVICTORSUN/GuYu/releases/download/v1.0.0/Guyu-1.0.0-Archive-Android.apk) · [SHA-256](https://github.com/JCVICTORSUN/GuYu/releases/download/v1.0.0/SHA256SUMS.txt)

- **随手记一笔。** 从相册选图，搜索或新建作品，记录角色、谷价、渠道、下单日期、到货状态和备注。名称、价格或日期可以之后补。
- **待到货集中看。** 首页可以切换卡片和列表，按日期、价格、IP、状态或购买渠道筛选排序，也能多选确认收货。
- **按作品和时间看花费。** 汇总人民币谷价，按年、月、IP 或渠道查看明细。历史合购在同一次统计里只算一次。
- **在本机管理记录。** 支持星标、隐藏金额、回收站、桌面快捷方式、带图片的 ZIP 备份与恢复，以及 CSV 明细导出。

**归档说明**　原来的 1.0.0 是个人版。这里提供空账本重制包，使用独立包名 `com.jcvictor.guyu.archive`。截图用当时的界面和虚构记录重现，原始安装包与私人收藏未公开。
