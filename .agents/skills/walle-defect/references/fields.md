# 返回字段说明

## 基础字段

| 字段 | 类型 | 说明 |
|------|------|------|
| `bugId` | string | 缺陷系统BugId |
| `title` | string | 缺陷标题 |
| `issueId` | string | 关联需求Id |
| `openTimes` | int | 重复打开次数 |
| `isFinish` | bool | 是否完结 |
| `url` | string | 处理链接 |
| `detailUrl` | string | 详情页链接 |

---

## 人员字段

| 字段 | 说明 |
|------|------|
| `operateUser` | 当前处理人（姓名+工号） |
| `createUser` | 创建人员（姓名+工号） |
| `developers` | 开发人员（姓名+工号，可能多人逗号拼接） |
| `testers` | 测试人员（姓名+工号，可能多人逗号拼接） |
| `bugDevManager` | 缺陷归属人-开发 |
| `bugTestManager` | 缺陷归属人-测试 |
| `bugProManager` | 缺陷归属人-产品 |
| `bugDevManagers` | 缺陷归属-开发（姓名+工号） |
| `dev` | 开发人员（纯姓名，无工号） |
| `test` | 测试人员（纯姓名，无工号） |

### 人员字段取值优先级

| 角色 | 推荐字段 | 备选 |
|------|---------|------|
| 当前处理人 | `operateUser` | - |
| 归属开发 | `bugDevManagers` | `developers` |
| 归属测试 | `bugTestManager` | `testers` |
| 创建人员 | `createUser` | - |

> ⚠️ `developers` 和 `testers` 可能是多人逗号拼接，直接显示原值，不拆分。

---

## 枚举字段

### 严重程度（bugSeverity / bugSeverityTxt）

| bugSeverity | bugSeverityTxt | emoji |
|-------------|----------------|-------|
| 1 | 致命 | 🆘 |
| 2 | 严重 | 🔴 |
| 3 | 一般 | 🟡 |
| 4 | 提示 | 🟢 |
| 5 | 建议 | 🔵 |

### 状态（status / statusTxt）

| status | statusTxt | emoji |
|--------|-----------|-------|
| 101 | 待解决 | 🔴 |
| 102 | 处理中 | 🟡 |
| 103 | 待验证 | 🟠 |
| 104 | 已解决 | 🟢 |
| 105 | 已关闭 | ⚪ |
| 106 | 已拒绝 | ⚫ |
| 107 | 已挂起 | ⏸️ |
| 108 | 已解决待验证 | ⚪ |
| 109 | 验证通过 | ✅ |
| 117 | 延期待验证 | 🔵 |

### 缺陷类型（onlineOffline）

| onlineOffline | 说明 |
|---------------|------|
| 1 | 线上缺陷 |
| 2 | 线下缺陷 |

### 缺陷原因（bugReason）

| bugReason | 说明 |
|-----------|------|
| 1 | 实现与需求文档不符 |
| 2 | 需求缺陷 |
| 3 | 功能缺陷 |
| 4 | 环境问题 |
| 9 | 其他 |

### 测试类型（testType）

| testType | 说明 |
|----------|------|
| 1 | 功能测试 |
| 2 | DSF接口测试 |
| 3 | HTTP/HTTPS接口测试 |

---

## 缺陷详情子对象（FlightBugReviewBaseVO）

仅 `get_defect_detail` 接口返回的 `data` 对象包含：

| 字段 | 说明 |
|------|------|
| `bugPrecondition` | 前置条件 |
| `bugActionStage` | 执行步骤 |
| `bugHopeResult` | 预期结果 |
| `bugRealResult` | 实际结果 |
| `env` | 运行环境 |

---

## 其他字段

| 字段 | 说明 |
|------|------|
| `createTime` | Bug创建时间，格式 `YYYY-MM-DD HH:mm:ss` |
| `finishDate` | Bug完结时间，空字符串表示未完结 |
| `defectRepairDate` | 缺陷修复时间 |
| `appName` | 应用uk，如 `"travel.walle.openapi"` |
| `testType` | 测试类型代码 |
| `isWalleDefect` | 是否瓦力缺陷 |
| `onlineOffline` | 缺陷类型（1=线上，2=线下） |
| `bugReason` | 缺陷原因代码 |
| `bugReasonTxt` | 缺陷原因文本 |
| `bugInStageTxt` | 缺陷所处阶段 |
| `walleOnlineQuestionId` | 线上问题Id |
| `statusStyle` | 状态样式标识（danger/success/warning 等） |

---

## search_defects 查询参数

### 查询类型（queryType）

> ⚠️ queryType 传**字符串枚举值**，不传数字。

| queryType | 说明 | 适用场景 |
|-----------|------|---------|
| `Custom` | 自定义查询 | 按时间/状态/关键字等组合筛选 |
| `MyRelatedUnfinished` | 我相关的未完结缺陷 | 快速查看自己相关未关闭的缺陷 |
| `MyCreated` | 我创建的缺陷 | 查看自己提的所有缺陷 |
| `MyPending` | 待我处理的缺陷 | 查看分配给我的待处理缺陷 |
| `ByIssue` | 需求下的缺陷 | 查看某个需求关联的所有缺陷（需传 issueId） |

### 筛选参数

| 参数 | 类型 | 说明 |
|------|------|------|
| `startTime` | string | 创建时间-开始，格式 `YYYY-MM-DD HH:mm:ss` |
| `endTime` | string | 创建时间-结束，格式 `YYYY-MM-DD HH:mm:ss` |
| `statusList` | int[] | 状态列表，如 `[101, 102]` |
| `isFinished` | int | 完结状态：`0`=全部，`1`=未完结，`2`=已完结 |
| `title` | string | 标题关键字模糊搜索 |
| `bugIds` | string[] | 指定缺陷ID列表 |
| `issueId` | int | 需求ID（queryType=ByIssue 时必填） |
| `pageIndex` | int | 页码，默认 1 |
| `pageSize` | int | 每页大小，最大 100，默认 10 |

> ⚠️ **人员筛选限制**：`search_defects` 通过 Token 鉴权，只能查询**当前登录用户**的缺陷数据。不支持传入其他人员姓名/工号进行筛选（`operateUser`、`developer` 等参数即使传入也会被忽略，仍返回当前用户的数据）。
