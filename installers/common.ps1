function Get-AgkKitRoot {
  param([string]$ScriptDir)
  return (Resolve-Path (Join-Path $ScriptDir '..')).Path
}

function Resolve-AgkNodeBinary {
  param([string]$KitRoot)
  $candidates = @(
    (Join-Path $KitRoot '.runtime\node\node_modules\node-win-x64\bin\node.exe'),
    (Join-Path $KitRoot '.runtime\node\node.exe')
  )
  foreach ($c in $candidates) {
    if (Test-Path -LiteralPath $c) { return $c }
  }
  $cmd = Get-Command node.exe -ErrorAction SilentlyContinue
  if (-not $cmd) { $cmd = Get-Command node -ErrorAction SilentlyContinue }
  if ($cmd) { return $cmd.Source }
  return $null
}

function Invoke-AgkBootstrap {
  param(
    [Parameter(Mandatory = $true)][string]$CommandName,
    [Parameter(Mandatory = $true)][string]$ScriptDir,
    [string]$Workspace,
    [string]$Profile,
    [string]$Platform,
    [string]$Scope,
    [string]$From,
    [string]$Sha256,
    [string]$Signature,
    [string]$Transaction,
    [string[]]$TrustedKey,
    [switch]$Apply,
    [switch]$DryRun,
    [switch]$Full,
    [switch]$Force,
    [switch]$Offline,
    [switch]$Json,
    [switch]$Help
  )

  $kitRoot = Get-AgkKitRoot -ScriptDir $ScriptDir
  if ($Help) {
    Write-Output "Antigravity Kit bootstrap ($CommandName.ps1) -> delegates cleanly to bin/agk.mjs (OS: $([System.Runtime.InteropServices.RuntimeInformation]::OSDescription), Arch: $([System.Runtime.InteropServices.RuntimeInformation]::ProcessArchitecture))"
  }

  $nodeBin = Resolve-AgkNodeBinary -KitRoot $kitRoot
  if (-not $nodeBin) {
    $msg = '{"error":"Node.js >= 20 is required on PATH or .runtime/","code":"MISSING_NODE"}'
    if ($Json) { [Console]::Error.WriteLine($msg) } else { Write-Error 'Node.js >= 20 is required on PATH or .runtime/' }
    exit 3
  }

  $agkEntry = Join-Path $kitRoot 'bin\agk.mjs'
  if (-not (Test-Path -LiteralPath $agkEntry)) {
    [Console]::Error.WriteLine('{"error":"Missing bin/agk.mjs entry point","code":"MISSING_CLI"}')
    exit 2
  }

  $cliArgs = @($agkEntry, $CommandName)
  if ($Help) { $cliArgs = @($agkEntry, '--help') }
  else {
    if ($Workspace) { $cliArgs += @('--workspace', $Workspace) }
    if ($Profile) { $cliArgs += @('--profile', $Profile) }
    if ($Platform) { $cliArgs += @('--platform', $Platform) }
    if ($Scope) { $cliArgs += @('--scope', $Scope) }
    if ($From) { $cliArgs += @('--from', $From) }
    if ($Sha256) { $cliArgs += @('--sha256', $Sha256) }
    if ($Signature) { $cliArgs += @('--signature', $Signature) }
    if ($Transaction) { $cliArgs += @('--transaction', $Transaction) }
    if ($TrustedKey) {
      foreach ($k in $TrustedKey) { if ($k) { $cliArgs += @('--trusted-key', $k) } }
    }
    if ($Apply) { $cliArgs += '--apply' }
    if ($DryRun) { $cliArgs += '--dry-run' }
    if ($Full) { $cliArgs += '--full' }
    if ($Force) { $cliArgs += '--force' }
    if ($Offline) { $env:AGK_OFFLINE = '1'; $cliArgs += '--offline' }
    if ($Json) { $cliArgs += '--json' }
  }

  $env:PYTHONDONTWRITEBYTECODE = '1'
  & $nodeBin @cliArgs
  exit $LASTEXITCODE
}
