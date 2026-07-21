# 夜間ドライバを毎晩自動起動する Windows タスクスケジューラ登録スクリプト（launchd 相当）
#
# 使い方（Windows側 PowerShell で）:
#   powershell -ExecutionPolicy Bypass -File register_overnight_task.ps1              # 02:00 に登録
#   powershell -ExecutionPolicy Bypass -File register_overnight_task.ps1 -Time 03:30  # 時刻指定
#   powershell -ExecutionPolicy Bypass -File register_overnight_task.ps1 -Unregister  # 解除
param(
    [string]$Time = "02:00",
    [switch]$Unregister
)

$TaskName = "forge-overnight"

if ($Unregister) {
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
    Write-Output "unregistered: $TaskName"
    exit 0
}

$Action = New-ScheduledTaskAction -Execute "wsl.exe" `
    -Argument "-d Ubuntu -u t4sk -- bash /home/t4sk/projects/forge-bridge/bin/run_overnight.sh"

$Trigger = New-ScheduledTaskTrigger -Daily -At $Time

# WakeToRun: スリープから復帰して実行 / StartWhenAvailable: 起動できなかった場合は次の機会に
$Settings = New-ScheduledTaskSettingsSet -WakeToRun -StartWhenAvailable `
    -ExecutionTimeLimit (New-TimeSpan -Hours 9)

Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Settings $Settings -Force
Write-Output "registered: $TaskName (daily $Time, wake-to-run)"
Write-Output "確認: Get-ScheduledTask -TaskName $TaskName"
