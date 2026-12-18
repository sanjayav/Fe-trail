# Simplified Chinese UI style guide (zh-CN)

Fe Trail's Chinese must read like native Chinese enterprise software (飞书, 钉钉, 阿里云, 腾讯云, 用友), **not translated English**. Chinese steel-mill staff should feel the product was built in China.

Every string in `messages/zh-CN/*.json` follows this guide.

## 1. Principles

- **Write it fresh.** Ask "how would a Chinese product manager write this screen?", not "what does the English say?". Restructure the sentence; drop words English needs and Chinese doesn't.
- **Be short and direct.** Chinese UI copy is noticeably shorter than English, so cut filler:

  | English-ish ✗                | Native ✓       |
  | ---------------------------- | -------------- |
  | 您可以在这里查看您的所有护照 | 查看全部护照   |
  | 点击这里来创建一个新的产品   | 新建产品       |
  | 这个操作将会永久删除该项目   | 删除后不可恢复 |

- **Use few pronouns.** Leave out 您的 / 我们的 unless needed. Use 您 (never 你) in messages that address the user directly, and only where it reads naturally.
- **Avoid long 的 chains.** For example, write 供应商提交记录, not 供应商的数据的提交的记录.
- **Keep the tone professional, calm and precise.** Use no slang, no exclamation marks in system copy, and no internet-style cuteness.

## 2. Punctuation and spacing (follows Ant Design / Alibaba copy conventions)

- **Inside Chinese text, use full-width punctuation:** ，。：；？！（）“”、
- **Never put a full stop on** buttons, tabs, menu items, titles, labels, table headers, badges or short toasts. Only multi-sentence descriptions may end with 。
- **Put one half-width space between Chinese and Latin letters or digits:** 共 3 个产品, 已发布 2 份护照, 欧盟 CBAM 申报. There is no space before full-width punctuation.
- **Units:** 吨 or t. Emission intensity is tCO₂e/t (keep it in technical tables) or 吨二氧化碳当量/吨 in prose.
- **Numbers** use thousands separators: 12,480 吨.
- **Dates:** 2026年12月18日, and 12月18日 14:30 for short forms. Never use English month names.
- **Use “” for quotes,** not ''.

## 3. Component patterns

| Component        | Pattern                                   | Examples                                                        |
| ---------------- | ----------------------------------------- | --------------------------------------------------------------- |
| Buttons          | Verb, 2–4 characters (object optional)    | 保存, 取消, 新建护照, 邀请成员, 提交审核, 发布, 导出            |
| Page title       | Noun phrase                               | 数字护照, 供应商管理, 成员与权限                                |
| Page description | One short sentence, ends with 。          | 管理产品目录、数据集版本与工艺路线。                            |
| Empty state      | 暂无… plus a next-step action             | 暂无护照 · 新建第一份护照                                       |
| Success toast    | 已 + verb                                 | 已保存, 邀请已发送, 护照已发布                                  |
| Error            | State the problem, then the fix           | 邮箱或密码错误, 文件超过 8 MB，请压缩后重新上传                 |
| Confirm dialog   | Title as a question, plus the consequence | 确认作废该护照？ / 作废后二维码将显示“已作废”，此操作不可撤销。 |
| Form label       | Noun, no colon                            | 企业名称, 统一社会信用代码                                      |
| Placeholder      | 请输入… / 请选择…                         | 请输入炉号                                                      |
| Required error   | 请填写… / 请选择…                         | 请填写企业名称                                                  |
| Counts           | 共 N 条 / N 个 / N 份                     | 共 4 份护照                                                     |

## 4. Glossary (use these exact terms)

