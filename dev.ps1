<#
.SYNOPSIS
    Developer helper script for building, testing, and running Minotaur on Windows.

.DESCRIPTION
    Automatically locates the Go toolchain in PATH or the per-user installation at
    %LOCALAPPDATA%\Programs\Go\bin and runs common project tasks.

.EXAMPLE
    .\dev.ps1 run
    .\dev.ps1 check
    .\dev.ps1 build
    .\dev.ps1 package
    .\dev.ps1 install
    .\dev.ps1 launch
#>
param(
    [Parameter(Position = 0)]
    [ValidateSet("run", "build", "package", "install", "uninstall", "launch", "test", "vet", "fmt", "check", "clean")]
    [string]$Task = "check",

    [string]$Addr = "127.0.0.1:8080"
)

$ErrorActionPreference = "Stop"

# Ensure the per-user Go installation is visible even in shells opened before install.
$goBin = Join-Path $env:LOCALAPPDATA "Programs\Go\bin"
if (-not (Get-Command go -ErrorAction SilentlyContinue) -and (Test-Path (Join-Path $goBin "go.exe"))) {
    $env:PATH = "$goBin;$env:PATH"
}

if (-not (Get-Command go -ErrorAction SilentlyContinue)) {
    throw "Go toolchain not found. Expected it in PATH or at $goBin\go.exe."
}

function Invoke-Fmt {
    Write-Host "==> Running gofmt..." -ForegroundColor Cyan
    gofmt -w .
}

function Invoke-Vet {
    Write-Host "==> Running go vet..." -ForegroundColor Cyan
    go vet ./...
}

function Invoke-Test {
    Write-Host "==> Running unit & integration tests..." -ForegroundColor Cyan
    go test -v -count=1 ./...
}

function Invoke-Build {
    Write-Host "==> Building bin\minotaur.exe..." -ForegroundColor Cyan
    New-Item -ItemType Directory -Path "bin" -Force | Out-Null
    $env:CGO_ENABLED = "0"
    go build -o bin/minotaur.exe ./cmd/minotaur
    Write-Host "Built bin\minotaur.exe" -ForegroundColor Green
}

function Invoke-Package {
    Write-Host "==> Packaging dist\Minotaur.exe..." -ForegroundColor Cyan
    $arch = (go env GOARCH).Trim()
    if (-not $arch) { $arch = "amd64" }
    $sysoPath = "cmd/minotaur-desktop/resource_windows_$arch.syso"

    try {
        New-Item -ItemType Directory -Path "dist" -Force | Out-Null
        $env:CGO_ENABLED = "0"
        go run ./cmd/genwinres -arch $arch -out $sysoPath
        if ($LASTEXITCODE -ne 0) { throw "genwinres failed with exit code $LASTEXITCODE" }

        go build -ldflags="-H=windowsgui -s -w" -o dist/Minotaur.exe ./cmd/minotaur-desktop
        if ($LASTEXITCODE -ne 0) { throw "go build desktop failed with exit code $LASTEXITCODE" }

        $sizeMB = [math]::Round((Get-Item "dist/Minotaur.exe").Length / 1MB, 2)
        Write-Host "Packaged dist\Minotaur.exe ($sizeMB MB)" -ForegroundColor Green
    }
    finally {
        if (Test-Path $sysoPath) {
            Remove-Item $sysoPath -Force -ErrorAction SilentlyContinue
        }
    }
}

function Get-ShortcutPaths {
    $startMenu = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Minotaur.lnk"
    $desktop = Join-Path ([Environment]::GetFolderPath("Desktop")) "Minotaur.lnk"
    return @{
        StartMenu = $startMenu
        Desktop   = $desktop
    }
}

