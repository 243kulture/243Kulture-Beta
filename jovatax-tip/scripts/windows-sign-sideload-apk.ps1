#Requires -Version 5.1
<#
.SYNOPSIS
  Build a signed release APK for Jovatax private-beta sideload on Windows (no Google Play).

.DESCRIPTION
  - Checks Java / keytool 21
  - Checks the keystore file exists (default: C:\Users\jordy\jovatax-upload.keystore)
  - Optionally verifies the alias via interactive keytool -list (you type the password; not passed on CLI)
  - Ensures android/keystore.properties exists (copy from example, or write via SecureString prompts)
  - Runs: npm.cmd run cap:android:apk  (assembleRelease)
  - Verifies the APK is signed (apksigner / jarsigner) without printing private keys
  - Prints package/version expectations and the APK path

  NEVER put keystore passwords in chat, Git, or this script's parameters.
  Google Play Console is NOT required for this flow.

.PARAMETER KeystorePath
  Absolute path to the keystore. Default: C:\Users\jordy\jovatax-upload.keystore

.PARAMETER KeyAlias
  Key alias. Default: jovatax

.PARAMETER SkipKeytoolVerify
  Skip interactive keytool -list alias check.

.PARAMETER WriteKeystoreProperties
  If android/keystore.properties is missing, prompt with SecureString and write it locally
  (never logs password values). Without this switch, the script only instructs you to copy
  the example and fill passwords in Notepad.
#>
[CmdletBinding()]
param(
  [string]$KeystorePath = "C:\Users\jordy\jovatax-upload.keystore",
  [string]$KeyAlias = "jovatax",
  [switch]$SkipKeytoolVerify,
  [switch]$WriteKeystoreProperties
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

function Write-Step([string]$Message) {
  Write-Host ""
  Write-Host "==> $Message" -ForegroundColor Cyan
}

function Fail([string]$Message) {
  Write-Host ""
  Write-Host "FAIL: $Message" -ForegroundColor Red
  exit 1
}

function Get-JavaMajorVersion {
  $raw = & java -version 2>&1 | Out-String
  if ($raw -match 'version "(\d+)') {
    return [int]$Matches[1]
  }
  if ($raw -match 'version "1\.(\d+)') {
    return [int]$Matches[1]
  }
  return $null
}

function ConvertFrom-SecureStringPlain {
  param([Parameter(Mandatory = $true)][SecureString]$Secure)
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secure)
  try {
    return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
  }
  finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  }
}

function Find-Apksigner {
  $candidates = @()
  if ($env:ANDROID_HOME) {
    $candidates += Get-ChildItem -Path (Join-Path $env:ANDROID_HOME "build-tools") -Recurse -Filter "apksigner.bat" -ErrorAction SilentlyContinue
  }
  if ($env:ANDROID_SDK_ROOT) {
    $candidates += Get-ChildItem -Path (Join-Path $env:ANDROID_SDK_ROOT "build-tools") -Recurse -Filter "apksigner.bat" -ErrorAction SilentlyContinue
  }
  $localSdk = Join-Path $env:LOCALAPPDATA "Android\Sdk\build-tools"
  if (Test-Path $localSdk) {
    $candidates += Get-ChildItem -Path $localSdk -Recurse -Filter "apksigner.bat" -ErrorAction SilentlyContinue
  }
  $cmd = Get-Command apksigner.bat -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $cmd2 = Get-Command apksigner -ErrorAction SilentlyContinue
  if ($cmd2) { return $cmd2.Source }
  if ($candidates.Count -gt 0) {
    return ($candidates | Sort-Object FullName -Descending | Select-Object -First 1).FullName
  }
  return $null
}

