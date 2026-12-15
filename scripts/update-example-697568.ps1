$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$target = 'D:\work\task\desktop\需求助手参考案例-697568'
$utf8 = [Text.UTF8Encoding]::new($false, $true)
$backup = $null
$written = [Collections.Generic.List[string]]::new()
$existing = @{}
$planned = [ordered]@{}

function Get-ExampleText([string]$path) {
    $bytes = [IO.File]::ReadAllBytes($path)
    $value = $utf8.GetString($bytes)
    if ($value.Contains([char]0)) { throw "文件编码不是 UTF-8，请先检查 $path" }
    return $value
}

try {
    if (-not (Test-Path -LiteralPath $target -PathType Container)) { throw "找不到原目录 $target" }
    $folder = Get-Item -LiteralPath $target
    if ($folder.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw '目标是链接，已停止。' }
    $main = Join-Path $target '00-任务说明.md'
    $changes = Join-Path $target '04-需求变更.md'
    $guide = Join-Path $target 'README.md'
    foreach ($file in @($main,$changes,$guide)) {
        if (Test-Path -LiteralPath $file) {
            $item = Get-Item -LiteralPath $file
            if ($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
                throw "无法安全更新 $file"
            }
            $existing[$file] = Get-ExampleText $file
        }
    }
    if (-not $existing.ContainsKey($main)) { throw '未找到原有 00-任务说明.md，已停止，未覆盖其他文件。' }
    $body = $existing[$main]
    $nl = if ($body.Contains("`r`n")) { "`r`n" } else { "`n" }
    if ($body -notmatch '(?m)^#{1,6}[ \t]*代码仓库[ \t]*\r?$') {
        $body = $body.TrimEnd() + $nl + $nl + '#### 代码仓库' + $nl + $nl +
          '待核对。请填写本需求实际 Git 仓库根路径，或在研发工作台手动选择。' + $nl
    }
    if ($body -notmatch '04-需求变更\.md') {
        $note = '- 04-需求变更.md（仅采用已确认且仍生效的规则，冲突项单独列出）'
        $heading = [regex]::Match($body,'(?m)^#{1,6}[ \t]*(最新资料|相关资料)[ \t]*\r?\n')
        if ($heading.Success) {
            $body = $body.Insert($heading.Index+$heading.Length,$nl+$note+$nl)
        } else {
            $body = $body.TrimEnd()+$nl+$nl+'#### 最新资料'+$nl+$nl+$note+$nl
        }
    }
    if ($body -ne $existing[$main]) { $planned[$main] = $body }

    $template = @'
## 变更填写模板（复制后填写，不作为已确认需求）

- 编号与日期：
- 来源及确认人：
- 原规则：
- 新规则：
- 确认状态：待确认 / 已确认 / 已取消 / 已被替代
- 执行状态：待开发 / 开发中 / 待回归 / 已完成
- 影响范围：
- 替代的记录编号：
- 验收与回归用例：
'@
    $log = if ($existing.ContainsKey($changes)) { $existing[$changes] } else { '# 需求变更记录 · 697568' }
    if ($log -notmatch '变更填写模板|变更记录模板|后续追加模板') {
        $planned[$changes] = $log.TrimEnd()+$nl+$nl+($template -replace '\r?\n',$nl)+$nl
    }
    $help = @'
## 697568 · 固定文件维护方式

1. 更新 00-任务说明.md 中的当前目标、范围、验收标准和本次诉求。保留固定文件名。
2. 每次规则变化，在 04-需求变更.md 追加日期、来源、变更内容和状态。不要删除被替代的历史记录。
3. 直接体验时，进入「工作提效 → 需求助手」，手选当前文件夹。核对默认勾选上述两份文件，按需加入原有产品、评审和接口资料。
4. 用「方案分析 → 只读分析 → 混合」生成 Prompt。任务说明用于填表，变更记录提供上下文。对方不能读取本机路径时，选择内嵌正文。
5. 研发工作台自动扫描数字需求目录。正式使用时核对代码仓库与需求资料目录，勿套用其他需求的仓库。桌面示例可直接手选，无需覆盖正式需求。
'@
    $intro = if ($existing.ContainsKey($guide)) { $existing[$guide] } else { '# 需求助手参考案例 · 697568' }
    if ($intro -notmatch '697568 · 固定文件维护方式') {
        $planned[$guide] = $intro.TrimEnd()+$nl+$nl+($help -replace '\r?\n',$nl)+$nl
    }

    if ($planned.Count -eq 0) { Write-Host '已符合维护规则，无需重复更新。' }
    else {
        $backup = Join-Path $folder.Parent.FullName ('697568-backup-'+[Guid]::NewGuid().ToString('N'))
        New-Item -ItemType Directory -Path $backup -ErrorAction Stop | Out-Null
        foreach ($file in $planned.Keys) {
            if ($existing.ContainsKey($file)) {
                [IO.File]::Copy($file,(Join-Path $backup ([IO.Path]::GetFileName($file))),$false)
            }
            [IO.File]::WriteAllText((Join-Path $backup ('new-'+[IO.Path]::GetFileName($file))),$planned[$file],$utf8)
        }
        foreach ($file in $planned.Keys) {
            $temp = Join-Path $backup ('new-'+[IO.Path]::GetFileName($file))
            if ($existing.ContainsKey($file)) {
                if ((Get-ExampleText $file) -cne $existing[$file]) { throw "文件已被外部修改，停止更新 $file" }
                [IO.File]::Replace($temp,$file,(Join-Path $backup ('prior-'+[IO.Path]::GetFileName($file))))
            } else { [IO.File]::Move($temp,$file) }
            $written.Add($file)
            if ((Get-ExampleText $file) -cne $planned[$file]) { throw "写入校验失败 $file" }
        }
        Write-Host "更新完成，备份目录 $backup" -ForegroundColor Green
        $written | ForEach-Object { Write-Host $_ }
    }
} catch {
    $failure = $_.Exception.Message
    foreach ($file in $written) {
        try {
            if ((Get-ExampleText $file) -cne $planned[$file]) { Write-Warning "文件已变化，保留现场 $file"; continue }
            if ($existing.ContainsKey($file)) {
                [IO.File]::Copy((Join-Path $backup ([IO.Path]::GetFileName($file))),$file,$true)
            } else { [IO.File]::Move($file,(Join-Path $backup ('rollback-'+[IO.Path]::GetFileName($file)))) }
        } catch { Write-Warning $_.Exception.Message }
    }
    Write-Host "更新未完成：$failure" -ForegroundColor Red
    if ($backup) { Write-Host "备份目录 $backup" }
} finally {
    if ($Host.Name -eq 'ConsoleHost' -and [Environment]::UserInteractive) { Read-Host '按回车退出' | Out-Null }
}
