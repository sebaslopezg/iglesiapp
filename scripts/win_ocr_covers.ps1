[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$InputJson,

    [Parameter(Mandatory = $true)]
    [string]$OutputJson,

    [Parameter(Mandatory = $false)]
    [string]$Language = "es-ES"
)

$ErrorActionPreference = "Stop"

function Resolve-FullPath {
    param([string]$PathValue)
    return [System.IO.Path]::GetFullPath([System.IO.Path]::Combine($PWD.Path, $PathValue))
}

Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Runtime.WindowsRuntime

$null = [Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Media.Ocr, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapPixelFormat, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapAlphaMode, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.DataWriter, Windows.Storage.Streams, ContentType = WindowsRuntime]

if (-not ("Iglesiapp.Ocr.CoverPreprocessor" -as [type])) {
    $drawingAssembly = [System.Drawing.Bitmap].Assembly.Location
    $csharpSource = @'
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

namespace Iglesiapp.Ocr
{
    public static class CoverPreprocessor
    {
        public static byte[][] BuildVariantPngs(string imagePath, int maxDimension)
        {
            if (string.IsNullOrEmpty(imagePath))
            {
                throw new ArgumentException("Image path is empty.");
            }
            if (!File.Exists(imagePath))
            {
                throw new FileNotFoundException("Image file not found.", imagePath);
            }

            const int margin = 24;
            const double baseScale = 3.0;

            using (Bitmap source = (Bitmap)Bitmap.FromFile(imagePath))
            {
                int imgW = source.Width;
                int imgH = source.Height;

                int cropX = (int)Math.Round(imgW * 0.11);
                int cropY = (int)Math.Round(imgH * 0.82);
                int cropW = (int)Math.Round(imgW * 0.60);
                int cropH = (int)Math.Round(imgH * 0.15);

                if (cropX < 0) cropX = 0;
                if (cropY < 0) cropY = 0;
                if (cropX >= imgW) cropX = Math.Max(0, imgW - 1);
                if (cropY >= imgH) cropY = Math.Max(0, imgH - 1);
                if (cropX + cropW > imgW) cropW = imgW - cropX;
                if (cropY + cropH > imgH) cropH = imgH - cropY;
                if (cropW < 1) cropW = 1;
                if (cropH < 1) cropH = 1;

                double scale = baseScale;
                if (maxDimension > margin * 2)
                {
                    int available = maxDimension - (margin * 2);
                    double limitScale = Math.Min((double)available / cropW, (double)available / cropH);
                    if (limitScale < scale)
                    {
                        scale = limitScale;
                    }
                }

                int scaledW = Math.Max(1, (int)Math.Round(cropW * scale));
                int scaledH = Math.Max(1, (int)Math.Round(cropH * scale));
                int outW = scaledW + (margin * 2);
                int outH = scaledH + (margin * 2);

                using (Bitmap scaledCrop = new Bitmap(scaledW, scaledH, PixelFormat.Format24bppRgb))
                {
                    using (Graphics g = Graphics.FromImage(scaledCrop))
                    using (ImageAttributes ia = new ImageAttributes())
                    {
                        g.Clear(Color.White);
                        g.CompositingMode = CompositingMode.SourceOver;
                        g.CompositingQuality = CompositingQuality.HighQuality;
                        g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                        g.SmoothingMode = SmoothingMode.HighQuality;
                        g.PixelOffsetMode = PixelOffsetMode.HighQuality;
                        // Prevents GDI+ bicubic sampling from introducing dark border fringes.
                        ia.SetWrapMode(WrapMode.TileFlipXY);

                        Rectangle destRect = new Rectangle(0, 0, scaledW, scaledH);
                        g.DrawImage(source, destRect, cropX, cropY, cropW, cropH, GraphicsUnit.Pixel, ia);
                    }

                    int srcStride;
                    byte[] srcBuf = ReadRgbBytes(scaledCrop, scaledW, scaledH, out srcStride);

                    using (Bitmap padded = new Bitmap(outW, outH, PixelFormat.Format24bppRgb))
                    {
                        Rectangle fullRect = new Rectangle(0, 0, outW, outH);
                        int dstStride = GetStride(padded, fullRect);
                        byte[] dstBuf = new byte[dstStride * outH];
                        for (int i = 0; i < dstBuf.Length; i++)
                        {
                            dstBuf[i] = 255;
                        }

                        byte[] rawPng = BuildRawVariant(padded, fullRect, dstBuf, dstStride, srcBuf, srcStride, scaledW, scaledH, margin);
                        byte[] whiteTextPng = BuildThresholdVariant(padded, fullRect, dstBuf, dstStride, srcBuf, srcStride, scaledW, scaledH, margin, true);
                        byte[] whiteSoftPng = BuildSoftWhiteVariant(padded, fullRect, dstBuf, dstStride, srcBuf, srcStride, scaledW, scaledH, margin);
                        byte[] darkTextPng = BuildThresholdVariant(padded, fullRect, dstBuf, dstStride, srcBuf, srcStride, scaledW, scaledH, margin, false);

                        return new byte[][] { rawPng, whiteTextPng, whiteSoftPng, darkTextPng };
                    }
                }
            }
        }

        private static byte[] ReadRgbBytes(Bitmap bmp, int width, int height, out int stride)
        {
            Rectangle rect = new Rectangle(0, 0, width, height);
            BitmapData data = bmp.LockBits(rect, ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb);
            try
            {
                stride = data.Stride;
                byte[] buffer = new byte[stride * height];
                Marshal.Copy(data.Scan0, buffer, 0, buffer.Length);
                return buffer;
            }
            finally
            {
                bmp.UnlockBits(data);
            }
        }

        private static int GetStride(Bitmap bmp, Rectangle rect)
        {
            BitmapData data = bmp.LockBits(rect, ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb);
            try
            {
                return data.Stride;
            }
            finally
            {
                bmp.UnlockBits(data);
            }
        }

        private static byte[] BuildRawVariant(
            Bitmap padded,
            Rectangle fullRect,
            byte[] dstBuf,
            int dstStride,
            byte[] srcBuf,
            int srcStride,
            int scaledW,
            int scaledH,
            int margin)
        {
            int rowBytes = scaledW * 3;
            int marginBytes = margin * 3;
            for (int y = 0; y < scaledH; y++)
            {
                Buffer.BlockCopy(srcBuf, y * srcStride, dstBuf, ((y + margin) * dstStride) + marginBytes, rowBytes);
            }

            return WriteAndEncodePng(padded, fullRect, dstBuf);
        }

        private static byte[] BuildThresholdVariant(
            Bitmap padded,
            Rectangle fullRect,
            byte[] dstBuf,
            int dstStride,
            byte[] srcBuf,
            int srcStride,
            int scaledW,
            int scaledH,
            int margin,
            bool isolateWhiteText)
        {
            int marginBytes = margin * 3;
            for (int y = 0; y < scaledH; y++)
            {
                int srcRow = y * srcStride;
                int dstRow = ((y + margin) * dstStride) + marginBytes;
                for (int x = 0; x < scaledW; x++)
                {
                    int sIdx = srcRow + (x * 3);
                    int dIdx = dstRow + (x * 3);

                    int b = srcBuf[sIdx];
                    int g = srcBuf[sIdx + 1];
                    int r = srcBuf[sIdx + 2];

                    double lum = (0.299 * r) + (0.587 * g) + (0.114 * b);
                    bool isText;
                    if (isolateWhiteText)
                    {
                        int maxVal = Math.Max(r, Math.Max(g, b));
                        int minVal = Math.Min(r, Math.Min(g, b));
                        isText = (lum >= 185.0) && ((maxVal - minVal) <= 70);
                    }
                    else
                    {
                        isText = (lum <= 95.0);
                    }

                    byte channel = isText ? (byte)0 : (byte)255;
                    dstBuf[dIdx] = channel;
                    dstBuf[dIdx + 1] = channel;
                    dstBuf[dIdx + 2] = channel;
                }
            }

            return WriteAndEncodePng(padded, fullRect, dstBuf);
        }

        private static byte[] BuildSoftWhiteVariant(
            Bitmap padded,
            Rectangle fullRect,
            byte[] dstBuf,
            int dstStride,
            byte[] srcBuf,
            int srcStride,
            int scaledW,
            int scaledH,
            int margin)
        {
            int marginBytes = margin * 3;
            for (int y = 0; y < scaledH; y++)
            {
                int srcRow = y * srcStride;
                int dstRow = ((y + margin) * dstStride) + marginBytes;
                for (int x = 0; x < scaledW; x++)
                {
                    int sIdx = srcRow + (x * 3);
                    int dIdx = dstRow + (x * 3);

                    int b = srcBuf[sIdx];
                    int g = srcBuf[sIdx + 1];
                    int r = srcBuf[sIdx + 2];

                    double lum = (0.299 * r) + (0.587 * g) + (0.114 * b);
                    int maxVal = Math.Max(r, Math.Max(g, b));
                    int minVal = Math.Min(r, Math.Min(g, b));

                    byte channel = 255;
                    if ((maxVal - minVal) <= 105 && lum > 115.0)
                    {
                        double stretched = 255.0 - ((lum - 115.0) * 2.3);
                        if (stretched < 0.0) stretched = 0.0;
                        if (stretched > 255.0) stretched = 255.0;
                        channel = (byte)Math.Round(stretched);
                    }
                    dstBuf[dIdx] = channel;
                    dstBuf[dIdx + 1] = channel;
                    dstBuf[dIdx + 2] = channel;
                }
            }

            return WriteAndEncodePng(padded, fullRect, dstBuf);
        }

        private static byte[] WriteAndEncodePng(Bitmap padded, Rectangle fullRect, byte[] dstBuf)
        {
            BitmapData data = padded.LockBits(fullRect, ImageLockMode.WriteOnly, PixelFormat.Format24bppRgb);
            try
            {
                Marshal.Copy(dstBuf, 0, data.Scan0, dstBuf.Length);
            }
            finally
            {
                padded.UnlockBits(data);
            }

            using (MemoryStream ms = new MemoryStream())
            {
                padded.Save(ms, ImageFormat.Png);
                return ms.ToArray();
            }
        }
    }
}
'@

    Add-Type -TypeDefinition $csharpSource -ReferencedAssemblies @($drawingAssembly)
}

