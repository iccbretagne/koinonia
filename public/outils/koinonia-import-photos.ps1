<#
.SYNOPSIS
Importe en lot les photos retouchées d'un dossier vers un événement médias de Koinonia.

.DESCRIPTION
Lit les photos (.jpg, .jpeg, .png, .webp, 50 Mo au plus) du dossier indiqué (non récursif) et les
envoie à Koinonia avec un ticket d'import. Sans l'option -Appliquer, le script fait seulement une
SIMULATION : il liste ce qu'il enverrait et ce qu'il ignore, sans aucun appel réseau et sans
demander le ticket.

Le ticket (kmi_...) est lu dans la variable d'environnement KOINONIA_TICKET, sinon demandé en
saisie masquée. Il n'est jamais écrit, affiché ni journalisé.

Un journal CSV (fichier;statut;motif) est écrit au fil de l'eau. En relançant le script avec le
même journal, les fichiers « envoyé » ou « déjà présent » sont sautés (reprise).
Compatible Windows PowerShell 5.1 et PowerShell 7.

.PARAMETER Source
Dossier contenant les photos retouchées (obligatoire).

.PARAMETER Koinonia
Adresse de Koinonia, sans « / » final (obligatoire), par exemple https://koinonia.exemple.org

.PARAMETER Threads
Nombre d'envois en parallèle, de 1 à 16 (8 par défaut).

.PARAMETER Appliquer
Envoie réellement les photos. Sans cette option, simulation uniquement.

.PARAMETER Journal
Chemin du journal CSV. Par défaut : koinonia-import-<nom du dossier>.csv dans le dossier parent
du dossier source.

.EXAMPLE
.\koinonia-import-photos.ps1 -Source "D:\Photos\3_TRAITEES" -Koinonia "https://koinonia.exemple.org"

Simulation : liste les photos qui seraient envoyées ou ignorées.

.EXAMPLE
$env:KOINONIA_TICKET = "kmi_..."
.\koinonia-import-photos.ps1 -Source "D:\Photos\3_TRAITEES" -Koinonia "https://koinonia.exemple.org" -Appliquer

Envoi réel, avec 8 envois en parallèle et reprise automatique si le journal existe.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$Source,
    [Parameter(Mandatory = $true)][string]$Koinonia,
    [ValidateRange(1, 16)][int]$Threads = 8,
    [switch]$Appliquer,
    [string]$Journal
)

$ErrorActionPreference = 'Stop'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch { }

$MaxBytes = 52428800
$Mimes = @{ '.jpg' = 'image/jpeg'; '.jpeg' = 'image/jpeg'; '.png' = 'image/png'; '.webp' = 'image/webp' }

function ConvertTo-Nfc([string]$Texte) { return $Texte.Normalize([Text.NormalizationForm]::FormC) }

if (-not (Test-Path -LiteralPath $Source -PathType Container)) {
    Write-Error "Le dossier source est introuvable : $Source"
    exit 1
}
$Koinonia = $Koinonia.TrimEnd('/')
if ($Koinonia -notmatch '^https?://') {
    Write-Error "L'adresse de Koinonia doit commencer par https:// (sans « / » final)."
    exit 1
}
$dossier = Get-Item -LiteralPath $Source
if (-not $Journal) {
    $parent = Split-Path -LiteralPath $dossier.FullName -Parent
    if (-not $parent) { $parent = $dossier.FullName }
    $Journal = Join-Path $parent ('koinonia-import-' + $dossier.Name + '.csv')
}

