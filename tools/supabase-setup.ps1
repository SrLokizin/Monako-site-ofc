$URL='https://rbiccznzeudfnjwjxnsw.supabase.co'
$KEY='CErem4wwQtBEMbgTq2_jm-UwTAHSTSbuWwYmmsQBbs0'
$USER='510f3d08-d8b6-43f6-abfa-91b1eee46dd6'
$ORG_NAME='Minha Org Teste'
$SERVICE_NAME='Serviço Teste'
$SERVICE_DURATION=30
$SERVICE_PRICE=100.00

function Call-Get($path){
  try{
    $r=Invoke-RestMethod -Method GET -Uri "$URL/rest/v1/$path" -Headers @{apikey=$KEY; Authorization="Bearer $KEY"} -ErrorAction Stop
    return @{ ok=$true; data=$r }
  } catch { return @{ ok=$false; error=$_.Exception.Message } }
}

function Call-Post($path,$body){
  try{
    $json=$body | ConvertTo-Json -Depth 10
    $r=Invoke-RestMethod -Method POST -Uri "$URL/rest/v1/$path" -Headers @{apikey=$KEY; Authorization="Bearer $KEY"; 'Content-Type'='application/json'; Prefer='return=representation'} -Body $json -ErrorAction Stop
    return @{ ok=$true; data=$r }
  } catch { return @{ ok=$false; error=$_.Exception.Message } }
}

function Call-Patch($path,$body){
  try{
    $json=$body | ConvertTo-Json -Depth 10
    $r=Invoke-RestMethod -Method PATCH -Uri "$URL/rest/v1/$path" -Headers @{apikey=$KEY; Authorization="Bearer $KEY"; 'Content-Type'='application/json'; Prefer='return=representation'} -Body $json -ErrorAction Stop
    return @{ ok=$true; data=$r }
  } catch { return @{ ok=$false; error=$_.Exception.Message } }
}

# 1) Check if core tables exist
$tablesToCheck = @('organizations','profiles','organization_users','services')
$exists = @{}
foreach($t in $tablesToCheck){
  $res = Call-Get("$t?select=id&limit=1")
  if($res.ok){ $exists[$t]= $true; Write-Output "TABLE_EXISTS:$t" } else { $exists[$t]=$false; Write-Output "TABLE_MISSING:$t -> $($res.error)" }
}

if(-not ($exists['organizations'] -and $exists['profiles'] -and $exists['organization_users'] -and $exists['services'])){ Write-Output "ERROR: Migrations parecem NÃO aplicadas. Pare e aplique as migrations manualmente no Supabase SQL Editor."; exit 0 }

# 2) Create organization
$slug = ($ORG_NAME -replace '\s+','-').ToLower()
$orgBody = @{ name = $ORG_NAME; slug = $slug; owner_id = $USER }
$orgRes = Call-Post('organizations',$orgBody)
if(-not $orgRes.ok){ Write-Output "ERROR_CREATE_ORG: $($orgRes.error)"; exit 0 }
$ORG_ID = $orgRes.data[0].id
Write-Output "OK_ORG_CREATED:$ORG_ID"

# 3) Insert into organization_users
$ouBody = @{ organization_id = $ORG_ID; user_id = $USER; role = 'owner'; is_active = $true }
$ouRes = Call-Post('organization_users',$ouBody)
if(-not $ouRes.ok){ Write-Output "ERROR_CREATE_ORG_USER: $($ouRes.error)"; exit 0 }
Write-Output "OK_ORG_USER_CREATED:$($ouRes.data[0].id)"

# 4) Update profiles.organization_id for the user
$patchRes = Call-Patch("profiles?id=eq.$USER", @{ organization_id = $ORG_ID })
if(-not $patchRes.ok){ Write-Output "ERROR_UPDATE_PROFILE: $($patchRes.error)"; exit 0 }
Write-Output "OK_PROFILE_UPDATED"

# 5) Create a service
$serviceBody = @{ name = $SERVICE_NAME; organization_id = $ORG_ID; duration_minutes = $SERVICE_DURATION; price = $SERVICE_PRICE }
$serviceRes = Call-Post('services',$serviceBody)
if(-not $serviceRes.ok){ Write-Output "ERROR_CREATE_SERVICE: $($serviceRes.error)"; exit 0 }
Write-Output "OK_SERVICE_CREATED:$($serviceRes.data[0].id)"

Write-Output "ALL_DONE"
