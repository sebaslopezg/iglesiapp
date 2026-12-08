param(
    [Parameter(Mandatory = $true)]
    [string]$InputJson,

    [Parameter(Mandatory = $true)]
    [string]$OutputJson,

    [string]$Language = "es-ES"
)

$ErrorActionPreference = "Stop"

function Resolve-FullPath {
    param([Parameter(Mandatory = $true)][string]$PathValue)

    if ([System.IO.Path]::IsPathRooted($PathValue)) {
        return [System.IO.Path]::GetFullPath($PathValue)
    }
    $baseDir = (Get-Location).ProviderPath
    return [System.IO.Path]::GetFullPath((Join-Path -Path $baseDir -ChildPath $PathValue))
}

function Get-ExceptionMessage {
    param($Exception)

    $curr = $Exception
    while ($null -ne $curr.InnerException) {
        $curr = $curr.InnerException
    }
    return $curr.Message
}

function Wait-WinRtTask {
    param(
        [Parameter(Mandatory = $true)]$WinRtOperation,
        [Parameter(Mandatory = $true)][System.Reflection.MethodInfo]$AsTaskMethod
    )

    $netTask = $AsTaskMethod.Invoke($null, @($WinRtOperation))
    $netTask.Wait(-1) | Out-Null
    return $netTask.Result
}

$inputFullPath = Resolve-FullPath -PathValue $InputJson
$outputFullPath = Resolve-FullPath -PathValue $OutputJson

if (-not (Test-Path -LiteralPath $inputFullPath)) {
    throw "Input JSON file not found: $inputFullPath"
}

Add-Type -AssemblyName System.Runtime.WindowsRuntime
Add-Type -AssemblyName System.Web.Extensions

$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Storage.FileAccessMode, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapPixelFormat, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapAlphaMode, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Media.Ocr, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrResult, Windows.Media.Ocr, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]

# Pre-bind generic AsTask<T> methods once to avoid reflection overhead per image.
$asTaskGeneric = [System.WindowsRuntimeSystemExtensions].GetMethods() |
    Where-Object {
        $_.Name -eq 'AsTask' -and
        $_.IsGenericMethodDefinition -and
        $_.GetParameters().Count -eq 1 -and
        $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
    } |
    Select-Object -First 1

if ($null -eq $asTaskGeneric) {
    throw "Could not locate System.WindowsRuntimeSystemExtensions.AsTask<T>."
}

$asTaskStorageFile = $asTaskGeneric.MakeGenericMethod([Windows.Storage.StorageFile])
$asTaskStream = $asTaskGeneric.MakeGenericMethod([Windows.Storage.Streams.IRandomAccessStream])
$asTaskDecoder = $asTaskGeneric.MakeGenericMethod([Windows.Graphics.Imaging.BitmapDecoder])
$asTaskBitmap = $asTaskGeneric.MakeGenericMethod([Windows.Graphics.Imaging.SoftwareBitmap])
$asTaskOcr = $asTaskGeneric.MakeGenericMethod([Windows.Media.Ocr.OcrResult])