function Invoke-Npm {
  param([Parameter(Mandatory = $true)][string[]]$NpmArgs)
  # Prefer npm.cmd on Windows so PowerShell execution policy does not block npm.ps1
  $npmCmd = Get-Command npm.cmd -ErrorAction SilentlyContinue
  if ($npmCmd) {
    & npm.cmd @NpmArgs
    return $LASTEXITCODE
  }
  & npm @NpmArgs
  return $LASTEXITCODE
}

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $RepoRoot
Write-Host "Repo: $RepoRoot"
Write-Host "Branch tip: $(git rev-parse --abbrev-ref HEAD 2>$null)"
Write-Host "Mode: private-beta APK sideload (Google Play NOT required)"

# --- Java / keytool 21 ---
Write-Step "Checking Java / keytool (need 21)"
$javaCmd = Get-Command java -ErrorAction SilentlyContinue
$keytoolCmd = Get-Command keytool -ErrorAction SilentlyContinue
if (-not $javaCmd) {
  Fail "java not found on PATH. Install Temurin JDK 21 and set JAVA_HOME. See docs/android-apk-sideload-owner.md"
}
if (-not $keytoolCmd) {
  Fail "keytool not found on PATH. Same JDK 21 bin folder must be on PATH."
}
$major = Get-JavaMajorVersion
Write-Host "java: $($javaCmd.Source)"
Write-Host "keytool: $($keytoolCmd.Source)"
& java -version 2>&1 | ForEach-Object { Write-Host $_ }
if ($null -eq $major -or $major -lt 21) {
  Fail "Java major version must be 21+ (detected: $major). Install Temurin 21."
}
Write-Host "Java major: $major — OK"

# --- Keystore file ---
Write-Step "Checking keystore file"
if (-not (Test-Path -LiteralPath $KeystorePath)) {
  Fail "Keystore not found at: $KeystorePath`nExpected existing keystore. Do NOT create a new one if you already use this key for be.jovatax.app."
}
Write-Host "Keystore present: $KeystorePath"

