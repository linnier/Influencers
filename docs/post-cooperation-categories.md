# Post 与合作管理方案分类（2.8.38）

两个页面增加「合作方案／权益分类」筛选与分类列，共用已确认合作的方案归类、单独权益及人工分类调整。

- 合作管理按项目／达人去重计数；Post 数据按篇数计数。
- 同一达人在同项目的多个平台、多个 Post 使用同一分类。
- 分类筛选与原有状态、平台、负责人、搜索、日期、投流筛选取交集；切换 Post 分类重置分页。
- 各项目及两个页面分别保留选择；跨项目查看 Post 时，同名方案加项目名称区分。
- 分类资料复用现有工作流缓存与并发请求，首次按需读取。读取期间保留列表，失败显示重试；不会将尚未读取的数据归为单独权益。
- 只读账号可以筛选、翻页、重试读取；编辑权限保持原有规则。
- 本功能仅改变视图，不调整合作权益、费用或券数，不发送邮件。

验证通过：

- `npm run check`
- `node cooperation-category-ui-tests.mjs`
- `node coupon-benefit-ui-tests.mjs`
- `node application-benefits-ui-tests.mjs`
- `node application-benefit-category-tests.mjs`
- `node direct-summary-tests.mjs`
- `git diff --check`

已知原有测试失败：`node paid-post-ui-tests.mjs` 第 33 行的负责人筛选断言期望 1 条，实际 2 条。已在未修改的 `87948befdb30333c4b3283e4eca56826b5218bc3` 上复现相同失败。本次新增专项测试覆盖了分类与投流、负责人等筛选的组合。

此版本在本地完成实现和验证，尚未部署到阿里云。
