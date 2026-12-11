param(
    [string]$Source = "https://odm-budgetaire.org/composants/normes/2025/M57/M57_A/planDeCompte.xml",
    [string]$Destination = (Join-Path $PSScriptRoot "bp-plan.js")
)
# Genere bp-plan.js : chapitres et comptes budgetaires par nature du plan de comptes ODM (M57 abregee),
# avec le chapitre de vote de chaque compte en depense (DR) et en recette (RR).
$ErrorActionPreference = "Stop"
$document = New-Object System.Xml.XmlDocument
if ($Source -match "^https?://") {
    $temp = Join-Path ([IO.Path]::GetTempPath()) "planDeCompte.xml"
    Invoke-WebRequest -Uri $Source -OutFile $temp -UseBasicParsing
    $document.Load($temp)
    Remove-Item $temp
} else {
    $document.Load($Source)
}
$nature = $document.SelectSingleNode("/Nomenclature/Nature")
$exercise = $document.DocumentElement.GetAttribute("Exer")

$chapters = [ordered]@{}
foreach ($chapter in $nature.SelectNodes("Chapitres/Chapitre")) {
    $chapters[$chapter.GetAttribute("Code")] = @($chapter.GetAttribute("Section"), $chapter.GetAttribute("Libelle"))
}

$accounts = New-Object System.Collections.Generic.List[object]
$seen = @{}
foreach ($account in $nature.SelectNodes("Comptes//Compte")) {
    $code = $account.GetAttribute("Code")
    foreach ($sense in @(@("D", "DR"), @("R", "RR"))) {
        $chapter = $account.GetAttribute($sense[1])
        if ($chapter -and $chapters.Contains($chapter) -and -not $seen.ContainsKey("$code|$($sense[0])")) {
            $seen["$code|$($sense[0])"] = $true
            $accounts.Add(@($code, $sense[0], $chapter, $account.GetAttribute("Libelle").Trim()))
        }
    }
}

$json = @{ exercise = $exercise; chapters = $chapters; accounts = $accounts } | ConvertTo-Json -Depth 5 -Compress
$content = "// Genere par generate-bp-plan.ps1 a partir du plan de comptes ODM M57_A $exercise ; ne pas modifier a la main.`nconst bpPlan = $json;`n"
[IO.File]::WriteAllText($Destination, $content, (New-Object System.Text.UTF8Encoding($false)))
Write-Output "$Destination genere : $($accounts.Count) comptes, $($chapters.Count) chapitres."