$langObj = New-Object Windows.Globalization.Language -ArgumentList $Language
if (-not [Windows.Media.Ocr.OcrEngine]::IsLanguageSupported($langObj)) {
    $available = ([Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages | ForEach-Object { $_.LanguageTag }) -join ", "
    throw "OCR language '$Language' is not supported. Available: $available"
}

$ocrEngine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($langObj)
if ($null -eq $ocrEngine) {
    throw "Failed to initialize OcrEngine for language '$Language'."
}

$serializer = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$serializer.MaxJsonLength = [int]::MaxValue
$serializer.RecursionLimit = 64

$rawJson = [System.IO.File]::ReadAllText($inputFullPath, [System.Text.Encoding]::UTF8)
$parsedInput = $serializer.DeserializeObject($rawJson)

$items = New-Object 'System.Collections.Generic.List[object]'
if ($null -ne $parsedInput) {
    if ($parsedInput -is [System.Collections.IDictionary]) {
        $items.Add($parsedInput)
    } else {
        foreach ($item in $parsedInput) {
            $items.Add($item)
        }
    }
}

$results = New-Object 'System.Collections.Generic.List[object]'

foreach ($item in $items) {
    $entryId = [string]$item["id"]
    $rawImagePath = [string]$item["path"]

    $entry = New-Object 'System.Collections.Generic.Dictionary[string, object]'
    $entry["id"] = $entryId
    $entry["width"] = 0
    $entry["height"] = 0
    $entry["error"] = $null
    $entryLines = New-Object 'System.Collections.Generic.List[object]'
    $entry["lines"] = $entryLines

    $stream = $null
    $softwareBitmap = $null
    $convertedBitmap = $null

    try {
        $imageFullPath = Resolve-FullPath -PathValue $rawImagePath
        if (-not (Test-Path -LiteralPath $imageFullPath)) {
            throw "Image file not found: $imageFullPath"
        }

        $storageFile = Wait-WinRtTask -WinRtOperation ([Windows.Storage.StorageFile]::GetFileFromPathAsync($imageFullPath)) -AsTaskMethod $asTaskStorageFile
        $stream = Wait-WinRtTask -WinRtOperation ($storageFile.OpenAsync([Windows.Storage.FileAccessMode]::Read)) -AsTaskMethod $asTaskStream
        $decoder = Wait-WinRtTask -WinRtOperation ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) -AsTaskMethod $asTaskDecoder
        $softwareBitmap = Wait-WinRtTask -WinRtOperation ($decoder.GetSoftwareBitmapAsync()) -AsTaskMethod $asTaskBitmap

        $entry["width"] = [int]$softwareBitmap.PixelWidth
        $entry["height"] = [int]$softwareBitmap.PixelHeight

        if (
            $softwareBitmap.BitmapPixelFormat -ne [Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8 -and
            $softwareBitmap.BitmapPixelFormat -ne [Windows.Graphics.Imaging.BitmapPixelFormat]::Gray8
        ) {
            $convertedBitmap = [Windows.Graphics.Imaging.SoftwareBitmap]::Convert(
                $softwareBitmap,
                [Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8,
                [Windows.Graphics.Imaging.BitmapAlphaMode]::Premultiplied
            )
            $ocrBitmap = $convertedBitmap
        } else {
            $ocrBitmap = $softwareBitmap
        }

        $ocrResult = Wait-WinRtTask -WinRtOperation ($ocrEngine.RecognizeAsync($ocrBitmap)) -AsTaskMethod $asTaskOcr

        foreach ($line in $ocrResult.Lines) {
            $wordList = New-Object 'System.Collections.Generic.List[object]'
            $minX = [double]::PositiveInfinity
            $minY = [double]::PositiveInfinity
            $maxX = [double]::NegativeInfinity
            $maxY = [double]::NegativeInfinity

            foreach ($word in $line.Words) {
                $rect = $word.BoundingRect
                $wx = [Math]::Round([double]$rect.X, 2)
                $wy = [Math]::Round([double]$rect.Y, 2)
                $ww = [Math]::Round([double]$rect.Width, 2)
                $wh = [Math]::Round([double]$rect.Height, 2)

                if ($wx -lt $minX) { $minX = $wx }
                if ($wy -lt $minY) { $minY = $wy }
                if (($wx + $ww) -gt $maxX) { $maxX = $wx + $ww }
                if (($wy + $wh) -gt $maxY) { $maxY = $wy + $wh }

                $wordDict = New-Object 'System.Collections.Generic.Dictionary[string, object]'
                $wordDict["text"] = [string]$word.Text
                $wordDict["x"] = $wx
                $wordDict["y"] = $wy
                $wordDict["w"] = $ww
                $wordDict["h"] = $wh
                $wordList.Add($wordDict)
            }

            $lineDict = New-Object 'System.Collections.Generic.Dictionary[string, object]'
            $lineDict["text"] = [string]$line.Text
            if ($wordList.Count -gt 0) {
                $lineDict["x"] = [Math]::Round($minX, 2)
                $lineDict["y"] = [Math]::Round($minY, 2)
                $lineDict["w"] = [Math]::Round($maxX - $minX, 2)
                $lineDict["h"] = [Math]::Round($maxY - $minY, 2)
            } else {
                $lineDict["x"] = 0.0
                $lineDict["y"] = 0.0
                $lineDict["w"] = 0.0
                $lineDict["h"] = 0.0
            }
            $lineDict["words"] = $wordList
            $entryLines.Add($lineDict)
        }
    } catch {
        $entry["error"] = Get-ExceptionMessage -Exception $_.Exception
    } finally {
        if ($null -ne $convertedBitmap) { $convertedBitmap.Dispose() }
        if ($null -ne $softwareBitmap) { $softwareBitmap.Dispose() }
        if ($null -ne $stream) { $stream.Dispose() }
    }

    $results.Add($entry)
}

$outputDir = [System.IO.Path]::GetDirectoryName($outputFullPath)
if (-not [string]::IsNullOrEmpty($outputDir) -and -not (Test-Path -LiteralPath $outputDir)) {
    $null = New-Item -ItemType Directory -Path $outputDir -Force
}

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$jsonOutput = ConvertTo-Json -InputObject $results -Depth 8 -Compress
[System.IO.File]::WriteAllText($outputFullPath, $jsonOutput, $utf8NoBom)
