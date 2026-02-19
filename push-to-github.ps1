# GitHub Push Helper Script
# This script helps you push your code to GitHub

Write-Host "=== GitHub Repository Setup ===" -ForegroundColor Cyan
Write-Host ""

# Check if remote already exists
$remoteExists = git remote get-url origin 2>$null

if ($remoteExists) {
    Write-Host "Remote 'origin' already configured:" -ForegroundColor Green
    Write-Host $remoteExists
    Write-Host ""
    
    $continue = Read-Host "Do you want to push to this remote? (y/n)"
    if ($continue -ne "y") {
        Write-Host "Aborted." -ForegroundColor Yellow
        exit 0
    }
} else {
    Write-Host "No remote repository configured yet." -ForegroundColor Yellow
    Write-Host ""
    Write-Host "Please follow these steps:" -ForegroundColor Cyan
    Write-Host "1. Go to https://github.com/new" -ForegroundColor White
    Write-Host "2. Create a new repository (DO NOT initialize with README)" -ForegroundColor White
    Write-Host "3. Copy the repository URL" -ForegroundColor White
    Write-Host ""
    
    $repoUrl = Read-Host "Enter your GitHub repository URL (e.g., https://github.com/username/repo.git)"
    
    if ([string]::IsNullOrEmpty($repoUrl)) {
        Write-Host "No URL provided. Aborted." -ForegroundColor Red
        exit 1
    }
    
    Write-Host ""
    Write-Host "Adding remote..." -ForegroundColor Cyan
    git remote add origin $repoUrl
    
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Failed to add remote." -ForegroundColor Red
        exit 1
    }
    
    Write-Host "Remote added successfully!" -ForegroundColor Green
}

Write-Host ""
Write-Host "Renaming branch to 'main'..." -ForegroundColor Cyan
git branch -M main

Write-Host ""
Write-Host "Pushing to GitHub..." -ForegroundColor Cyan
git push -u origin main

if ($LASTEXITCODE -eq 0) {
    Write-Host ""
    Write-Host "=== Success! ===" -ForegroundColor Green
    Write-Host "Your code has been pushed to GitHub!" -ForegroundColor Green
    Write-Host ""
    Write-Host "View your repository at:" -ForegroundColor Cyan
    $repoUrl = git remote get-url origin
    $webUrl = $repoUrl -replace '\.git$', '' -replace 'git@github.com:', 'https://github.com/'
    Write-Host $webUrl -ForegroundColor White
} else {
    Write-Host ""
    Write-Host "Push failed. Common issues:" -ForegroundColor Red
    Write-Host "- Authentication required (use GitHub Personal Access Token)" -ForegroundColor Yellow
    Write-Host "- Repository doesn't exist on GitHub" -ForegroundColor Yellow
    Write-Host "- Network connection issues" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "For authentication, you may need to:" -ForegroundColor Cyan
    Write-Host "1. Create a Personal Access Token at https://github.com/settings/tokens" -ForegroundColor White
    Write-Host "2. Use it as your password when prompted" -ForegroundColor White
}
