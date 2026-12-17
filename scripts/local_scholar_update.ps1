# Refreshes assets/scholar.json and assets/blog.json from this PC and pushes
# them to GitHub. Google Scholar often blocks GitHub's servers, so the daily
# GitHub Actions miss updates; a home connection is rarely blocked. Windows
# Task Scheduler runs this twice a day (task "Scholar stats refresh").
# Log: %LOCALAPPDATA%\scholar-update.log

$repo = Split-Path -Parent $PSScriptRoot
$log  = Join-Path $env:LOCALAPPDATA 'scholar-update.log'
function Write-Log($msg) { "$(Get-Date -Format 's')  $msg" | Out-File $log -Append -Encoding utf8 }

Set-Location $repo

git pull --rebase --autostash --quiet
if ($LASTEXITCODE) { Write-Log 'git pull failed'; exit 1 }

$failed = $false
$changed = $false
$jobs = @(
  @{ Name = 'Scholar stats'; Script = 'scripts/scholar_stats.py'; File = 'assets/scholar.json' },
  @{ Name = 'blog posts';    Script = 'scripts/blog_posts.py';    File = 'assets/blog.json' }
)
foreach ($job in $jobs) {
  python $job.Script
  if ($LASTEXITCODE) { Write-Log "$($job.Name): fetch failed (blocked or unreachable)"; $failed = $true; continue }

  git diff --quiet -- $job.File
  if ($LASTEXITCODE -eq 0) { continue }

  # commit only this file, leaving any other local work untouched;
  # bot identity keeps personal email out of commits
  git -c user.name=scholar-bot -c user.email=actions@users.noreply.github.com commit --quiet -m "chore: refresh $($job.Name)" -- $job.File
  if ($LASTEXITCODE) { Write-Log "$($job.Name): commit failed"; $failed = $true; continue }
  Write-Log "$($job.Name): updated"
  $changed = $true
}

if ($changed) {
  git push --quiet
  if ($LASTEXITCODE) { Write-Log 'git push failed'; exit 1 }
  Write-Log 'pushed'
} elseif (-not $failed) { Write-Log 'no change' }
if ($failed) { exit 1 }
