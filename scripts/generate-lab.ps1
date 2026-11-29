$ErrorActionPreference = 'Stop'
$outputFile = Join-Path (Split-Path -Parent $PSScriptRoot) 'lib/lab-fixture.json'
$rootKey = [System.Security.Cryptography.RSA]::Create(2048)
$leafKey = [System.Security.Cryptography.RSA]::Create(2048)
$hash = [System.Security.Cryptography.HashAlgorithmName]::SHA256
$padding = [System.Security.Cryptography.RSASignaturePadding]::Pkcs1
$rootRequest = [System.Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=Custodia Digital CA de laboratorio', $rootKey, $hash, $padding)
$rootRequest.CertificateExtensions.Add([System.Security.Cryptography.X509Certificates.X509BasicConstraintsExtension]::new($true,$true,0,$true))
$rootRequest.CertificateExtensions.Add([System.Security.Cryptography.X509Certificates.X509KeyUsageExtension]::new([System.Security.Cryptography.X509Certificates.X509KeyUsageFlags]::KeyCertSign,$true))
$root = $rootRequest.CreateSelfSigned([DateTimeOffset]::Parse('2019-01-01T00:00:00Z'),[DateTimeOffset]::Parse('2045-01-01T00:00:00Z'))
$leafRequest = [System.Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=mesa.custodia.test',$leafKey,$hash,$padding)
$alt = [System.Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()
$alt.AddDnsName('mesa.custodia.test')
$leafRequest.CertificateExtensions.Add($alt.Build())
$leafRequest.CertificateExtensions.Add([System.Security.Cryptography.X509Certificates.X509BasicConstraintsExtension]::new($false,$false,0,$true))
$valid = $leafRequest.Create($root,[DateTimeOffset]::Parse('2024-01-01T00:00:00Z'),[DateTimeOffset]::Parse('2040-01-01T00:00:00Z'),[byte[]](18,41,2))
$expired = $leafRequest.Create($root,[DateTimeOffset]::Parse('2020-01-01T00:00:00Z'),[DateTimeOffset]::Parse('2022-01-01T00:00:00Z'),[byte[]](18,41,3))
$document = 'Custodia Digital - acta de prueba. Se verifico el expediente ficticio CD-001.'
$signature = $leafKey.SignData([Text.Encoding]::UTF8.GetBytes($document),$hash,[System.Security.Cryptography.RSASignaturePadding]::Pss)
$result = [ordered]@{
  hostname='mesa.custodia.test'
  root=[Convert]::ToBase64String($root.RawData)
  valid=[Convert]::ToBase64String($valid.RawData)
  expired=[Convert]::ToBase64String($expired.RawData)
  document=$document
  signature=[Convert]::ToBase64String($signature)
}
$result | ConvertTo-Json | Set-Content -LiteralPath $outputFile -Encoding utf8NoBOM
foreach ($item in @($valid,$expired,$root,$leafKey,$rootKey)) { $item.Dispose() }

