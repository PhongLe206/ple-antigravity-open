[CmdletBinding()]
param(
  [string]$Workspace,
  [string]$Profile,
  [string]$Platform,
  [string]$Scope,
  [string]$From,
  [string]$Sha256,
  [string]$Signature,
  [string[]]$TrustedKey,
  [switch]$Apply,
  [switch]$DryRun,
  [switch]$Force,
  [switch]$Offline,
  [switch]$Json,
  [switch]$Help
)

. (Join-Path $PSScriptRoot 'common.ps1')
Invoke-AgkBootstrap -CommandName 'install' -ScriptDir $PSScriptRoot -Workspace $Workspace -Profile $Profile -Platform $Platform -Scope $Scope -From $From -Sha256 $Sha256 -Signature $Signature -TrustedKey $TrustedKey -Apply:$Apply -DryRun:$DryRun -Force:$Force -Offline:$Offline -Json:$Json -Help:$Help
