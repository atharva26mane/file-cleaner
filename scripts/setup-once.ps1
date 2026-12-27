# Run ONCE on your Windows laptop. Makes the GitHub repo and your app's signing key.
# Needs Java (keytool) and GitHub CLI, logged in with: gh auth login
$ErrorActionPreference = "Stop"
$Repo = "atharva26mane/file-cleaner"
$Out = Join-Path $HOME "file-cleaner-signing-key"
$Key = Join-Path $Out "file-cleaner.jks"
$PassFile = Join-Path $Out "password.txt"

function Must($what) { if ($LASTEXITCODE -ne 0) { throw "$what did not work. Nothing else was done." } }
Get-Command gh, keytool | Out-Null
gh auth status; Must "GitHub login"

$found = gh repo list atharva26mane --limit 200 --json name --jq '.[].name'; Must "Reading your repos"
if ($found -notcontains "file-cleaner") { gh repo create $Repo --public --description "Offline file cleaner for Android"; Must "Making the repo" }

New-Item -ItemType Directory -Force $Out | Out-Null
if (-not (Test-Path $Key)) {
  $bytes = New-Object byte[] 24
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $Pass = ([BitConverter]::ToString($bytes) -replace '-', '').ToLower()
  Set-Content -Path $PassFile -Value $Pass -NoNewline -Encoding ascii
  $old = $ErrorActionPreference; $ErrorActionPreference = "Continue"   # keytool prints notes as errors
  keytool -genkeypair -keystore $Key -storetype PKCS12 -alias cleaner -keyalg RSA -keysize 4096 -validity 36500 -storepass $Pass -keypass $Pass -dname "CN=File Cleaner, C=IN" 2>&1 | Out-Null
  $ErrorActionPreference = $old
  if (-not (Test-Path $Key)) { throw "Making the key did not work." }
}
$Pass = Get-Content $PassFile -Raw
gh secret set CLEANER_KEYSTORE_BASE64 -R $Repo --body ([Convert]::ToBase64String([IO.File]::ReadAllBytes($Key))); Must "Saving the key"
gh secret set CLEANER_KEYSTORE_PASSWORD -R $Repo --body $Pass; Must "Saving the password"
Write-Host "`nDone. Keep a backup of this folder and never share it: $Out"
