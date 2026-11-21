$ErrorActionPreference = "Stop"
$namespace = "http://www.w3.org/2001/XMLSchema"
$types = @{}
$source = Join-Path $PSScriptRoot "..\schema_doc_budg_V118\SchemaDocBudg"
Get-ChildItem -LiteralPath $source -Filter "*.xsd" | ForEach-Object {
    $document = New-Object System.Xml.XmlDocument
    $document.Load($_.FullName)
    foreach ($node in $document.DocumentElement.ChildNodes) {
        if ($node.NamespaceURI -eq $namespace -and @("complexType", "simpleType") -contains $node.LocalName) {
            $types[$node.GetAttribute("name")] = $node
        }
    }
}

function Get-Documentation($node) {
    if (-not $node) { return "" }
    return [Net.WebUtility]::HtmlDecode(($node.InnerText -replace "<[^>]*>", " " -replace "\s+", " ")).Trim()
}

function Get-FieldMetadata($element) {
    $type = $types[$element.GetAttribute("type")]
    $manager = New-Object System.Xml.XmlNamespaceManager($element.OwnerDocument.NameTable)
    $manager.AddNamespace("xs", $namespace)
    $manager.AddNamespace("z", "odm:enrichissement")
    $label = Get-Documentation ($element.SelectSingleNode("xs:annotation/xs:documentation/z:libelle", $manager))
    if (-not $label) { $label = Get-Documentation ($element.SelectSingleNode("xs:annotation/xs:documentation", $manager)) }
    if (-not $label) { $label = $element.GetAttribute("name") }
    $field = [ordered]@{
        name = $element.GetAttribute("name")
        label = $label
        required = ($element.GetAttribute("minOccurs") -ne "0")
        type = $element.GetAttribute("type")
    }
    if ($type) {
        $children = @($type.SelectNodes("xs:sequence/xs:element", $manager))
        if ($children.Count -gt 0) {
            $field.children = @($children | ForEach-Object { Get-FieldMetadata $_ })
            $field.max = $element.GetAttribute("maxOccurs")
            return $field
        }
        $restriction = $type.SelectSingleNode('xs:attribute[@name="V"]/xs:simpleType/xs:restriction', $manager)
        if (-not $restriction) {
            $attribute = $type.SelectSingleNode('xs:attribute[@name="V"]', $manager)
            if ($attribute) {
                $simple = $types[$attribute.GetAttribute("type")]
                if ($simple) { $restriction = $simple.SelectSingleNode("xs:restriction", $manager) }
            }
        }
        if ($restriction) {
            $field.base = $restriction.GetAttribute("base")
            $values = @($restriction.SelectNodes("xs:enumeration", $manager))
            if ($values.Count -gt 0) {
                $field.options = @($values | ForEach-Object {
                    $description = Get-Documentation ($_.SelectSingleNode("xs:annotation/xs:documentation", $manager))
                    if (-not $description) { $description = $_.GetAttribute("value") }
                    @{ value = $_.GetAttribute("value"); label = $description }
                })
            }
            foreach ($facet in @("maxLength", "minLength", "fractionDigits", "totalDigits", "pattern", "minInclusive", "maxInclusive")) {
                $item = $restriction.SelectSingleNode("xs:$facet", $manager)
                if ($item) { $field[$facet] = $item.GetAttribute("value") }
            }
        }
    }
    return $field
}

$manager = New-Object System.Xml.XmlNamespaceManager($types["TAnnexes"].OwnerDocument.NameTable)
$manager.AddNamespace("xs", $namespace)
$result = [ordered]@{
    annexes = @($types["TAnnexes"].SelectNodes("xs:sequence/xs:element", $manager) | ForEach-Object { Get-FieldMetadata $_ })
}
foreach ($entry in @(@("header", "TEnTeteDocBudgetaire"), @("budget", "TEnTeteBudget"), @("block", "TBlocBudget"), @("line", "TLigneBudget"))) {
    $result[$entry[0]] = @($types[$entry[1]].SelectNodes("xs:sequence/xs:element", $manager) |
        Where-Object { $_.GetAttribute("name") -ne "PJRef" } | ForEach-Object { Get-FieldMetadata $_ })
}
$json = $result | ConvertTo-Json -Depth 30 -Compress
$content = "// Generated from SchemaDocBudg XSD V118; field order, types and labels follow the local schemas.`r`nconst cfuSchema = $json;`r`n"
[IO.File]::WriteAllText((Join-Path $PSScriptRoot "cfu-schema.js"), $content, (New-Object Text.UTF8Encoding($false)))
Write-Output "CFU metadata generated: $($result.annexes.Count) annex definitions."
