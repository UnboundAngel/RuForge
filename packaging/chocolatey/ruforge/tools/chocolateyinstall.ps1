$ErrorActionPreference = 'Stop'

$packageArgs = @{
  packageName    = $env:ChocolateyPackageName
  fileType       = 'exe'
  url64bit       = 'https://github.com/UnboundAngel/RuForge/releases/download/v0.13.0/RuForge_0.13.0_x64-setup.exe'
  checksum64     = '5c19faaf4ebf5b398e8508d46dad02d7196ee57303db319c9bf6c1624cd3fb59'
  checksumType64 = 'sha256'
  silentArgs     = '/S'
  validExitCodes = @(0)
  softwareName   = 'RuForge*'
}

Install-ChocolateyPackage @packageArgs
