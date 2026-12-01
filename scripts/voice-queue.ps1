# Runs the voice jobs one at a time so they never compete for Khaya's hourly allowance.
# Keeps returning to Twi and Kusaal until every sentence has its new (number-free) recording, waiting out
# Khaya's hourly limit between rounds, then cleans up drawn-out takes and finishes the website translations.
Set-Location (Split-Path $PSScriptRoot -Parent)
for ($round = 0; $round -lt 30; $round++) {
  $s = $null
  try { $s = Invoke-RestMethod -TimeoutSec 60 http://localhost:3000/api/voice/status } catch {}
  $left = 0
  if ($s) { foreach ($l in @("twi", "kus", "gur", "dag")) { $left += $s.$l.sentences - $s.$l.newest } }
  "round $round : $left sentences still to record"
  if ($s -and $left -eq 0) { break }
  foreach ($l in @("twi", "kus", "gur", "dag")) { if (-not $s -or $s.$l.newest -lt $s.$l.sentences) { node scripts/record-voice.mjs $l } }
  Start-Sleep -Seconds 600   # let Khaya's hourly allowance recover
}
node scripts/clean-voice.mjs
npx tsx scripts/normalise-voice.ts
node scripts/translate.mjs all