# --- Inventaire (non récursif) ---------------------------------------------------------------
$tous = @(Get-ChildItem -LiteralPath $dossier.FullName -File | Sort-Object Name)
$aEnvoyer = New-Object System.Collections.ArrayList
$ignores = New-Object System.Collections.ArrayList
foreach ($f in $tous) {
    $ext = $f.Extension.ToLowerInvariant()
    $nom = ConvertTo-Nfc $f.Name
    if (-not $Mimes.ContainsKey($ext)) {
        [void]$ignores.Add([pscustomobject]@{ Nom = $nom; Motif = 'format non pris en charge' })
    } elseif ($f.Length -gt $MaxBytes) {
        [void]$ignores.Add([pscustomobject]@{ Nom = $nom; Motif = 'trop volumineux (plus de 50 Mo)' })
    } else {
        [void]$aEnvoyer.Add([pscustomobject]@{ Nom = $nom; Chemin = $f.FullName; Mime = $Mimes[$ext]; Taille = [int64]$f.Length })
    }
}

# --- Simulation -----------------------------------------------------------------------------
if (-not $Appliquer) {
    Write-Host "SIMULATION : rien n'est envoyé. Ajoutez -Appliquer pour envoyer." -ForegroundColor Yellow
    foreach ($p in $aEnvoyer) { Write-Host ("  à envoyer : {0}" -f $p.Nom) }
    foreach ($i in $ignores) { Write-Host ("  ignoré    : {0} ({1})" -f $i.Nom, $i.Motif) -ForegroundColor DarkYellow }
    Write-Host ''
    Write-Host ("Bilan : {0} à envoyer, {1} ignorée(s)." -f $aEnvoyer.Count, $ignores.Count)
    return
}

