# Compile and smoke-test the exact native helper with Windows PowerShell, as used by Lastra.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type -Path (Join-Path $PSScriptRoot '..\src\main\meeting-controls.cs') -ReferencedAssemblies @(
  [Windows.Automation.AutomationElement].Assembly.Location,
  [Windows.Automation.ControlType].Assembly.Location
)
if ([LastraMeeting]::RingRole('Accept with audio') -ne 'answer') { throw 'Audio-answer role missing' }
if ([LastraMeeting]::RingRole('Decline call') -ne 'decline') { throw 'Decline role missing' }
if ([LastraMeeting]::RingRole('Accept with video') -ne '') { throw 'Video answer must not be mistaken for audio answer' }
if ([LastraMeeting]::Role('Leave meeting') -ne 'leave') { throw 'Leave role missing' }
if ([LastraMeeting]::Role('End meeting for everyone') -ne '') { throw 'Leave must not end the meeting for all participants' }
if ([LastraMeeting]::IncomingDirect(0,0,'','ring') -ne '') { throw 'Invalid window must not be accepted' }
Write-Host 'Teams native helper compiled and passed role checks.'
