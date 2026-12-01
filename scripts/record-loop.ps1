# Keeps recording the phone line as translations arrive (uses the phone-line key only).
# Already-recorded sentences are skipped instantly, so repeating is cheap.
Set-Location (Split-Path $PSScriptRoot -Parent)
while (Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*record-voice.mjs*' }) { Start-Sleep -Seconds 20 }
$until = (Get-Date).AddHours(10)
while ((Get-Date) -lt $until) {
  foreach ($l in @("dag", "gur", "kus", "twi")) { node scripts/record-voice.mjs $l }
  Start-Sleep -Seconds 300
}