# --- Ticket ---------------------------------------------------------------------------------
$ticketJeton = $env:KOINONIA_TICKET
if (-not $ticketJeton) {
    $saisie = Read-Host -Prompt 'Ticket d''import (saisie masquée)' -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($saisie)
    try { $ticketJeton = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}
if (-not $ticketJeton -or -not $ticketJeton.Trim().StartsWith('kmi_')) {
    Write-Error "Le ticket est absent ou invalide (il doit commencer par kmi_)."
    exit 1
}
$ticketJeton = $ticketJeton.Trim()

# --- Reprise --------------------------------------------------------------------------------
$deja = @{}
if (Test-Path -LiteralPath $Journal) {
    foreach ($ligne in (Import-Csv -LiteralPath $Journal -Delimiter ';' -Encoding UTF8)) {
        if ($ligne.statut -eq 'envoyé' -or $ligne.statut -eq 'déjà présent') { $deja[(ConvertTo-Nfc $ligne.fichier)] = $ligne.statut }
    }
}

$utf8Bom = New-Object System.Text.UTF8Encoding($true)
function Add-Journal([string]$Fichier, [string]$Statut, [string]$Motif) {
    $champs = @($Fichier, $Statut, $Motif) | ForEach-Object { '"' + ([string]$_).Replace('"', '""') + '"' }
    [IO.File]::AppendAllText($script:Journal, (($champs -join ';') + "`r`n"), $script:utf8Bom)
}
if (-not (Test-Path -LiteralPath $Journal)) {
    [IO.File]::WriteAllText($Journal, "fichier;statut;motif`r`n", $utf8Bom)
}

# --- Travail d'un fichier (exécuté dans un runspace) ----------------------------------------
$travail = {
    param($Fichier, $Base, $Jeton, $Arret)
    $ErrorActionPreference = 'Stop'
    try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch { }

    function Appeler([string]$Methode, [string]$Url, $Entetes, $Octets, [string]$Type) {
        $dernier = $null
        for ($essai = 0; $essai -le 3; $essai++) {
            if ($essai -gt 0) { Start-Sleep -Seconds (2 * $essai * $essai) }
            try {
                $p = @{ Uri = $Url; Method = $Methode; UseBasicParsing = $true; ErrorAction = 'Stop' }
                if ($Entetes) { $p.Headers = $Entetes }
                if ($Type) { $p.ContentType = $Type }
                if ($null -ne $Octets) { $p.Body = $Octets }
                $r = Invoke-WebRequest @p
                return [pscustomobject]@{ Code = [int]$r.StatusCode; Contenu = [string]$r.Content; Message = '' }
            } catch {
                $code = 0; $corps = ''
                $rep = $_.Exception.Response
                if ($rep) {
                    try { $code = [int]$rep.StatusCode } catch { }
                    if ($_.ErrorDetails -and $_.ErrorDetails.Message) { $corps = $_.ErrorDetails.Message }
                    else {
                        try { $sr = New-Object IO.StreamReader($rep.GetResponseStream()); $corps = $sr.ReadToEnd(); $sr.Close() } catch { }
                    }
                }
                $msg = ''
                if ($corps) { try { $msg = [string](ConvertFrom-Json $corps).error } catch { } }
                if (-not $msg) { $msg = $_.Exception.Message }
                $dernier = [pscustomobject]@{ Code = $code; Contenu = $corps; Message = $msg }
                if ($code -ne 0 -and $code -ne 429 -and $code -lt 500) { return $dernier }
            }
        }
        return $dernier
    }

    $res = { param($s, $m, $f) [pscustomobject]@{ Nom = $Fichier.Nom; Statut = $s; Motif = $m; Fatal = $f } }
    if ($Arret.Stop) { return (& $res 'annulé' '' $false) }
    try {
        $octets = [IO.File]::ReadAllBytes($Fichier.Chemin)
        $sha = [Security.Cryptography.SHA256]::Create()
        $hash = ([BitConverter]::ToString($sha.ComputeHash($octets)) -replace '-', '').ToLowerInvariant()
        $sha.Dispose()
        $auth = @{ Authorization = "Bearer $Jeton" }
        $json = ConvertTo-Json -Compress -InputObject ([ordered]@{ filename = $Fichier.Nom; mimeType = $Fichier.Mime; size = $Fichier.Taille; sha256 = $hash })
        $corpsJson = [Text.Encoding]::UTF8.GetBytes($json)

        $sign = Appeler 'POST' "$Base/api/media/import/sign" $auth $corpsJson 'application/json; charset=utf-8'
        if ($sign.Code -eq 401 -or $sign.Code -eq 403) { return (& $res 'erreur' $sign.Message $true) }
        if ($sign.Code -eq 400) { return (& $res 'refusé' $sign.Message $false) }
        if ($sign.Code -ne 200) { return (& $res 'erreur' ("signature : HTTP {0} {1}" -f $sign.Code, $sign.Message) $false) }
        $s = ConvertFrom-Json $sign.Contenu
        if ($s.status -eq 'DUPLICATE') { return (& $res 'déjà présent' '' $false) }
        if ($s.status -ne 'UPLOAD') { return (& $res 'erreur' 'réponse de signature inattendue' $false) }

        $entetesPut = @{}
        $typePut = $Fichier.Mime
        foreach ($h in $s.headers.PSObject.Properties) {
            if ($h.Name -ieq 'Content-Type') { $typePut = [string]$h.Value }
            elseif ($h.Name -ine 'Content-Length' -and $h.Name -ine 'Host') { $entetesPut[$h.Name] = [string]$h.Value }
        }
        $put = Appeler 'PUT' ([string]$s.url) $entetesPut $octets $typePut
        $octets = $null
        if ($put.Code -lt 200 -or $put.Code -ge 300) { return (& $res 'erreur' ("dépôt : HTTP {0} {1}" -f $put.Code, $put.Message) $false) }

        $confJson = ConvertTo-Json -Compress -InputObject ([ordered]@{ itemId = $s.itemId })
        $conf = Appeler 'POST' "$Base/api/media/import/confirm" $auth ([Text.Encoding]::UTF8.GetBytes($confJson)) 'application/json; charset=utf-8'
        if ($conf.Code -eq 401 -or $conf.Code -eq 403) { return (& $res 'erreur' $conf.Message $true) }
        if ($conf.Code -ne 200) { return (& $res 'erreur' ("confirmation : HTTP {0} {1}" -f $conf.Code, $conf.Message) $false) }
        $c = ConvertFrom-Json $conf.Contenu
        if ($c.status -eq 'PROCESSED') { return (& $res 'envoyé' '' $false) }
        if ($c.status -eq 'DUPLICATE') { return (& $res 'déjà présent' '' $false) }
        if ($c.status -eq 'REJECTED') { return (& $res 'refusé' ([string]$c.reason) $false) }
        return (& $res 'erreur' 'réponse de confirmation inattendue' $false)
    } catch {
        return (& $res 'erreur' $_.Exception.Message $false)
    }
}

# --- Envoi parallèle ------------------------------------------------------------------------
$compte = @{ 'envoyé' = 0; 'déjà présent' = 0; 'refusé' = 0; 'erreur' = 0 }
$sautes = 0
foreach ($i in $ignores) { Add-Journal $i.Nom 'ignoré' $i.Motif }

$arret = [hashtable]::Synchronized(@{ Stop = $false })
$pool = [runspacefactory]::CreateRunspacePool(1, $Threads)
$pool.Open()
$taches = New-Object System.Collections.ArrayList
foreach ($p in $aEnvoyer) {
    if ($deja.ContainsKey($p.Nom)) { $sautes++; continue }
    $ps = [powershell]::Create()
    $ps.RunspacePool = $pool
    [void]$ps.AddScript($travail).AddArgument($p).AddArgument($Koinonia).AddArgument($ticketJeton).AddArgument($arret)
    [void]$taches.Add([pscustomobject]@{ PS = $ps; Handle = $ps.BeginInvoke() })
}
$total = $taches.Count
$faits = 0
$messageFatal = $null
try {
    while ($taches.Count -gt 0) {
        for ($k = $taches.Count - 1; $k -ge 0; $k--) {
            $t = $taches[$k]
            if (-not $t.Handle.IsCompleted) { continue }
            $sortie = @($t.PS.EndInvoke($t.Handle))
            $t.PS.Dispose()
            $taches.RemoveAt($k)
            $faits++
            foreach ($r in $sortie) {
                if ($r.Statut -eq 'annulé') { continue }
                if ($r.Fatal) {
                    if (-not $messageFatal) { $messageFatal = $r.Motif }
                    $arret.Stop = $true
                    continue
                }
                Add-Journal $r.Nom $r.Statut $r.Motif
                $compte[$r.Statut]++
                if ($r.Statut -ne 'envoyé' -and $r.Statut -ne 'déjà présent') {
                    Write-Host ("  {0} : {1} {2}" -f $r.Statut, $r.Nom, $r.Motif) -ForegroundColor DarkYellow
                }
            }
        }
        Write-Progress -Activity 'Envoi vers Koinonia' -Status ("{0} / {1}" -f $faits, $total) -PercentComplete ([int](100 * $faits / [Math]::Max(1, $total)))
        Start-Sleep -Milliseconds 150
    }
} finally {
    $arret.Stop = $true
    foreach ($t in $taches) { try { $t.PS.Dispose() } catch { } }
    $pool.Close()
    $pool.Dispose()
    Write-Progress -Activity 'Envoi vers Koinonia' -Completed
    $ticketJeton = $null
    $env:KOINONIA_TICKET = $null
}

Write-Host ''
if ($messageFatal) {
    Write-Host ("ARRÊT : {0}" -f $messageFatal) -ForegroundColor Red
    Write-Host "L'envoi est interrompu. Les photos déjà importées restent ; demandez un nouveau ticket si besoin."
}
Write-Host ("Bilan : {0} envoyée(s), {1} déjà présente(s), {2} refusée(s), {3} ignorée(s), {4} erreur(s)." -f $compte['envoyé'], $compte['déjà présent'], $compte['refusé'], $ignores.Count, $compte['erreur'])
if ($sautes -gt 0) { Write-Host ("{0} fichier(s) sauté(s) (déjà traités d'après le journal)." -f $sautes) }
Write-Host ("Journal : {0}" -f $Journal)
if ($messageFatal) { exit 2 }
