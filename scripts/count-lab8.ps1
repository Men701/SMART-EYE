[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [datetime]$StartUtc,

  [Parameter(Mandatory = $true)]
  [datetime]$EndUtc,

  [ValidateSet("registrations", "surveys")]
  [string]$Mode = "surveys"
)

$ErrorActionPreference = "Stop"

function QuoteSqlUtc([datetime]$Value) {
  return "'" + $Value.ToUniversalTime().ToString("yyyy-MM-dd HH:mm:ss") + "'"
}

$startSql = QuoteSqlUtc $StartUtc
$endSql = QuoteSqlUtc $EndUtc

if ($Mode -eq "registrations") {
  $query = @"
SELECT COUNT(*) AS valid_count
FROM users
WHERE role = 'customer'
  AND is_active = true
  AND created_at >= $startSql
  AND created_at < $endSql;
"@
} else {
  $query = @"
SELECT COUNT(DISTINCT sr.user_id) AS valid_count
FROM survey_responses sr
JOIN users u ON u.id = sr.user_id
WHERE u.role = 'customer'
  AND u.is_active = true
  AND sr.created_at >= $startSql
  AND sr.created_at < $endSql
  AND sr.user_id IS NOT NULL
  AND NULLIF(BTRIM(sr.comment), '') IS NOT NULL;
"@
}

docker exec -i smarteye-postgres-primary psql -U smarteye -d smarteye -v ON_ERROR_STOP=1 -c "$query"
