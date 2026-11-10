---
name: walle-defect
description: 「瓦力缺陷管理技能」，支持缺陷智能查询和缺陷详情查看。通过 MCP 工具调用瓦力 OpenAPI。触发场景：「今天产了多少Bug」「我的Bug列表」「Bug修复情况」「待处理Bug」「今日缺陷」「我的待处理缺陷」「查看缺陷详情」
---

# Walle Defect 缺陷管理技能

MCP 调用脚本详见：`references/api.md`
字段枚举详见：`references/fields.md`

---

## 执行流程（每次调用）

1. 引用 `references/api.md` → `Invoke-WalleMcp` 脚本，传入对应工具名和参数
2. 获得结构化输出（前缀标签格式）
3. **按下方展示模板渲染（⚠️ 必须执行，不得省略，不得直接输出原始数据）**

---

## 功能一：Bug 智能查询

**触发词**：「今天产了多少Bug」「我的Bug列表」「Bug修复情况」「待处理Bug」「今日缺陷」「今日Bug」「我的待处理缺陷」「我的缺陷统计」「我创建的缺陷」

**调用**：`search_defects`（MCP 工具），支持多种查询类型

### 查询类型映射

| queryType | 名称 | 适用场景 |
|-----------|------|---------|
| `Custom` | 自定义查询 | 按时间/状态/标题等条件精确筛选 |
| `MyRelatedUnfinished` | 我相关的未完结缺陷 | 默认跟踪我未完成的缺陷 |
| `MyCreated` | 我创建的缺陷 | 查看我提交的所有缺陷 |
| `MyPending` | 待我处理的缺陷 | 查看我待办的缺陷 |
| `ByIssue` | 需求下的缺陷 | 查看某个需求关联的所有缺陷（需传 issueId） |

> ⚠️ **人员查询限制**：`search_defects` 仅支持查询**当前登录用户**自己的缺陷（通过 Token 鉴权）。**不支持按其他人员姓名/工号筛选**（如「崔亚丽的Bug」）。如需查看他人缺陷，只能通过 `ByIssue` 查看需求下的所有缺陷。

### 参数说明

| 参数 | 类型 | 说明 |
|------|------|------|
| `queryType` | string | 查询类型，见上方映射表 |
| `pageIndex` | int | 页码，默认 1 |
| `pageSize` | int | 每页大小，最大 100 |
| `startTime` | string | 创建时间开始（`yyyy-MM-dd HH:mm:ss`） |
| `endTime` | string | 创建时间结束（`yyyy-MM-dd HH:mm:ss`） |
| `statusList` | int[] | 状态筛选（101=待解决, 102=处理中, 103=待验证, 104=已解决, 105=已关闭, 106=已拒绝, 107=已挂起, 108=已解决待验证, 117=延期待验证） |
| `isFinished` | int | `0`=全部, `1`=未完结, `2`=已完结 |
| `title` | string | 缺陷标题关键字搜索 |
| `bugIds` | string[] | 按缺陷ID列表精确查询 |
| `issueId` | int | 需求ID（仅 `ByIssue` 类型使用） |

### 执行流程

#### Step 1：解析用户意图和时间范围

| 用户输入 | queryType | 时间范围 |
|---------|-----------|---------|
| 「今天产了多少Bug」/「今天的Bug」/「今日缺陷」/「今日Bug」 | `Custom` | 当天 00:00 ~ 23:59 |
| 「本周Bug」/「这周缺陷」 | `Custom` | 周一 00:00 ~ 当前 |
| 「本月Bug」 | `Custom` | 月初 00:00 ~ 当前 |
| 「我的Bug列表」/「我的缺陷」 | `MyRelatedUnfinished` | 无需时间 |
| 「我的待处理缺陷」/「待处理Bug」 | `MyPending` | 无需时间 |
| 「我创建的缺陷」 | `MyCreated` | 无需时间 |
| 「Bug修复情况」 | `Custom` | 根据上下文推断，默认本周 |
| 「需求#xxx下的缺陷」/「查看需求xxx」 | `ByIssue` | 无需时间，需提取需求ID |
| 「XX的Bug」/「XX的缺陷」 | - | ❌ **不支持**，提示用户只能查自己的缺陷或通过需求ID查询 |
| 无明确时间词 | `Custom` | 默认今天 |

#### Step 2：调用 MCP 工具

根据 Step 1 确定的参数调用 `search_defects`：

```powershell
# 示例：今天全部缺陷
Invoke-WalleMcp -ToolName "search_defects" -Arguments @{
    param = @{
        queryType = "Custom"
        startTime = "2026-04-07 00:00:00"
        endTime = "2026-04-07 23:59:59"
        pageIndex = 1
        pageSize = 100
    }
}
```

#### Step 3：数据聚合分析（⚠️ AI 层计算，不依赖脚本）

