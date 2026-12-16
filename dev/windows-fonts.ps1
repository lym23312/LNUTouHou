$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName PresentationCore

function Test-FontCoverage($map, [string]$sample) {
    $covered = 0
    foreach ($char in $sample.ToCharArray()) {
        if ($map.ContainsKey([int]$char)) { $covered++ }
    }
    return $covered -ge ($sample.Length * 0.65)
}

function Get-FontGroup($map, [string]$name) {
    if ($name -eq 'SimSun-PUA') { return 'extended' }
    if (!$map.ContainsKey(0x4E00) -and !$map.ContainsKey(0x4E2D) -and !$map.ContainsKey(0x3042)) {
        foreach ($point in 0x20000,0x21000,0x22000,0x23000,0x30000,0x31000,0x31350) {
            if ($map.ContainsKey($point)) { return 'extended' }
        }
        return
    }

    $simplified = Test-FontCoverage $map '东汉龙语这会体书门发见风云时过还画个变里说实观处样无'
    $japanese = (Test-FontCoverage $map 'あいうえおかきくけこカタカナガザッぱぴぇを') -and
                (Test-FontCoverage $map '広沢駅読桜図学竜仏楽県気辺満売芸円帰戦訳鉄価発体変絵観庁')
    if ($japanese -and $simplified) { return 'both' }
    if ($japanese) { return 'ja' }
    if ($simplified) { return 'zh' }
    if ((Test-FontCoverage $map '東漢龍語這會體書門發見風雲時過還畫個變裡說實觀處樣無') -and
        !(Test-FontCoverage $map '한글가나다라마바사')) { return 'zh' }
}

$catalog = @{}
foreach ($family in [System.Windows.Media.Fonts]::SystemFontFamilies) {
    foreach ($face in $family.GetTypefaces()) {
        if ($face.IsBoldSimulated -or $face.IsObliqueSimulated) { continue }
        $glyphs = $null
        if (!$face.TryGetGlyphTypeface([ref]$glyphs)) { continue }
        $name = $family.Source
        $group = Get-FontGroup $glyphs.CharacterToGlyphMap $name
        if (!$group) { continue }

        $weight = $face.Weight.ToOpenTypeWeight()
        $key = "$name|$weight"
        $names = @($name) + @($family.FamilyNames.Values) + @($glyphs.FamilyNames.Values)
        $names += @($glyphs.Win32FamilyNames.Values)
        if ($catalog.ContainsKey($key)) { $names += $catalog[$key].aliases }
        $aliases = @($names | Select-Object -Unique)
        $local = @($aliases -match '[\p{IsCJKUnifiedIdeographs}\p{IsHiragana}\p{IsKatakana}]')
        $marked = @($local -match '非商[用业業]')
        $label = if ($marked) { $marked[0] } elseif ($local) { $local[0] } else { $name }
        $catalog[$key] = [PSCustomObject]@{
            family = $name
            weight = $weight
            label = $label
            group = $group
            aliases = $aliases
        }
    }
}

$entries = @($catalog.Values | Sort-Object family, weight)
ConvertTo-Json -InputObject $entries -Depth 3 -Compress
