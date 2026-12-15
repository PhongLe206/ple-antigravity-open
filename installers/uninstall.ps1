[CmdletBinding()]
param(
  [string]$Workspace,
  [string]$Scope,
  [switch]$Apply,
  [switch]$DryRun,
  [switch]$Force,
  [switch]$Json,
  [switch]$Help
)

. (Join-Path $PSScriptRoot 'common.ps1')
Invoke-AgkBootstrap -CommandName 'uninstall' -ScriptDir $PSScriptRoot -Workspace $Workspace -Scope $Scope -Apply:$Apply -DryRun:$DryRun -Force:$Force -Json:$Json -Help:$Help
