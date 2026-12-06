# Refreshes assets/scholar.json from this PC and pushes it to GitHub.
# Google Scholar often blocks GitHub's servers, so the daily GitHub Action
# misses updates; a home connection is rarely blocked. Windows Task Scheduler
# runs this twice a day (task "Scholar stats refresh").
# Log: %LOCALAPPDATA%\scholar-update.log

$repo = Split-Path -Parent $PSScriptRoot
$log  = Join-Path $env:LOCALAPPDATA 'scholar-update.log'
function Write-Log($msg) { "$(Get-Date -Format 's')  $msg" | Out-File $log -Append -Encoding utf8 }

Set-Location $repo

git pull --rebase --autostash --quiet
if ($LASTEXITCODE) { Write-Log 'git pull failed'; exit 1 }

python scripts/scholar_stats.py
if ($LASTEXITCODE) { Write-Log 'Scholar fetch failed (blocked or unreachable)'; exit 1 }

git diff --quiet -- assets/scholar.json
if ($LASTEXITCODE -eq 0) { Write-Log 'no change'; exit 0 }

# commit only scholar.json, leaving any other local work untouched;
# same bot identity as the GitHub Action (keeps personal email out of commits)
git -c user.name=scholar-bot -c user.email=actions@users.noreply.github.com commit --quiet -m 'chore: refresh Scholar stats' -- assets/scholar.json
git push --quiet
if ($LASTEXITCODE) { Write-Log 'git push failed'; exit 1 }
Write-Log 'updated and pushed'