# --- Optional interactive alias check (password typed at prompt, not in args) ---
if (-not $SkipKeytoolVerify) {
  Write-Step "Optional keytool -list (interactive password — type it at the prompt; it is NOT logged here)"
  Write-Host "Looking for alias '$KeyAlias'…"
  # No -storepass: keytool prompts securely. Do not pipe passwords.
  $listOutput = & keytool -list -keystore $KeystorePath 2>&1 | Out-String
  if ($LASTEXITCODE -ne 0) {
    Write-Host $listOutput
    Fail "keytool -list failed (wrong password or unreadable keystore). Re-run and type the store password at the prompt."
  }
  $aliasLines = $listOutput -split "`r?`n" | Where-Object {
    $_ -match [regex]::Escape($KeyAlias) -or $_ -match 'Keystore type|Keystore provider|Your keystore contains'
  }
  if ($aliasLines) {
    $aliasLines | ForEach-Object { Write-Host $_ }
  }
  else {
    Write-Host "(keytool succeeded; filtering did not find summary lines — check manually with: keytool -list -keystore `"$KeystorePath`")"
  }
  if ($listOutput -notmatch [regex]::Escape($KeyAlias)) {
    Fail "Alias '$KeyAlias' not found in keystore. Aborting."
  }
  Write-Host "Alias '$KeyAlias' found — OK"
}
else {
  Write-Host "Skipping keytool -list (SkipKeytoolVerify)."
}

# --- keystore.properties ---
Write-Step "Ensuring android/keystore.properties (gitignored)"
$propsPath = Join-Path $RepoRoot "android\keystore.properties"
$examplePath = Join-Path $RepoRoot "android\keystore.properties.example"
if (-not (Test-Path -LiteralPath $propsPath)) {
  if (-not (Test-Path -LiteralPath $examplePath)) {
    Fail "Missing example file: android/keystore.properties.example"
  }

  if ($WriteKeystoreProperties) {
    Write-Host "Writing android/keystore.properties via SecureString prompts (values are NOT printed)."
    $storeSec = Read-Host -AsSecureString "Store password (input hidden)"
    $keySec = Read-Host -AsSecureString "Key password (input hidden; often same as store)"
    $storePlain = $null
    $keyPlain = $null
    try {
      $storePlain = ConvertFrom-SecureStringPlain -Secure $storeSec
      $keyPlain = ConvertFrom-SecureStringPlain -Secure $keySec
      if ([string]::IsNullOrWhiteSpace($storePlain) -or [string]::IsNullOrWhiteSpace($keyPlain)) {
        Fail "Empty password — aborting without writing keystore.properties."
      }
      $storeFileGradle = ($KeystorePath -replace '\\', '/')
      $content = @(
        "# LOCAL ONLY — never commit this file"
        "storeFile=$storeFileGradle"
        "keyAlias=$KeyAlias"
        "storePassword=$storePlain"
        "keyPassword=$keyPlain"
      ) -join "`n"
      [System.IO.File]::WriteAllText($propsPath, $content + "`n")
      Write-Host "Wrote: $propsPath (gitignored). Contents not logged."
    }
    finally {
      if ($storePlain) { $storePlain = $null }
      if ($keyPlain) { $keyPlain = $null }
      if ($storeSec) { $storeSec.Dispose() }
      if ($keySec) { $keySec.Dispose() }
      [GC]::Collect()
    }
  }
  else {
    Write-Host ""
    Write-Host "android/keystore.properties is missing." -ForegroundColor Yellow
    Write-Host "HUMAN ACTION (passwords stay on your PC — never paste into chat):"
    Write-Host "  1) Copy-Item android\keystore.properties.example android\keystore.properties"
    Write-Host "  2) notepad android\keystore.properties"
    Write-Host "  3) Replace ***REPLACE*** for storePassword and keyPassword"
    Write-Host "  4) Confirm storeFile=C:/Users/jordy/jovatax-upload.keystore and keyAlias=jovatax"
    Write-Host "  5) Re-run this script"
    Write-Host ""
    Write-Host "Or re-run with -WriteKeystoreProperties to enter passwords via SecureString prompts"
    Write-Host "(script writes the file locally only; values are never logged)."
    Fail "keystore.properties missing — fill locally then re-run."
  }
}
else {
  Write-Host "Found: $propsPath (will not print contents)."
  $rawProps = Get-Content -LiteralPath $propsPath -Raw
  foreach ($key in @("storeFile", "keyAlias", "storePassword", "keyPassword")) {
    if ($rawProps -notmatch "(?m)^\s*$([regex]::Escape($key))\s*=") {
      Fail "android/keystore.properties missing key: $key"
    }
  }
  if ($rawProps -match "(?m)^\s*storePassword\s*=\s*\*\*\*REPLACE\*\*\*\s*$" -or
      $rawProps -match "(?m)^\s*keyPassword\s*=\s*\*\*\*REPLACE\*\*\*\s*$" -or
      $rawProps -match "(?m)^\s*storePassword\s*=\s*REPLACE_" -or
      $rawProps -match "(?m)^\s*keyPassword\s*=\s*REPLACE_") {
    Fail "android/keystore.properties still has placeholder passwords. Edit in Notepad and replace ***REPLACE***."
  }
  Write-Host "keystore.properties keys present (values not shown) — OK"
}

# Confirm ignore
Write-Step "Confirming Git ignores signing secrets"
$ignoreCheck = git check-ignore -v android/keystore.properties 2>&1
if ($LASTEXITCODE -ne 0) {
  Write-Host "WARN: git check-ignore did not match android/keystore.properties — verify .gitignore before committing anything." -ForegroundColor Yellow
}
else {
  Write-Host $ignoreCheck
}

# --- Build signed release APK ---
Write-Step "Running npm.cmd run cap:android:apk (assembleRelease)"
if (-not (Test-Path (Join-Path $RepoRoot "node_modules"))) {
  Write-Host "node_modules missing — running npm ci first…"
  $ciCode = Invoke-Npm @("ci")
  if ($ciCode -ne 0) { Fail "npm ci failed" }
}
$buildCode = Invoke-Npm @("run", "cap:android:apk")
if ($buildCode -ne 0) {
  Fail "npm run cap:android:apk failed. Fix Gradle/JDK/SDK errors and re-run. Do not paste passwords into chat."
}

