# Connects Schood Coach, the one coach, after the worker is deployed. Run it from any folder:
#   powershell -ExecutionPolicy Bypass -File workers/schood-coach-bots/scripts/connect-one-coach.ps1
# It asks for the BotFather token with hidden input and checks it (getMe). Then it stores the token
# and a fresh webhook secret as Worker secrets (wrangler secret bulk), points the bot at
# coach-bots.schood.online and sets its names, commands and menu button (setup-webhooks.ts any --apply),
# and tells schood-ai which bot it is (SCHOOD_AI_ONE_COACH_BOT). The token is never printed or kept.
# Who may use it is a separate setting (SCHOOD_AI_ONE_COACH_ACCESS, README.md); without it, testers only.
$ErrorActionPreference = 'Stop'
$worker = Split-Path -Parent $PSScriptRoot
$projectRef = 'bbjawctnqrufvnesdsel'
# The bots of the six retired coaches. Schood Coach gets a new bot of its own.
$retired = @('9179678621', '9047642281', '9182890383', '8788807188', '9090547765', '9248058054')

function Read-Hidden([string]$prompt) {
  $secure = Read-Host -AsSecureString $prompt
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr).Trim() } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}
function New-Secret {
  $bytes = New-Object byte[] 32
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  return -join ($bytes | ForEach-Object { $_.ToString('x2') })
}

while ($true) {
  $token = Read-Hidden 'Token for the new Schood Coach bot'
  if ($token -notmatch '^\d+:[A-Za-z0-9_-]{30,}$') { Write-Host '  That is not a BotFather token. Try again.'; continue }
  try { $me = Invoke-RestMethod -Method Get -Uri "https://api.telegram.org/bot$token/getMe" } catch { Write-Host '  Telegram refused this token. Try again.'; continue }
  if ($retired -contains [string]$me.result.id) { Write-Host "  This token is for the old bot @$($me.result.username). Create a new bot in BotFather."; continue }
  $answer = Read-Host "  This is @$($me.result.username). Connect it as Schood Coach? (y/n)"
  if ($answer -eq 'y') { break }
}

$secrets = @{ 'COACH_BOT_TOKEN_ANY' = $token; 'COACH_WEBHOOK_SECRET_ANY' = (New-Secret) }
$file = Join-Path $env:TEMP ("coach-secrets-" + [guid]::NewGuid().ToString('N') + '.json')
Push-Location $worker
try {
  # The function first, so the bot never answers before the function knows it.
  Write-Host 'Telling schood-ai which bot this is...'
  supabase secrets set "SCHOOD_AI_ONE_COACH_BOT=$($me.result.id):$($me.result.username)" --project-ref $projectRef
  if ($LASTEXITCODE -ne 0) { throw 'supabase secrets set failed' }

  [IO.File]::WriteAllText($file, ($secrets | ConvertTo-Json -Compress))
  Write-Host 'Storing the Worker secrets...'
  npx wrangler secret bulk $file
  if ($LASTEXITCODE -ne 0) { throw 'wrangler secret bulk failed' }
  Remove-Item $file -Force

  Write-Host 'Connecting the bot to Telegram...'
  foreach ($name in $secrets.Keys) { Set-Item -Path "env:$name" -Value $secrets[$name] }
  deno run --no-lock --allow-read --allow-net --allow-env scripts/setup-webhooks.ts any --apply
  if ($LASTEXITCODE -ne 0) { throw 'setup-webhooks failed' }
  Write-Host "Done. Open https://t.me/$($me.result.username) and press Start."
} finally {
  if (Test-Path $file) { Remove-Item $file -Force }
  foreach ($name in @($secrets.Keys)) { Remove-Item -Path "env:$name" -ErrorAction SilentlyContinue }
  $secrets.Clear()
  $token = $null
  Pop-Location
}
