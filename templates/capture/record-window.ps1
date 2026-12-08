<#
.SYNOPSIS
  Record a Windows desktop application window at 60 fps using ffmpeg gdigrab with DPI-aware bounds.

.PARAMETER ProcessName
  Process name without .exe (e.g. "MyApp").

.PARAMETER Out
  Output MP4 path (default: raw.mp4).

.PARAMETER Seconds
  Recording duration in seconds before cleanly stopping ffmpeg (default: 15).
#>
param(
  [Parameter(Mandatory = $true)]
  [string]$ProcessName,

  [string]$Out = "raw.mp4",

  [int]$Seconds = 15
)

$ErrorActionPreference = "Stop"

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

public static class WinBounds {
    [StructLayout(LayoutKind.Sequential)]
    public struct RECT {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }

    [DllImport("user32.dll")]
    public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr dpiContext);

    [DllImport("user32.dll")]
    public static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("dwmapi.dll")]
    public static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out RECT pvAttribute, int cbAttribute);
}
"@

# Enable per-monitor DPI awareness v2 so DWM bounds match physical desktop pixels for gdigrab.
[void][WinBounds]::SetThreadDpiAwarenessContext([IntPtr](-4))

$procs = Get-Process -Name $ProcessName -ErrorAction Stop | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero }
$targetRect = $null
foreach ($p in $procs) {
  $hwnd = $p.MainWindowHandle
  if (-not [WinBounds]::IsWindowVisible($hwnd)) { continue }
  $rect = New-Object WinBounds+RECT
  $hr = [WinBounds]::DwmGetWindowAttribute($hwnd, 9, [ref]$rect, [System.Runtime.InteropServices.Marshal]::SizeOf([type][WinBounds+RECT]))
  if ($hr -eq 0) {
    $w = $rect.Right - $rect.Left
    $h = $rect.Bottom - $rect.Top
    # Skip tiny helper windows (e.g. 16x16 event targets)
    if ($w -gt 100 -and $h -gt 100) {
      $targetRect = $rect
      break
    }
  }
}

if (-not $targetRect) {
  throw "Could not find a visible main window (>100x100) for process '$ProcessName'."
}

$x = $targetRect.Left
$y = $targetRect.Top
$w = ($targetRect.Right - $targetRect.Left)
$h = ($targetRect.Bottom - $targetRect.Top)
# H.264 yuv420p requires even dimensions
$w = $w - ($w % 2)
$h = $h - ($h % 2)

Write-Host "Capturing '$ProcessName' at offset (${x},${y}) size ${w}x${h} for ${Seconds}s -> $Out"

$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = "ffmpeg"
$psi.Arguments = "-y -f gdigrab -framerate 60 -draw_mouse 0 -offset_x $x -offset_y $y -video_size ${w}x${h} -i desktop -c:v libx264 -preset ultrafast -crf 12 -pix_fmt yuv420p `"$Out`""
$psi.UseShellExecute = $false
$psi.RedirectStandardInput = $true

$proc = [System.Diagnostics.Process]::Start($psi)
try {
  Start-Sleep -Seconds $Seconds
} finally {
  if (-not $proc.HasExited) {
    # Stop ffmpeg cleanly by sending 'q' to stdin so the MP4 moov atom is written properly.
    $proc.StandardInput.WriteLine("q")
    $proc.StandardInput.Flush()
    $proc.WaitForExit(10000) | Out-Null
    if (-not $proc.HasExited) {
      $proc.Kill()
    }
  }
}

Write-Host "Saved capture: $Out"
