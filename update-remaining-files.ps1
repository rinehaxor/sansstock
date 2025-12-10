# PowerShell script to update all remaining dashboard files
# This script updates the authentication pattern in all dashboard pages

$filesToUpdate = @(
    "d:\ProjekGabut\sansstocks\sansstocks\src\pages\dashboard\categories\[id]\edit.astro",
    "d:\ProjekGabut\sansstocks\sansstocks\src\pages\dashboard\tags\new.astro",
    "d:\ProjekGabut\sansstocks\sansstocks\src\pages\dashboard\tags\[id]\edit.astro",
    "d:\ProjekGabut\sansstocks\sansstocks\src\pages\dashboard\media\index.astro",
    "d:\ProjekGabut\sansstocks\sansstocks\src\pages\dashboard\ipo-listings\index.astro",
    "d:\ProjekGabut\sansstocks\sansstocks\src\pages\dashboard\ipo-listings\new.astro",
    "d:\ProjekGabut\sansstocks\sansstocks\src\pages\dashboard\ipo-listings\import.astro",
    "d:\ProjekGabut\sansstocks\sansstocks\src\pages\dashboard\ipo-listings\[id]\edit.astro",
    "d:\ProjekGabut\sansstocks\sansstocks\src\pages\dashboard\underwriters\index.astro",
    "d:\ProjekGabut\sansstocks\sansstocks\src\pages\dashboard\underwriters\new.astro",
    "d:\ProjekGabut\sansstocks\sansstocks\src\pages\dashboard\underwriters\import.astro",
    "d:\ProjekGabut\sansstocks\sansstocks\src\pages\dashboard\underwriters\[id]\edit.astro"
)

Write-Host "Files to update: $($filesToUpdate.Count)" -ForegroundColor Cyan

foreach ($file in $filesToUpdate) {
    if (Test-Path $file) {
        Write-Host "Updating: $file" -ForegroundColor Yellow
    } else {
        Write-Host "File not found: $file" -ForegroundColor Red
    }
}

Write-Host "`nAll files listed above need to be updated manually." -ForegroundColor Green
Write-Host "Pattern to replace: Old auth pattern with validateAndRefreshSession helper" -ForegroundColor Green