function New-AppShortcut {
    param(
        [string]$ShortcutPath,
        [string]$TargetPath,
        [string]$WorkingDirectory
    )
    $parent = Split-Path -Parent $ShortcutPath
    if ($parent -and -not (Test-Path $parent)) {
        New-Item -ItemType Directory -Path $parent -Force | Out-Null
    }
    $shell = New-Object -ComObject WScript.Shell
    $shortcut = $shell.CreateShortcut($ShortcutPath)
    $shortcut.TargetPath = $TargetPath
    $shortcut.WorkingDirectory = $WorkingDirectory
    $shortcut.Description = "Minotaur - Maze Generation Showcase"
    $shortcut.IconLocation = "$TargetPath,0"
    $shortcut.Save()
}

function Invoke-Install {
    Invoke-Package

    $installDir = Join-Path $env:LOCALAPPDATA "Programs\Minotaur"
    $installedExe = Join-Path $installDir "Minotaur.exe"

    Write-Host "==> Installing Minotaur to $installDir..." -ForegroundColor Cyan
    New-Item -ItemType Directory -Path $installDir -Force | Out-Null
    try {
        Copy-Item -Path "dist/Minotaur.exe" -Destination $installedExe -Force
    }
    catch {
        throw "Could not update $installedExe. Close Minotaur if it is currently running and try again. Details: $_"
    }

    $shortcuts = Get-ShortcutPaths
    New-AppShortcut -ShortcutPath $shortcuts.StartMenu -TargetPath $installedExe -WorkingDirectory $installDir
    New-AppShortcut -ShortcutPath $shortcuts.Desktop -TargetPath $installedExe -WorkingDirectory $installDir

    Write-Host "Installed: $installedExe" -ForegroundColor Green
    Write-Host "Start Menu shortcut: $($shortcuts.StartMenu)" -ForegroundColor Green
    Write-Host "Desktop shortcut:    $($shortcuts.Desktop)" -ForegroundColor Green
}

function Invoke-Uninstall {
    $installDir = Join-Path $env:LOCALAPPDATA "Programs\Minotaur"
    $dataDir = Join-Path $env:LOCALAPPDATA "Minotaur"
    $shortcuts = Get-ShortcutPaths

    foreach ($p in @($shortcuts.StartMenu, $shortcuts.Desktop)) {
        if (Test-Path $p) {
            Remove-Item $p -Force
            Write-Host "Removed shortcut $p" -ForegroundColor Yellow
        }
    }
    if (Test-Path $installDir) {
        Remove-Item $installDir -Recurse -Force
        Write-Host "Removed $installDir" -ForegroundColor Yellow
    }
    Write-Host "User data was preserved at: $dataDir" -ForegroundColor Cyan
}

function Invoke-Launch {
    if (-not (Test-Path "dist/Minotaur.exe")) {
        Invoke-Package
    }
    $exePath = (Resolve-Path "dist/Minotaur.exe").Path
    Write-Host "==> Launching $exePath ..." -ForegroundColor Cyan
    Start-Process -FilePath $exePath
}

switch ($Task) {
    "fmt"       { Invoke-Fmt }
    "vet"       { Invoke-Vet }
    "test"      { Invoke-Test }
    "build"     { Invoke-Build }
    "package"   { Invoke-Package }
    "install"   { Invoke-Install }
    "uninstall" { Invoke-Uninstall }
    "launch"    { Invoke-Launch }
    "check" {
        Invoke-Fmt
        Invoke-Vet
        Invoke-Test
        Invoke-Build
        Invoke-Package
    }
    "run" {
        Write-Host "==> Starting Minotaur on http://$Addr ..." -ForegroundColor Cyan
        go run ./cmd/minotaur -addr $Addr -open
    }
    "clean" {
        foreach ($dir in @("bin", "dist", ".cache")) {
            if (Test-Path $dir) {
                Remove-Item $dir -Recurse -Force
                Write-Host "Removed $dir" -ForegroundColor Yellow
            }
        }
        Get-ChildItem -Path "cmd/minotaur-desktop" -Filter "*.syso" -ErrorAction SilentlyContinue | ForEach-Object {
            Remove-Item $_.FullName -Force
            Write-Host "Removed $($_.FullName)" -ForegroundColor Yellow
        }
    }
}
