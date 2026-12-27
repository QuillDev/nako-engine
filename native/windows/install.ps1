# Puts the editor in this folder's clone into the user's programs, with a Start menu shortcut, and opens it.
& {
    param($from)
    $ErrorActionPreference = 'Stop'
    $dir = Join-Path $env:LOCALAPPDATA 'Programs\NakoEngine'
    $exe = Join-Path $dir 'NakoEngine.exe'
    if (Get-Process -Name NakoEngine -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe }) {
        throw 'Close Nako Engine and run the command again.'
    }
    # Scenes and assets are read from the folder the editor starts in.
    $project = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Nako Engine'
    New-Item -ItemType Directory -Force -Path $dir, $project | Out-Null
    Copy-Item -LiteralPath (Join-Path $from 'NakoEngine.exe') -Destination $exe -Force

    $link = Join-Path ([Environment]::GetFolderPath('Programs')) 'Nako Engine.lnk'
    $shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
    $shortcut.TargetPath = $exe
    $shortcut.WorkingDirectory = $project
    $shortcut.Save()
    Start-Process -FilePath $exe -WorkingDirectory $project
} $from