| English                                       | 中文                                               | Note                                            |
| --------------------------------------------- | -------------------------------------------------- | ----------------------------------------------- |
| Digital product passport                      | 数字产品护照 (short: 数字护照, or 护照 in context) | Measure word: 份 (never 本). Never 产品数字护照 |
| Dashboard / Home                              | 工作台                                             | Standard in Chinese SaaS. Avoid 主页 / 仪表板   |
| Workspace                                     | 工作空间                                           |                                                 |
| Sandbox / demo workspace                      | 体验空间                                           |                                                 |
| Sample data                                   | 示例数据                                           |                                                 |
| Organisation (customer company)               | 企业                                               | 组织 only in the RBAC context                   |
| Organisation settings                         | 企业信息                                           |                                                 |
| Team & roles                                  | 成员与权限                                         |                                                 |
| Role / Permission / Scope                     | 角色 / 权限 / 授权范围                             |                                                 |
| Invite                                        | 邀请                                               |                                                 |
| Access request                                | 权限申请                                           |                                                 |
| Access review                                 | 权限复核                                           |                                                 |
| Audit trail                                   | 操作日志                                           | 审计日志 in compliance contexts                 |
| Tenant (admin only)                           | 租户                                               | Never shown to customers                        |
| Product catalogue                             | 产品目录                                           |                                                 |
| Data set version                              | 数据集版本                                         |                                                 |
| Master data                                   | 主数据                                             |                                                 |
| Site / Installation                           | 生产基地 / 设施 (CBAM: 装置)                       |                                                 |
| Supplier / Sub-supplier                       | 供应商 / 二级供应商                                | Tier N → N 级供应商                             |
| Onboarding                                    | 入驻                                               | 供应商入驻                                      |
| Process map / Step                            | 工艺流程图 / 工序                                  |                                                 |
| Step owner                                    | 工序负责人                                         |                                                 |
| Data request / task                           | 填报任务                                           |                                                 |
| Submit / Review / Accept / Reject             | 提交 / 审核 / 通过 / 驳回                          |                                                 |
| Delegate                                      | 转派                                               |                                                 |
| Data registry                                 | 数据台账                                           | Very natural in Chinese industry                |
| Lineage                                       | 数据溯源                                           |                                                 |
| Evidence                                      | 佐证材料                                           |                                                 |
| Heat / Heat number                            | 炉次 / 炉号                                        |                                                 |
| Slab / Coil / Bundle                          | 板坯 / 钢卷 / 捆                                   |                                                 |
| Coil number                                   | 卷号                                               |                                                 |
| Mill test certificate (EN 10204 3.1)          | 质量证明书（质保书）                               |                                                 |
| Chemical composition / Mechanical properties  | 化学成分 / 力学性能                                |                                                 |
| Carbon footprint / PCF                        | 碳足迹 / 产品碳足迹                                |                                                 |
| Carbon performance class                      | 碳绩效等级                                         |                                                 |
| Recycled content                              | 再生料含量                                         |                                                 |
| Pre- / post-consumer scrap                    | 加工废钢 / 社会废钢                                | Industry terms; avoid literal 消费前/后         |
| Embedded emissions (CBAM)                     | 隐含排放                                           |                                                 |
| Direct / Indirect emissions                   | 直接排放 / 间接排放                                |                                                 |
| Precursor                                     | 前体材料                                           |                                                 |
| Default value / Actual value                  | 默认值 / 实际值                                    |                                                 |
| CBAM                                          | 欧盟碳边境调节机制（CBAM）                         | Spell out the first time, then CBAM             |
| Operator communication template               | 运营者数据通报模板                                 |                                                 |
| Verifier / Verification                       | 核查机构 / 第三方核查                              |                                                 |
| Publish / Revise / Suspend / Revoke           | 发布 / 修订 / 停用 / 作废                          |                                                 |
| Signature verification                        | 签名验证                                           |                                                 |
| Issuer                                        | 签发方                                             |                                                 |
| Public / Legitimate interest / Authority view | 公开视图 / 授权方视图 / 监管视图                   |                                                 |
| Free trial / Full platform                    | 免费试用 / 正式版                                  |                                                 |
| Beta                                          | 公测版 (badge: Beta)                               |                                                 |
| Copilot                                       | 智能助手                                           | CBAM 智能助手                                   |
| Explain access                                | 权限诊断                                           | Avoid 权限模拟                                  |
| Delegate a permission / stewardship           | 转授                                               | 转派 is for tasks only                          |
| Delegate a task                               | 转派                                               | Never 委派 / 转交                               |
| Send back / return to draft                   | 退回                                               | Reject = 驳回                                   |
| Approve (access request, passport)            | 审批 / 批准                                        | Data review = 审核; access review = 复核        |
| Revoke a grant (in a review)                  | 收回                                               | Revoke a role/invitation = 撤销                 |
| Input materials                               | 原材料                                             | Not 物料 / 投入物料                             |
| Installation (CBAM)                           | 装置                                               | Not 设施                                        |
| Operator (CBAM)                               | 运营者                                             | ESPR economic operator = 经营者                 |
| ESPR steel delegated act                      | ESPR 钢铁授权法案（草案）                          | Always add 尚未正式通过 / 指示性 where shown    |
| Legitimate-interest tier                      | 授权方 / 授权方视图                                | Avoid 合法利益方                                |
| Lot                                           | 批次                                               | 批号 only for a lot number                      |

## 5. Before and after

| ✗ Literal                                                      | ✓ Native                                    |
| -------------------------------------------------------------- | ------------------------------------------- |
| 下一步 · 完成公司资料                                          | 待办 · 完善企业信息                         |
| 6 个中的 6 个已完成                                            | 已完成 6/6                                  |
| 最近的活动                                                     | 最新动态                                    |
| 欢迎回来，赵建国。这里是您的护照、供应商和数据请求今天的情况。 | 赵建国，下午好 / 护照、供应商与填报任务一览 |
| 您确定要撤销此护照吗？                                         | 确认作废该护照？                            |
| 解锁完整平台                                                   | 升级正式版                                  |
| 请求的完整平台                                                 | 申请正式版                                  |
| 没有找到结果                                                   | 无匹配结果                                  |
