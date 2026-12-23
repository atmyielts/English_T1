# Puts profile/photo.jpg on the Schood Coach bot. Run it from any folder:
#   powershell -ExecutionPolicy Bypass -File workers/schood-coach-bots/scripts/set-coach-photo.ps1
# It asks for the BotFather token with hidden input, checks that it is the coach's own bot and
# uploads the picture. The token is never printed or kept, and nothing else changes.
$ErrorActionPreference = 'Stop'
while ($true) {
  $secure = Read-Host -AsSecureString 'Token of @schoodcoachbot'
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr).Trim() } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
  if ($token -notmatch '^\d+:[A-Za-z0-9_-]{30,}$') { Write-Host '  That is not a BotFather token. Try again.'; continue }
  try { $me = Invoke-RestMethod -Method Get -Uri "https://api.telegram.org/bot$token/getMe" } catch { Write-Host '  Telegram refused this token. Try again.'; continue }
  if ($me.result.username -ne 'schoodcoachbot') { Write-Host "  This token is for @$($me.result.username), not the coach. Try again."; continue }
  break
}
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
  $env:COACH_BOT_TOKEN_ANY = $token
  deno run --no-lock --allow-read --allow-net --allow-env scripts/setup-webhooks.ts --photo
  if ($LASTEXITCODE -ne 0) { throw 'The picture was not set' }
  Write-Host 'Picture set.'
} finally {
  Remove-Item -Path env:COACH_BOT_TOKEN_ANY -ErrorAction SilentlyContinue
  $token = $null
  Pop-Location
}
