# PDF를 쪽마다 그림으로 바꿔요. 윈도에 들어 있는 기능만 써서 따로 설치할 것이 없어요.
# 쓰는 법: powershell -ExecutionPolicy Bypass -File tools\pdf-pages.ps1 -Pdf 자료.pdf -Out ..\resonance-sci1\handouts\rock -Title "암석 자료"
param([Parameter(Mandatory)][string]$Pdf, [Parameter(Mandatory)][string]$Out, [string]$Title = '', [int]$Long = 1800)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapEncoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$methods = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
$forValue = $methods | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
$forAction = $methods | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' } | Select-Object -First 1
function Wait-Value($op, [type]$type) { $t = $forValue.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(); $t.Result }
function Wait-Action($op) { $forAction.Invoke($null, @($op)).Wait() }

$file = Wait-Value ([Windows.Storage.StorageFile]::GetFileFromPathAsync((Resolve-Path -LiteralPath $Pdf).ProviderPath)) ([Windows.Storage.StorageFile])
$doc = Wait-Value ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($file)) ([Windows.Data.Pdf.PdfDocument])
$null = New-Item -ItemType Directory -Force -Path $Out
$dir = (Resolve-Path -LiteralPath $Out).ProviderPath
$id = Split-Path $dir -Leaf
if (Get-ChildItem -LiteralPath $dir -Filter *.jpg) { throw "이 폴더에 이미 그림이 있어요: $dir (다른 폴더 이름을 쓰거나 먼저 비워 주세요)" }
$total = 0
for ($i = 0; $i -lt $doc.PageCount; $i++) {
  $page = $doc.GetPage($i)
  $o = New-Object Windows.Data.Pdf.PdfPageRenderOptions
  $o.BitmapEncoderId = [Windows.Graphics.Imaging.BitmapEncoder]::JpegEncoderId
  if ($page.Size.Width -ge $page.Size.Height) { $o.DestinationWidth = $Long } else { $o.DestinationHeight = $Long }
  $mem = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
  Wait-Action ($page.RenderToStreamAsync($mem, $o))
  $in = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($mem.GetInputStreamAt(0))
  $to = [System.IO.File]::Create((Join-Path $dir "$($i + 1).jpg"))
  $in.CopyTo($to); $total += $to.Length; $to.Close(); $in.Close(); $page.Dispose()
}
$pages = (1..$doc.PageCount | ForEach-Object { "`"handouts/$id/$_.jpg`"" }) -join ', '
if (-not $Title) { $Title = [System.IO.Path]::GetFileNameWithoutExtension($Pdf) }
"$($doc.PageCount)쪽, 모두 $([math]::Round($total / 1MB, 1))MB"
"course.json의 handouts에 넣을 줄:"
"{ `"id`": `"$id`", `"title`": `"$Title`", `"pages`": [$pages] }"