| 统计维度 | 计算方式 |
|---------|---------|
| 新增总数 | `totalCount` |
| 待处理 | `status ∈ {101}` 计数 |
| 处理中 | `status ∈ {102}` 计数 |
| 已解决/已关闭 | `status ∈ {104,105,109}` 计数 |
| 待验证 | `status ∈ {103,108}` 计数 |
| 修复率 | 已解决 / 总数 × 100% |
| 重开缺陷 | `openTimes > 0` 的缺陷 |

#### Step 4：超时预警检测（⚠️ 强制执行）

对**线上缺陷**（`onlineOffline=1`）的**未完结**（`isFinish=false`）缺陷，按严重程度检查超时：

| 严重程度 | 超时阈值 | 计算方式 |
|---------|---------|---------|
| 🆘 致命（1） | **1 天** | `当前时间 - createTime > 1天` 且 `defectRepairDate` 为空 |
| 🔴 严重（2） | **1 天** | `当前时间 - createTime > 1天` 且 `defectRepairDate` 为空 |
| 🟡 一般（3） | **7 天** | `当前时间 - createTime > 7天` 且 `defectRepairDate` 为空 |
| 🟢 提示（4） | **7 天** | `当前时间 - createTime > 7天` 且 `defectRepairDate` 为空 |

> ⚠️ 超过阈值的线上缺陷必须在展示中标记为 **🚨 超时预警**，并计算超时天数。

### 统计展示模板

```
══════════════════════════════════════════════
📊 Bug 跟踪报告 (<时间范围>)
══════════════════════════════════════════════

📈 总览
 新增: <总数> | 已解决: <已解决数> | 待处理: <待处理数> | 修复率: <修复率>%

🆘🔴 致命/严重 (未完结)
 ┌──────────────────────────────────────────┐
 │ <severityEmoji> <bugId> <标题>
 │ 严重程度: <bugSeverityTxt> | 状态: <statusTxt> | 类型: <onlineOfflineTxt>
 │ 创建: <createTime> | 处理人: <operateUser>
 └──────────────────────────────────────────┘
 (共 <N> 个)

🟡 一般 (未完结)
 · <severityEmoji> <bugId> <标题> - <statusTxt> - 处理人: <operateUser>
 (共 <N> 个)

🟢🔵 提示/建议 (未完结)
 · <severityEmoji> <bugId> <标题> - <statusTxt>
 (共 <N> 个)

✅ 已完结
 · <severityEmoji> <bugId> <标题> - <statusTxt>
 (共 <N> 个)

⚠️ 重开缺陷 (重开 > 0 次)
 · <bugId> <标题> - 已重开 <openTimes> 次
 (共 <N> 个)

🚨 超时预警 (线上缺陷未修复)
 ┌──────────────────────────────────────────┐
 │ <severityEmoji> <bugId> <标题> ⏰已超时 <超时天数> 天
 │ 严重程度: <bugSeverityTxt> | 类型: 线上 | 状态: <statusTxt>
 │ 创建: <createTime> | 处理人: <operateUser>
 │ ⚠️ 阈值: 致命/严重 > 1天, 一般/提示 > 7天
 └──────────────────────────────────────────┘
 (共 <N> 个)

💡 智能建议
 1. <如有超时预警，优先提醒处理超时缺陷>
 2. <如有致命/严重未完结，建议优先处理>
 3. <如有重开缺陷，提醒关注质量>
 4. <修复率趋势建议>
```

> **规则**：当某个分组为空时，**直接跳过不显示**（不要输出标题和「暂无」），只展示有数据的分组。超时预警同理，无超时则不显示。

### PowerShell 输出脚本

```powershell
function Get-StatusEmoji($s) {
    switch ($s) { 101 { "🔴" } 102 { "🟡" } 103 { "🟠" } 104 { "🟢" } 105 { "⚪" } 106 { "⚫" } 107 { "⏸️" } 108 { "⚪" } 109 { "✅" } 117 { "🔵" } default { "⚪" } }
}
function Get-SevEmoji($s) {
    switch ($s) { 1 { "🆘" } 2 { "🔴" } 3 { "🟡" } 4 { "🟢" } 5 { "🔵" } default { "⚪" } }
}

$result = Invoke-WalleMcp -ToolName "search_defects" -Arguments @{
    param = @{
        queryType = "<Step1确定的类型>"
        startTime = "<开始时间>"
        endTime = "<结束时间>"
        pageIndex = 1
        pageSize = 100
    }
}

Write-Output "TOTAL:$($result.totalCount)"
foreach ($d in $result.data) {
    $staE = Get-StatusEmoji $d.status
    $sevE = Get-SevEmoji $d.bugSeverity
    Write-Output "BUGID:$($d.bugId)"
    Write-Output "TITLE:$($d.title)"
    Write-Output "STATUS:$($d.status)"
    Write-Output "STATUS_EMOJI:$staE"
    Write-Output "STATUS_TXT:$($d.statusTxt)"
    Write-Output "SEV:$($d.bugSeverity)"
    Write-Output "SEV_EMOJI:$sevE"
    Write-Output "SEV_TXT:$($d.bugSeverityTxt)"
    Write-Output "OPEN_TIMES:$($d.openTimes)"
    Write-Output "OPERATE_USER:$($d.operateUser)"
    Write-Output "DEVELOPERS:$($d.developers)"
    Write-Output "CREATE_USER:$($d.createUser)"
    Write-Output "CREATE_TIME:$($d.createTime)"
    Write-Output "FINISH_DATE:$($d.finishDate)"
    Write-Output "DEFECT_REPAIR_DATE:$($d.defectRepairDate)"
    Write-Output "IS_FINISH:$($d.isFinish)"
    Write-Output "ONLINE_OFFLINE:$($d.onlineOffline)"
    Write-Output "APP_NAME:$($d.appName)"
    Write-Output "BUG_REASON:$($d.bugReasonTxt)"
    Write-Output "DETAIL_URL:$($d.detailUrl)"
    Write-Output "---"
}
```