$script:AsTaskOpMethod = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq "AsTask" -and
    $_.IsGenericMethodDefinition -and
    $_.GetGenericArguments().Count -eq 1 -and
    $_.GetParameters().Count -eq 1 -and
    $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]

function Wait-WinRtAsync {
    param(
        [Parameter(Mandatory = $true)]
        $AsyncOperation,

        [Parameter(Mandatory = $true)]
        [Type]$ResultType
    )

    $concreteAsTask = $script:AsTaskOpMethod.MakeGenericMethod(@($ResultType))
    $netTask = $concreteAsTask.Invoke($null, @($AsyncOperation))
    return $netTask.GetAwaiter().GetResult()
}

function New-WinRtOcrEngine {
    param([string]$RequestedLanguage)

    $langObj = New-Object Windows.Globalization.Language($RequestedLanguage)
    if ([Windows.Media.Ocr.OcrEngine]::IsLanguageSupported($langObj)) {
        $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($langObj)
        if ($null -ne $engine) {
            return $engine
        }
    }

    $prefix = ($RequestedLanguage -split "-")[0]
    foreach ($available in [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages) {
        if ($available.LanguageTag -like "$prefix*") {
            $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($available)
            if ($null -ne $engine) {
                return $engine
            }
        }
    }

    $installed = @([Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages | ForEach-Object { $_.LanguageTag }) -join ", "
    throw "OCR language '$RequestedLanguage' is not available. Installed OCR languages: [$installed]"
}

function Invoke-OcrFromPngBytes {
    param(
        [Parameter(Mandatory = $true)]
        $OcrEngine,

        [Parameter(Mandatory = $true)]
        [byte[]]$PngBytes
    )

    $ras = $null
    $writer = $null
    $softBmp = $null
    try {
        $ras = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
        $writer = New-Object Windows.Storage.Streams.DataWriter($ras)
        $writer.WriteBytes($PngBytes)
        $null = Wait-WinRtAsync -AsyncOperation ($writer.StoreAsync()) -ResultType ([uint32])
        $null = Wait-WinRtAsync -AsyncOperation ($writer.FlushAsync()) -ResultType ([bool])
        $null = $writer.DetachStream()
        $writer.Dispose()
        $writer = $null

        $ras.Seek(0)
        $decoder = Wait-WinRtAsync -AsyncOperation ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($ras)) -ResultType ([Windows.Graphics.Imaging.BitmapDecoder])
        $softBmp = Wait-WinRtAsync -AsyncOperation ($decoder.GetSoftwareBitmapAsync([Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8, [Windows.Graphics.Imaging.BitmapAlphaMode]::Premultiplied)) -ResultType ([Windows.Graphics.Imaging.SoftwareBitmap])
        $ocrResult = Wait-WinRtAsync -AsyncOperation ($OcrEngine.RecognizeAsync($softBmp)) -ResultType ([Windows.Media.Ocr.OcrResult])

        $lines = New-Object "System.Collections.Generic.List[string]"
        if ($null -ne $ocrResult -and $null -ne $ocrResult.Lines) {
            foreach ($line in $ocrResult.Lines) {
                $text = $line.Text
                if (-not [string]::IsNullOrWhiteSpace($text)) {
                    $lines.Add($text.Trim())
                }
            }
        }
        return ($lines.ToArray() -join "`n")
    }
    finally {
        if ($softBmp -is [System.IDisposable]) {
            $softBmp.Dispose()
        }
        if ($writer -is [System.IDisposable]) {
            $writer.Dispose()
        }
        if ($ras -is [System.IDisposable]) {
            $ras.Dispose()
        }
    }
}

$resolvedInputPath = Resolve-FullPath $InputJson
$resolvedOutputPath = Resolve-FullPath $OutputJson

if (-not (Test-Path -LiteralPath $resolvedInputPath)) {
    throw "Input JSON file not found: $resolvedInputPath"
}

$rawInput = Get-Content -LiteralPath $resolvedInputPath -Raw -Encoding UTF8
$items = @()
if (-not [string]::IsNullOrWhiteSpace($rawInput)) {
    $parsed = ConvertFrom-Json -InputObject $rawInput
    if ($null -ne $parsed) {
        $items = @($parsed)
    }
}

$ocrEngine = New-WinRtOcrEngine -RequestedLanguage $Language
[int]$maxOcrDim = [Windows.Media.Ocr.OcrEngine]::MaxImageDimension

$results = New-Object "System.Collections.Generic.List[object]"

foreach ($item in $items) {
    $itemId = if ($null -ne $item.PSObject.Properties["id"] -and $null -ne $item.id) { [string]$item.id } else { "" }
    $rawItemPath = if ($null -ne $item.PSObject.Properties["path"] -and $null -ne $item.path) { [string]$item.path } else { "" }

    try {
        if ([string]::IsNullOrWhiteSpace($rawItemPath)) {
            throw "Missing 'path' for entry id '$itemId'."
        }

        $imagePath = Resolve-FullPath $rawItemPath
        $variantPngs = [Iglesiapp.Ocr.CoverPreprocessor]::BuildVariantPngs($imagePath, $maxOcrDim)

        $raw3xText = Invoke-OcrFromPngBytes -OcrEngine $ocrEngine -PngBytes $variantPngs[0]
        $whiteText = Invoke-OcrFromPngBytes -OcrEngine $ocrEngine -PngBytes $variantPngs[1]
        $whiteSoftText = Invoke-OcrFromPngBytes -OcrEngine $ocrEngine -PngBytes $variantPngs[2]
        $darkText = Invoke-OcrFromPngBytes -OcrEngine $ocrEngine -PngBytes $variantPngs[3]

        $results.Add([pscustomobject]@{
            id       = $itemId
            error    = $null
            variants = [pscustomobject]@{
                raw3x      = $raw3xText
                white_text = $whiteText
                white_soft = $whiteSoftText
                dark_text  = $darkText
            }
        })
    }
    catch {
        $results.Add([pscustomobject]@{
            id       = $itemId
            error    = $_.Exception.Message
            variants = [pscustomobject]@{
                raw3x      = ""
                white_text = ""
                white_soft = ""
                dark_text  = ""
            }
        })
    }
}

$outDir = Split-Path -Parent $resolvedOutputPath
if (-not [string]::IsNullOrWhiteSpace($outDir) -and -not (Test-Path -LiteralPath $outDir)) {
    $null = New-Item -ItemType Directory -Path $outDir -Force
}

if ($results.Count -eq 0) {
    $jsonOutput = "[]"
}
else {
    $jsonOutput = ConvertTo-Json -InputObject $results -Depth 6 -Compress
    if (-not $jsonOutput.StartsWith("[")) {
        $jsonOutput = "[$jsonOutput]"
    }
}

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($resolvedOutputPath, $jsonOutput, $utf8NoBom)
