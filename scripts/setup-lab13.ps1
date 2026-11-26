param(
  [string]$AdminEmail = "owner@smarteye.kz"
)

$ErrorActionPreference = "Stop"
$source = Join-Path $PSScriptRoot "..\.env.lab12"
$target = Join-Path $PSScriptRoot "..\.env.lab13"

if (-not (Test-Path -LiteralPath $source)) {
  throw "Алдымен Lab 12-ні баптап, .env.lab12 файлын жасаңыз. Құпияларды .env.example ішінен көшіріп жарияламаңыз."
}

if (Test-Path -LiteralPath $target) {
  $lines = [System.Collections.Generic.List[string]]::new()
  (Get-Content -LiteralPath $target -Encoding UTF8) | ForEach-Object { $lines.Add($_) }
} else {
  $lines = [System.Collections.Generic.List[string]]::new()
  (Get-Content -LiteralPath $source -Encoding UTF8) | ForEach-Object { $lines.Add($_) }
}

function Set-EnvLine([System.Collections.Generic.List[string]]$Content, [string]$Name, [string]$Value) {
  $pattern = "^$([regex]::Escape($Name))="
  for ($index = 0; $index -lt $Content.Count; $index++) {
    if ($Content[$index] -match $pattern) {
      $Content[$index] = "$Name=$Value"
      return
    }
  }
  $Content.Add("$Name=$Value")
}

$existingPassword = ($lines | Where-Object { $_ -match '^ADMIN_PASSWORD=' } | Select-Object -Last 1)
if (-not $existingPassword -or $existingPassword.Substring('ADMIN_PASSWORD='.Length).Length -lt 24) {
  $bytes = [byte[]]::new(36)
  $generator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try { $generator.GetBytes($bytes) } finally { $generator.Dispose() }
  $adminPassword = [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
  Set-EnvLine $lines 'ADMIN_PASSWORD' $adminPassword
}
Set-EnvLine $lines 'ADMIN_EMAIL' $AdminEmail.Trim().ToLowerInvariant()
[System.IO.File]::WriteAllLines($target, $lines, [System.Text.UTF8Encoding]::new($false))

Write-Host "Lab 13 ортасы дайын. Әкімші: $($AdminEmail.Trim().ToLowerInvariant())"
Write-Host "Құпиясөз .env.lab13 ішінде жасырын сақталды; файлды GitHub-қа жібермеңіз."