> ⚠️ `ONLINE_OFFLINE`: `1`=线上, `2`=线下。AI 聚合时需据此判断超时预警（仅线上缺陷参与超时计算）。
> ⚠️ 若 `totalCount > pageSize`，需分页查询（递增 `pageIndex`）直到取完所有数据。
> ⚠️ 脚本仅输出前缀标签数据，**统计聚合、超时预警检测和智能建议由 AI 根据输出数据自行计算并按模板渲染**。

---

## 功能二：查看缺陷详情

**触发词**：「缺陷详情」「查看缺陷 #xxx」「缺陷 #xxx」

**调用**：`get_defect_detail`，参数 `{ bugId: "<id>" }`

### 详情展示模板

```
┌──────────────────────────────────────────────────────────────┐
│ 🆔 缺陷ID | <bugId>                                           │
│ 📝 标题 | <title>                                             │
├──────────────────────────────────────────────────────────────┤
│ 🔴 严重程度 | <severityEmoji> <bugSeverityTxt>
│ 📊 状态 | <statusEmoji> <statusTxt>
│ 🔄 重开次数 | <openTimes> 次
├──────────────────────────────────────────────────────────────┤
│ 👤 当前处理人 | <operateUser>
│ ✍️ 创建人员 | <createUser>
│ 👨‍💻 归属开发 | <developers>
│ 👩‍💻 归属测试 | <testers>
│ 🏗️ 缺陷归属-开发 | <bugDevManagers>
├──────────────────────────────────────────────────────────────┤
│ 🕐 创建时间 | <createTime>
│ 🔧 修复时间 | <defectRepairDate>
│ ✅ 完结时间 | <finishDate>
├──────────────────────────────────────────────────────────────┤
│ 📦 应用 | <appName>
│ 🧪 测试类型 | <testTypeTxt>
│ 📍 缺陷类型 | <onlineOfflineTxt>
│ ❓ 缺陷原因 | <bugReasonTxt>
├──────────────────────────────────────────────────────────────┤
│ 🔗 详情链接 | 点击查看
│ 🔗 处理链接 | 点击处理
└──────────────────────────────────────────────────────────────┘

💡 <处理建议>
```

---

## Emoji 参考（直接查表使用）

**状态 emoji**：

| status | emoji | statusTxt |
|--------|-------|-----------|
| 101 | 🔴 | 待解决 |
| 102 | 🟡 | 处理中 |
| 103 | 🟠 | 待验证 |
| 104 | 🟢 | 已解决 |
| 105 | ⚪ | 已关闭 |
| 106 | ⚫ | 已拒绝 |
| 107 | ⏸️ | 已挂起 |
| 108 | ⚪ | 已解决待验证 |
| 109 | ✅ | 验证通过 |
| 117 | 🔵 | 延期待验证 |

**严重程度 emoji**：

| bugSeverity | emoji | bugSeverityTxt |
|------------|-------|----------------|
| 1 | 🆘 | 致命 |
| 2 | 🔴 | 严重 |
| 3 | 🟡 | 一般 |
| 4 | 🟢 | 提示 |
| 5 | 🔵 | 建议 |

**缺陷类型**：`1 → 线上`，`2 → 线下`
**缺陷原因**：见 `references/fields.md`
**测试类型**：`1 → 功能测试`，`2 → DSF接口测试`，`3 → HTTP/HTTPS接口测试`

---

## ⚠️ 重要规则

- **UTF-8 编码**：`references/api.md` 中的脚本已强制使用 `[System.Text.Encoding]::UTF8` 发送请求和解析响应，**不得省略**，确保中文（如姓名）正确解码为 UTF-8 字节（`E6-9B-B9` = 曹，`E9-9D-99` = 静）
- **展示模板必须执行**，不得跳过，不得直接输出原始结构化数据
- 空字符串字段显示为 `-`
- 底部处理建议：
  - 待解决/处理中 → 「请尽快处理哦！」
  - 已解决/已关闭 → 「继续保持！」
  - 已解决待验证 → 「请及时验证！」
  - 延期待验证 → 「缺陷处于延期待验证状态，请确认后续处理计划」
- 人员字段取值优先级：处理人 → `operateUser`；开发 → `bugDevManagers`（或 `developers`）；测试 → `bugTestManager`（或 `testers`）
