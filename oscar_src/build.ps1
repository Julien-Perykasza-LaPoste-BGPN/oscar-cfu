$ErrorActionPreference = "Stop"
$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$out = Join-Path $PSScriptRoot "..\OSCAR_v1\OSCAR.exe"

& $csc /nologo /target:winexe /optimize+ /out:$out `
    /resource:"$PSScriptRoot\index.html,index.html" `
    /resource:"$PSScriptRoot\cfu-schema.js,cfu-schema.js" `
    /resource:"$PSScriptRoot\cfu.js,cfu.js" `
    /reference:System.dll /reference:System.Xml.dll /reference:System.Windows.Forms.dll `
    "$PSScriptRoot\Program.cs"
if ($LASTEXITCODE -ne 0) { throw "Echec de la compilation" }
Write-Output "OSCAR.exe genere : $((Resolve-Path $out).Path)"
