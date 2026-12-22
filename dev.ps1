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
#>
param(
    [Parameter(Position = 0)]
    [ValidateSet("run", "build", "test", "vet", "fmt", "check", "clean")]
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

switch ($Task) {
    "fmt"   { Invoke-Fmt }
    "vet"   { Invoke-Vet }
    "test"  { Invoke-Test }
    "build" { Invoke-Build }
    "check" {
        Invoke-Fmt
        Invoke-Vet
        Invoke-Test
        Invoke-Build
    }
    "run" {
        Write-Host "==> Starting Minotaur on http://$Addr ..." -ForegroundColor Cyan
        go run ./cmd/minotaur -addr $Addr -open
    }
    "clean" {
        foreach ($dir in @("bin", ".cache")) {
            if (Test-Path $dir) {
                Remove-Item $dir -Recurse -Force
                Write-Host "Removed $dir" -ForegroundColor Yellow
            }
        }
    }
}
