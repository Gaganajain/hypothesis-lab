param([string]$Voice = 'Microsoft Zira Desktop')

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$cues = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'src/story.json') -Raw | ConvertFrom-Json
$work = Join-Path $PSScriptRoot 'out/voice'
$public = Join-Path $PSScriptRoot 'public'
[void](New-Item -ItemType Directory -Path $work,$public -Force)
$speaker = [System.Speech.Synthesis.SpeechSynthesizer]::new()
$inputs = @()
$filters = @()
try {
    $speaker.SelectVoice($Voice)
    for ($i = 0; $i -lt $cues.Length; $i++) {
        $cue = $cues[$i]
        $end = if ($i + 1 -lt $cues.Length) { $cues[$i + 1].at } else { 90 }
        $clip = Join-Path $work ("cue-{0}.wav" -f $i)
        $speaker.Rate = 0
        do {
            $speaker.SetOutputToWaveFile($clip)
            $speaker.Speak($cue.narration)
            $speaker.SetOutputToNull()
            $duration = [double](& ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 $clip)
            $fits = $duration -le ($end - $cue.at - 0.45)
            if (!$fits) { $speaker.Rate++ }
        } until ($fits -or $speaker.Rate -gt 5)
        if (!$fits) { throw "Voice cue $i exceeds the screen recording segment." }
        $inputs += @('-i', $clip)
        $delay = [int]($cue.at * 1000 + 120)
        $filters += ("[{0}:a]adelay={1}:all=1[a{0}]" -f $i,$delay)
    }
} finally {
    $speaker.Dispose()
}
$labels = (0..($cues.Length - 1) | ForEach-Object { "[a$_]" }) -join ''
$filters += ("{0}amix=inputs={1}:normalize=0,apad,atrim=duration=90[out]" -f $labels,$cues.Length)
& ffmpeg -hide_banner -loglevel error -y @inputs -filter_complex ($filters -join ';') -map '[out]' -c:a pcm_s16le -ar 44100 -ac 1 (Join-Path $public 'narration.wav')
if ($LASTEXITCODE -ne 0) { throw 'Could not assemble narration.' }