$ApkPath = Join-Path $RepoRoot "android\app\build\outputs\apk\release\app-release.apk"
if (-not (Test-Path -LiteralPath $ApkPath)) {
  # Some AGP setups emit app-release-unsigned.apk when signing config is missing
  $unsignedPath = Join-Path $RepoRoot "android\app\build\outputs\apk\release\app-release-unsigned.apk"
  if (Test-Path -LiteralPath $unsignedPath) {
    Fail "Found UNSIGNED APK only: $unsignedPath`nkeystore.properties was not applied by Gradle. Fix signing config and re-run."
  }
  Fail "APK not found at expected path: $ApkPath"
}
Write-Host "APK: $ApkPath"

# --- Verify signature (no private keys) ---
Write-Step "Verifying APK signature (no private keys printed)"
$signedOk = $false
$apksigner = Find-Apksigner
if ($apksigner) {
  Write-Host "apksigner: $apksigner"
  & $apksigner verify --print-certs "$ApkPath"
  if ($LASTEXITCODE -ne 0) {
    Fail "SIGNED APK: FAIL — apksigner verify failed."
  }
  Write-Host "apksigner: PASS"
  $signedOk = $true
}
else {
  Write-Host "apksigner not found — falling back to jarsigner." -ForegroundColor Yellow
  $jarOut = & jarsigner -verify "$ApkPath" 2>&1 | Out-String
  Write-Host ($jarOut.Trim())
  if ($jarOut -match "jar is unsigned") {
    Fail "SIGNED APK: FAIL — jarsigner reports unsigned. Ensure keystore.properties is loaded by Gradle."
  }
  if ($jarOut -match "jar verified" -or $LASTEXITCODE -eq 0) {
    Write-Host "jarsigner: PASS (signed)"
    $signedOk = $true
  }
  else {
    Fail "SIGNED APK: FAIL — unexpected jarsigner output."
  }
}

if (-not $signedOk) {
  Fail "SIGNED APK: FAIL — could not verify signature."
}

# --- Package / version checks ---
Write-Step "Package / version checks (project sources)"
$expectedPackage = "be.jovatax.app"
$expectedVersionCode = "1"
$expectedVersionName = "0.1.0"

$gradleFile = Join-Path $RepoRoot "android\app\build.gradle"
$gradleText = Get-Content -LiteralPath $gradleFile -Raw
$capConfig = Get-Content -LiteralPath (Join-Path $RepoRoot "capacitor.config.json") -Raw

$pkgOk = ($gradleText -match 'applicationId\s+"be\.jovatax\.app"') -and ($capConfig -match '"appId"\s*:\s*"be\.jovatax\.app"')
$vcOk = $gradleText -match "versionCode\s+1\b"
$vnOk = $gradleText -match 'versionName\s+"0\.1\.0"'

Write-Host ("PACKAGE:      {0} (expected {1})" -f ($(if ($pkgOk) { "PASS" } else { "FAIL" }), $expectedPackage))
Write-Host ("versionCode:  {0} (expected {1})" -f ($(if ($vcOk) { "PASS" } else { "FAIL" }), $expectedVersionCode))
Write-Host ("versionName:  {0} (expected {1})" -f ($(if ($vnOk) { "PASS" } else { "FAIL" }), $expectedVersionName))
Write-Host "SIGNED APK:   PASS (local verify)"
Write-Host "APK path:     $ApkPath"
Write-Host "PLAY_STORE:   NOT REQUIRED for this sideload beta"
Write-Host ""
Write-Host "Next (HUMAN): share the signed APK privately with ~10 testers + installation guide."
Write-Host "Never commit android/keystore.properties or the .keystore file."
Write-Host "See docs/android-apk-sideload-testers.md for tester install steps."
exit 0
