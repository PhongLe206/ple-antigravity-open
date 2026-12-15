[CmdletBinding()]
param(
  [string]$Workspace,
  [string]$Profile,
  [string]$Platform,
  [string]$Scope,
  [switch]$Offline,
  [switch]$Json,
  [switch]$Help
)

. (Join-Path $PSScriptRoot 'common.ps1')
Invoke-AgkBootstrap -CommandName 'doctor' -ScriptDir $PSScriptRoot -Workspace $Workspace -Profile $Profile -Platform $Platform -Scope $Scope -Offline:$Offline -Json:$Json -Help:$Help
