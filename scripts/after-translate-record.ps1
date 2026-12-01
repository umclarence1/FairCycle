# Waits for the translation job to finish, then records the phone-line voice for Gurune, Kusaal and Twi.
Set-Location (Split-Path $PSScriptRoot -Parent)
while (Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*translate.mjs*' }) { Start-Sleep -Seconds 30 }
while (Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*record-voice.mjs*' }) { Start-Sleep -Seconds 30 }
node scripts/translate.mjs all   # second pass: refills anything that failed on a network error
foreach ($l in @("dag", "gur", "kus", "twi")) { node scripts/record-voice.mjs $l }
