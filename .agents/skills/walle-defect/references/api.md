# MCP 接口规范

## 服务配置

| 配置项 | 值 |
|--------|-----|
| **MCP 地址** | `POST http://walle.17usoft.com/open/mcp` |
| **鉴权** | `Authorization: <WALLE_TOKEN>`（从环境变量读取） |
| **Token 获取** | http://walle.fly.17usoft.com/manage/#/personalize/usersettings/apikey |
| **Content-Type** | `application/json; charset=utf-8` |
| **Accept** | `application/json, text/event-stream` |

> ⚠️ Accept 必须包含 `text/event-stream`，否则返回 HTTP 406。
> ⚠️ Windows 环境下请求体须转 UTF-8 字节（`[System.Text.Encoding]::UTF8.GetBytes`），避免 GBK 编码导致中文乱码。

---

## 请求格式

所有请求统一格式：

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "<工具名>",
    "arguments": {}
  }
}
```

---

## 响应格式

MCP 接口返回 **SSE** 格式：

```
event: message
data: {"result":{"content":[{"type":"text","text":"{\"totalCount\":1,\"data\":[...]}"}]},"id":1,"jsonrpc":"2.0"}
```

中文字符（如 `曹静`）在 `text` 字段内以 `\uXXXX` 形式编码（双重转义）。

---

## 统一调用脚本

```powershell
function Invoke-WalleMcp {
    param(
        [string]$ToolName,
        [hashtable]$Arguments = @{}
    )

    $headers = @{
        "Authorization" = $env:WALLE_TOKEN
        "Content-Type" = "application/json; charset=utf-8"
        "Accept" = "application/json, text/event-stream"
    }

    $body = @{
        jsonrpc = "2.0"
        id = 1
        method = "tools/call"
        params = @{
            name = $ToolName
            arguments = $Arguments
        }
    } | ConvertTo-Json -Depth 10

    # 请求体转 UTF-8 字节，避免 Windows 默认 GBK 编码
    $bodyBytes = [System.Text.Encoding]::UTF8.GetBytes($body)

    $response = Invoke-WebRequest -Uri "http://walle.17usoft.com/open/mcp" `
        -Method Post -Headers $headers -Body $bodyBytes -TimeoutSec 30

    # 解析 SSE data 行
    if ($response.Content -notmatch 'data:\s*(\{.+?\})\s*$') {
        throw "无法解析SSE响应格式"
    }

    # 第一次 ConvertFrom-Json（外层），\uXXXX 自动解码
    $outer = $Matches[1] | ConvertFrom-Json

    if ($outer.result.PSObject.Properties.Name -contains "isError" -and $outer.result.isError) {
        throw "MCP Error: $($outer.result.content[0].text)"
    }

    # 第二次 ConvertFrom-Json（内层）
    return $outer.result.content[0].text | ConvertFrom-Json
}
```

## 错误处理

| 情况 | 处理方式 |
|------|---------|
| `WALLE_TOKEN` 未配置 | 提示配置，附 Token 链接 |
| MCP 调用失败（HTTP 406） | 检查 Accept header 是否包含 `text/event-stream` |
| MCP 调用失败（超时/网络） | 展示错误，提示重试 |
| 数据为空（totalCount=0） | 输出「暂无缺陷数据」 |
| 响应 isError=true | 输出错误消息 |
