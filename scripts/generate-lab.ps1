$ErrorActionPreference = 'Stop'
$outputFile = Join-Path (Split-Path -Parent $PSScriptRoot) 'lib/lab-fixture.json'
$hash = [System.Security.Cryptography.HashAlgorithmName]::SHA256
$padding = [System.Security.Cryptography.RSASignaturePadding]::Pkcs1
$hostname = 'mesa.custodia.test'
$signingDate = [DateTimeOffset]::Parse('2026-01-01T00:00:00Z')
$revocationDate = [DateTimeOffset]::Parse('2026-06-01T00:00:00Z')

function New-Authority($name, $key) {
    $request = [System.Security.Cryptography.X509Certificates.CertificateRequest]::new("CN=$name", $key, $hash, $padding)
    $request.CertificateExtensions.Add([System.Security.Cryptography.X509Certificates.X509BasicConstraintsExtension]::new($true, $true, 0, $true))
    $usage = [System.Security.Cryptography.X509Certificates.X509KeyUsageFlags]::KeyCertSign -bor [System.Security.Cryptography.X509Certificates.X509KeyUsageFlags]::CrlSign
    $request.CertificateExtensions.Add([System.Security.Cryptography.X509Certificates.X509KeyUsageExtension]::new($usage, $true))
    $request.CertificateExtensions.Add([System.Security.Cryptography.X509Certificates.X509SubjectKeyIdentifierExtension]::new($request.PublicKey, $false))
    $request.CreateSelfSigned([DateTimeOffset]::Parse('2019-01-01T00:00:00Z'), [DateTimeOffset]::Parse('2045-01-01T00:00:00Z'))
}

function New-Sample($issuer, $key, $from, $to, $serial) {
    $request = [System.Security.Cryptography.X509Certificates.CertificateRequest]::new("CN=$hostname", $key, $hash, $padding)
    $alt = [System.Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()
    $alt.AddDnsName($hostname)
    $request.CertificateExtensions.Add($alt.Build())
    $request.CertificateExtensions.Add([System.Security.Cryptography.X509Certificates.X509BasicConstraintsExtension]::new($false, $false, 0, $true))
    $request.CertificateExtensions.Add([System.Security.Cryptography.X509Certificates.X509KeyUsageExtension]::new(
        [System.Security.Cryptography.X509Certificates.X509KeyUsageFlags]::DigitalSignature, $true))
    $request.Create($issuer, [DateTimeOffset]::Parse($from), [DateTimeOffset]::Parse($to), [byte[]](18,41,$serial))
}

$rootKey = [System.Security.Cryptography.RSA]::Create(2048)
$foreignKey = [System.Security.Cryptography.RSA]::Create(2048)
$leafKey = [System.Security.Cryptography.RSA]::Create(2048)
$replacementKey = [System.Security.Cryptography.RSA]::Create(2048)
$root = New-Authority 'Custodia Digital CA de practica' $rootKey
$foreign = New-Authority 'CA ajena al laboratorio' $foreignKey
$valid = New-Sample $root $leafKey '2024-01-01T00:00:00Z' '2040-01-01T00:00:00Z' 2
$expired = New-Sample $root $leafKey '2020-01-01T00:00:00Z' '2022-01-01T00:00:00Z' 3
$untrusted = New-Sample $foreign $leafKey '2024-01-01T00:00:00Z' '2040-01-01T00:00:00Z' 4
$renewed = New-Sample $root $replacementKey '2026-06-01T00:00:00Z' '2041-01-01T00:00:00Z' 5

# Both CRLs and verification dates belong to the same fixed classroom scenario.
$builder = [System.Security.Cryptography.X509Certificates.CertificateRevocationListBuilder]::new()
$before = $builder.Build($root, 1, $revocationDate, $hash, $padding, $signingDate)
$builder.AddEntry($valid, $revocationDate, [System.Security.Cryptography.X509Certificates.X509RevocationReason]::KeyCompromise)
$after = $builder.Build($root, 2, [DateTimeOffset]::Parse('2027-01-01T00:00:00Z'), $hash, $padding, $revocationDate)
$document = 'Custodia Digital - acta de prueba. Se verifico el expediente ficticio CD-001.'
$signature = $leafKey.SignData([Text.Encoding]::UTF8.GetBytes($document), $hash, [System.Security.Cryptography.RSASignaturePadding]::Pss)

[ordered]@{
    hostname = $hostname
    root = [Convert]::ToBase64String($root.RawData)
    valid = [Convert]::ToBase64String($valid.RawData)
    expired = [Convert]::ToBase64String($expired.RawData)
    untrusted = [Convert]::ToBase64String($untrusted.RawData)
    renewed = [Convert]::ToBase64String($renewed.RawData)
    before = [Convert]::ToBase64String($before)
    after = [Convert]::ToBase64String($after)
    beforeDate = '2026-03-01T00:00:00Z'
    afterDate = '2026-09-01T00:00:00Z'
    document = $document
    signature = [Convert]::ToBase64String($signature)
} | ConvertTo-Json | Set-Content -LiteralPath $outputFile -Encoding utf8NoBOM

foreach ($item in @($valid, $expired, $untrusted, $renewed, $root, $foreign, $leafKey, $rootKey, $foreignKey, $replacementKey)) {
    $item.Dispose()
}
