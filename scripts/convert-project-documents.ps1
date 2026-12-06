param([string]$SourceDirectory = 'E:/tournament', [string[]]$Documents = @('Dev_Backend_Work_Package_v2.5', 'Dev_Frontend_Work_Package_v2.5', 'Tournament_Platform_System_Specification_v2.5'))
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$projectRoot = Split-Path $PSScriptRoot -Parent
foreach ($name in $documents) {
  $archive = [System.IO.Compression.ZipFile]::OpenRead((Join-Path $SourceDirectory "$name.docx"))
  try {
    $reader = [System.IO.StreamReader]::new($archive.GetEntry('word/document.xml').Open())
    try { [xml]$document = $reader.ReadToEnd() } finally { $reader.Dispose() }
    $ns = [System.Xml.XmlNamespaceManager]::new($document.NameTable)
    $ns.AddNamespace('w', 'http://schemas.openxmlformats.org/wordprocessingml/2006/main')
    $ns.AddNamespace('a', 'http://schemas.openxmlformats.org/drawingml/2006/main')
    $ns.AddNamespace('r', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships')
    $relationships = @{}
    $relEntry = $archive.GetEntry('word/_rels/document.xml.rels')
    if ($relEntry) {
      $reader = [System.IO.StreamReader]::new($relEntry.Open())
      try { [xml]$rels = $reader.ReadToEnd() } finally { $reader.Dispose() }
      foreach ($rel in $rels.DocumentElement.ChildNodes) { $relationships[$rel.Id] = $rel.Target }
    }
    $assetRelative = "assets/$($name.ToLower().Replace('_', '-'))"
    $assetDirectory = Join-Path $projectRoot "docs/$assetRelative"
    $images = 0
    function ParagraphText($paragraph) {
      $result = [System.Text.StringBuilder]::new()
      foreach ($node in $paragraph.SelectNodes('.//w:t | .//w:tab | .//w:br | .//a:blip', $ns)) {
        if ($node.LocalName -eq 't') { [void]$result.Append($node.InnerText) }
        elseif ($node.LocalName -eq 'tab') { [void]$result.Append('    ') }
        elseif ($node.LocalName -eq 'br') { [void]$result.Append('<br>') }
        else {
          $id = $node.GetAttribute('embed', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships')
          $target = $relationships[$id]
          if ($target) {
            $entryName = 'word/' + $target.TrimStart('/')
            $entry = $archive.GetEntry($entryName)
            if ($entry) {
              [void][System.IO.Directory]::CreateDirectory($assetDirectory)
              $filename = [System.IO.Path]::GetFileName($target)
              [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, (Join-Path $assetDirectory $filename), $true)
              [void]$result.Append(" ![Diagram]($assetRelative/$filename) ")
              $script:images++
            }
          }
        }
      }
      return $result.ToString()
    }
    $lines = [System.Collections.Generic.List[string]]::new()
    $paragraphCount = 0
    $tableCount = 0
    foreach ($block in $document.SelectNodes('//w:body/*', $ns)) {
      if ($block.LocalName -eq 'p') {
        $text = ParagraphText $block
        if (!$text.Trim()) { continue }
        $paragraphCount++
        $style = $block.SelectSingleNode('w:pPr/w:pStyle', $ns)
        $styleName = if ($style) { $style.GetAttribute('val', $ns.LookupNamespace('w')) } else { '' }
        if ($styleName -match '(?i)heading([1-6])') { $text = ('#' * [int]$Matches[1]) + ' ' + $text }
        elseif ($styleName -eq 'Title') { $text = '# ' + $text }
        elseif ($block.SelectSingleNode('w:pPr/w:numPr', $ns)) { $text = '- ' + $text }
        $lines.Add($text)
        $lines.Add('')
      } elseif ($block.LocalName -eq 'tbl') {
        $tableCount++
        $rows = @()
        $maxColumns = 0
        foreach ($row in $block.SelectNodes('w:tr', $ns)) {
          $cells = @()
          foreach ($cell in $row.SelectNodes('w:tc', $ns)) {
            $parts = @($cell.SelectNodes('.//w:p', $ns) | ForEach-Object { ParagraphText $_ })
            $cells += (($parts -join '<br>').Replace('|', '\|'))
          }
          $maxColumns = [Math]::Max($maxColumns, $cells.Count)
          $rows += ,$cells
        }
        $index = 0
        foreach ($row in $rows) {
          $padded = @($row) + @('' ) * ($maxColumns - $row.Count)
          $lines.Add('| ' + ($padded -join ' | ') + ' |')
          if ($index -eq 0) { $lines.Add('| ' + (@('---') * $maxColumns -join ' | ') + ' |') }
          $index++
        }
        $lines.Add('')
      }
    }
    $output = Join-Path $projectRoot "docs/$name.md"
    [System.IO.File]::WriteAllText($output, ($lines -join "`n"), [System.Text.UTF8Encoding]::new($false))
    Write-Output "$name : paragraphs=$paragraphCount tables=$tableCount images=$images"
    # Verify every Word text run survives conversion (table separators are escaped).
    $rendered = ($lines -join "`n").Replace('\|', '|')
    $missing = @($document.SelectNodes('//w:body//w:t', $ns) | Where-Object { $_.InnerText.Trim() -and !$rendered.Contains($_.InnerText) })
    if ($missing.Count) { throw "Text coverage failed for $name : $($missing.Count) runs" }
    $cursor = 0
    foreach ($run in $document.SelectNodes('//w:body//w:t', $ns)) {
      if (!$run.InnerText.Trim()) { continue }
      $position = $rendered.IndexOf($run.InnerText, $cursor, [System.StringComparison]::Ordinal)
      if ($position -lt 0) { throw "Ordered text coverage failed for $name" }
      $cursor = $position + $run.InnerText.Length
    }
    Write-Output 'Text coverage: all body text runs retained in source order'
  } finally { $archive.Dispose() }
}
