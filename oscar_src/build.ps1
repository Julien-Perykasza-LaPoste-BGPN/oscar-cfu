$ErrorActionPreference = "Stop"
$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$out = Join-Path $PSScriptRoot "..\OSCAR_v1\OSCAR.exe"

& $csc /nologo /target:winexe /optimize+ /out:$out `
    /win32icon:"$PSScriptRoot\favicon.ico" `
    /resource:"$PSScriptRoot\favicon.ico,favicon.ico" `
    /resource:"$PSScriptRoot\logo-oscar.png,logo-oscar.png" `
    /resource:"$PSScriptRoot\logo-oscar-complet.png,logo-oscar-complet.png" `
    /resource:"$PSScriptRoot\index.html,index.html" `
    /resource:"$PSScriptRoot\a11y.js,a11y.js" `
    /resource:"$PSScriptRoot\cfu-schema.js,cfu-schema.js" `
    /resource:"$PSScriptRoot\cfu.js,cfu.js" `
    /resource:"$PSScriptRoot\bp-plan.js,bp-plan.js" `
    /resource:"$PSScriptRoot\m57-imputations.js,m57-imputations.js" `
    /resource:"$PSScriptRoot\bp.js,bp.js" `
    /resource:"$PSScriptRoot\historique.js,historique.js" `
    /resource:"$PSScriptRoot\suivi.js,suivi.js" `
    /resource:"$PSScriptRoot\bureau.js,bureau.js" `
    /resource:"$PSScriptRoot\outils.js,outils.js" `
    /reference:System.dll /reference:System.Xml.dll /reference:System.Windows.Forms.dll /reference:System.Management.dll /reference:System.Web.Extensions.dll `
    "$PSScriptRoot\Program.cs" "$PSScriptRoot\PipeHost.cs"
if ($LASTEXITCODE -ne 0) { throw "Echec de la compilation" }
Write-Output "OSCAR.exe genere : $((Resolve-Path $out).Path)"
