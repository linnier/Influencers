# Post 回填审核结果与刷新（2.8.40）

Post 审核完成后，原流程只返回 `ok`，关闭弹窗后依次等待业务资料和审核列表刷新。资料刷新失败或较早发出的列表请求延迟返回时，页面可能继续展示旧的「待审核」记录。

本次变更：

- 审核接口返回已保存的具体回填结果、回填版本、关联 Post 和审核后数据；只在正式 Post 和工作流状态写入完成后返回通过结果。
- 界面收到明确结果立即更新该条状态和待审核计数，显示审核结果。后台刷新失败不撤销已经收到的保存确认。
- 强制刷新使用新的读取序号，较早请求不能覆盖较新的结果；同一回填版本的延迟快照也不能把已确认的通过结果恢复为待审核。
- 达人重新提交会递增回填版本。新版本正常恢复待审核，界面注明「第 N 次提交，请核对最新数据」，不会被旧版本的通过结果遮盖。
- 部分保存、响应丢失仍需核实，不虚报通过，也不允许在结果未知时重复确认。原有保存中恢复流程继续可用。
- 不修改现金、券数或通知规则，不额外发送邮件。

2.8.40 同时包含此前已确认的 2.8.39「合作管理直接录入链接与数据」入口。

验证：

- `node report-review-feedback-tests.mjs`：实际审核接口与界面联合验证；覆盖旧请求晚到、写入后的延迟快照、刷新失败、幂等结果、达人真实重新提交、部分保存恢复、响应丢失与退回。
- `node report-edit-tests.mjs`、`node report-platforms-tests.mjs`、`node lifecycle-tests.mjs`。
- `node report-edit-ui-tests.mjs`、`node report-platforms-ui-tests.mjs`。
- `node review-success-ui-tests.mjs`、`node review-response-ui-tests.mjs`：报名审核流程回归。
- `npm run check`、`git diff --check`。

服务器 SSH 连接此前返回 `Connection refused`；源码推送与实际容器上线须分别核实，不能仅以仓库版本作为上线依据。
