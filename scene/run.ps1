# Run a Blender script at low priority, waiting while the film uses the card.  pwsh scene/run.ps1 script.py args...
$root = Split-Path $PSScriptRoot; $s = $args[0]; $rest = @($args | Select-Object -Skip 1)
while (Get-CimInstance Win32_Process -Filter "Name='blender.exe'" | Where-Object ExecutablePath -like '*blender-claude*') { Start-Sleep 20 }
$p = [Diagnostics.ProcessStartInfo]::new("$root\.work\blender\blender.exe"); foreach ($a in @('-b', '--factory-startup', '-t', ($env:THREADS ?? '12'), '--python-exit-code', '1', '-P', (Resolve-Path $s).Path, '--') + $rest) { $p.ArgumentList.Add($a) }
$p.UseShellExecute = $false; $p.RedirectStandardOutput = $true; $p.Environment['PYTHONDONTWRITEBYTECODE'] = '1'; $q = [Diagnostics.Process]::Start($p); $q.PriorityClass = 'BelowNormal'
while ($null -ne ($l = $q.StandardOutput.ReadLine())) { if ($l -notmatch '^(Fra:|\d\d:\d\d\.\d+\s+(render|cycles)|\s*$|Blender )') { $l } }
$q.WaitForExit(); exit $q.ExitCode
