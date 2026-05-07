# Test backend startup and endpoints
$env:PORT = "9090"
$env:DATABASE_URL = "postgresql://neondb_owner:npg_BfAX9uvl1zwh@ep-weathered-truth-apjxvjin.c-7.us-east-1.aws.neon.tech/neondb?sslmode=require"
$env:AI_INTEGRATIONS_GEMINI_API_KEY = "AIzaSyBdvWYk8iLfBdkGCvfxOgdZyE7d5nunDCA"

# Start server in background
$process = Start-Process -FilePath "node" -ArgumentList "dist/index.mjs" -PassThru -RedirectStandardOutput "server-out.log" -RedirectStandardError "server-err.log"

Write-Output "Server started with PID: $($process.Id)"

# Wait for server to start
Start-Sleep -Seconds 3

# Test health endpoint
try {
    $response = Invoke-RestMethod -Uri "http://localhost:9090/api/healthz" -Method Get -ErrorAction Stop
    Write-Output "GET /api/healthz: SUCCESS - $($response | ConvertTo-Json)"
} catch {
    Write-Output "GET /api/healthz: FAILED - $($_.Exception.Message)"
}

# Test get contacts
try {
    $response = Invoke-RestMethod -Uri "http://localhost:9090/api/contacts" -Method Get -ErrorAction Stop
    Write-Output "GET /api/contacts: SUCCESS - $($response.Count) contacts"
} catch {
    Write-Output "GET /api/contacts: FAILED - $($_.Exception.Message)"
}

# Test post profile
try {
    $body = @{ name = "Test User"; phone = "1234567890" } | ConvertTo-Json
    $response = Invoke-RestMethod -Uri "http://localhost:9090/api/profile" -Method Post -Body $body -ContentType "application/json" -ErrorAction Stop
    Write-Output "POST /api/profile: SUCCESS - $($response | ConvertTo-Json)"
} catch {
    Write-Output "POST /api/profile: FAILED - $($_.Exception.Message)"
}

# Stop server
Stop-Process -Id $process.Id -Force
Write-Output "Server stopped"
