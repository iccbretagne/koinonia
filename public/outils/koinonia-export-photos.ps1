<#
.SYNOPSIS
Exporte en lot les photos validées d'un événement médias de Koinonia vers un dossier local.

.DESCRIPTION
Télécharge les photos validées de l'événement lié au ticket d'export (kme_...) dans le dossier
indiqué, sous leur nom d'origine (nettoyé pour Windows). Sans l'option -Appliquer, le script fait
seulement une SIMULATION : il interroge la liste des photos (le ticket est donc demandé) puis
affiche ce qu'il écrirait, sans rien télécharger, écrire ni créer.

Le ticket (kme_...) est lu dans la variable d'environnement KOINONIA_TICKET, sinon demandé en
saisie masquée. Il n'est jamais écrit, affiché ni journalisé.

Un fichier existant n'est jamais écrasé : si un fichier différent porte déjà le nom, la photo est
écrite sous un nom suffixé (nom-2.jpg, nom-3.jpg...). Chaque fichier est d'abord écrit en .part,
vérifié (taille), puis renommé.

Un journal CSV (fichier;statut;motif;photoId;sha256) est écrit au fil de l'eau. En relançant le
script avec le même journal, les photos « écrite » ou « déjà présente » dont le fichier existe
toujours sont sautées (reprise).
Compatible Windows PowerShell 5.1 et PowerShell 7.

.PARAMETER Destination
Dossier de destination (obligatoire). Créé seulement avec -Appliquer.

.PARAMETER Koinonia
Adresse de Koinonia, sans « / » final (obligatoire), par exemple https://koinonia.exemple.org

.PARAMETER Threads
Nombre de téléchargements en parallèle, de 1 à 16 (8 par défaut).

.PARAMETER Appliquer
Télécharge réellement les photos. Sans cette option, simulation uniquement.

.PARAMETER Journal
Chemin du journal CSV. Par défaut : koinonia-export.csv dans le dossier de destination.

.EXAMPLE
.\koinonia-export-photos.ps1 -Destination "D:\Photos\2_ORIGINAUX" -Koinonia "https://koinonia.exemple.org"

Simulation : liste les fichiers qui seraient écrits ou sont déjà présents.

.EXAMPLE
$env:KOINONIA_TICKET = "kme_..."
.\koinonia-export-photos.ps1 -Destination "D:\Photos\2_ORIGINAUX" -Koinonia "https://koinonia.exemple.org" -Appliquer

Export réel, avec 8 téléchargements en parallèle et reprise automatique si le journal existe.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$Destination,
    [Parameter(Mandatory = $true)][string]$Koinonia,
    [ValidateRange(1, 16)][int]$Threads = 8,
    [switch]$Appliquer,
    [string]$Journal
)

$ErrorActionPreference = 'Stop'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch { }

function ConvertTo-Nfc([string]$Texte) { return $Texte.Normalize([Text.NormalizationForm]::FormC) }

function Stop-Export([string]$Message, [int]$Code) {
    Write-Host $Message -ForegroundColor Red
    exit $Code
}

# --- Fonctions partagées avec les runspaces (réseau, noms) -----------------------------------
$fonctionsPartagees = {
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
                $texte = [Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray())
                return [pscustomobject]@{ Code = [int]$r.StatusCode; Contenu = $texte; Message = '' }
            } catch {
                $code = 0; $corps = ''
                $rep = $_.Exception.Response
                if ($rep) {
                    try { $code = [int]$rep.StatusCode } catch { }
                    try {
                        $ms = New-Object IO.MemoryStream
                        $fl = $rep.GetResponseStream()
                        if ($fl.CanSeek) { [void]$fl.Seek(0, [IO.SeekOrigin]::Begin) }
                        $fl.CopyTo($ms)
                        $corps = [Text.Encoding]::UTF8.GetString($ms.ToArray())
                    } catch { }
                    if (-not $corps -and $_.ErrorDetails -and $_.ErrorDetails.Message) { $corps = $_.ErrorDetails.Message }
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

    # Télécharge Url dans le fichier Chemin (écrasé), calcule taille et SHA-256 au passage.
    function Telecharger([string]$Url, [string]$Chemin) {
        $dernier = $null
        for ($essai = 0; $essai -le 3; $essai++) {
            if ($essai -gt 0) { Start-Sleep -Seconds (2 * $essai * $essai) }
            $rep = $null; $flux = $null; $sortie = $null; $sha = $null
            try {
                $req = [Net.HttpWebRequest]::Create($Url)
                $req.Method = 'GET'
                $req.Timeout = 60000
                $req.ReadWriteTimeout = 120000
                $rep = $req.GetResponse()
                $flux = $rep.GetResponseStream()
                $sortie = New-Object IO.FileStream($Chemin, [IO.FileMode]::Create, [IO.FileAccess]::Write, [IO.FileShare]::None)
                $sha = [Security.Cryptography.SHA256]::Create()
                $tampon = New-Object byte[] 262144
                $total = [int64]0
                while (($n = $flux.Read($tampon, 0, $tampon.Length)) -gt 0) {
                    $sortie.Write($tampon, 0, $n)
                    [void]$sha.TransformBlock($tampon, 0, $n, $null, 0)
                    $total += $n
                }
                [void]$sha.TransformFinalBlock($tampon, 0, 0)
                $hash = ([BitConverter]::ToString($sha.Hash) -replace '-', '').ToLowerInvariant()
                return [pscustomobject]@{ Code = 200; Taille = $total; Sha = $hash; Message = '' }
            } catch {
                $code = 0
                $r2 = $_.Exception.Response
                if (-not $r2 -and $_.Exception.InnerException) { $r2 = $_.Exception.InnerException.Response }
                if ($r2) { try { $code = [int]$r2.StatusCode } catch { } }
                $dernier = [pscustomobject]@{ Code = $code; Taille = 0; Sha = ''; Message = $_.Exception.Message }
                if ($code -ne 0 -and $code -ne 429 -and $code -lt 500) { return $dernier }
            } finally {
                if ($sortie) { $sortie.Dispose() }
                if ($flux) { $flux.Dispose() }
                if ($rep) { $rep.Close() }
                if ($sha) { $sha.Dispose() }
            }
        }
        return $dernier
    }

    function Get-Sha256Fichier([string]$Chemin) {
        $f = [IO.File]::OpenRead($Chemin)
        try {
            $sha = [Security.Cryptography.SHA256]::Create()
            try { return ([BitConverter]::ToString($sha.ComputeHash($f)) -replace '-', '').ToLowerInvariant() }
            finally { $sha.Dispose() }
        } finally { $f.Dispose() }
    }

    function Get-NomSuffixe([string]$Nom, [int]$Numero) {
        $ext = [IO.Path]::GetExtension($Nom)
        $racine = [IO.Path]::GetFileNameWithoutExtension($Nom)
        return ('{0}-{1}{2}' -f $racine, $Numero, $ext)
    }

    # Réserve, de façon exclusive entre les runspaces, un nom libre (ni dans le lot, ni sur disque).
    function Reserve-Nom($Noms, [string]$Dossier, [string]$Nom) {
        [Threading.Monitor]::Enter($Noms.SyncRoot)
        try {
            for ($n = 2; $n -lt 100000; $n++) {
                $cand = Get-NomSuffixe $Nom $n
                $cle = $cand.ToLowerInvariant()
                if ($Noms.ContainsKey($cle)) { continue }
                if ([IO.File]::Exists([IO.Path]::Combine($Dossier, $cand))) { continue }
                $Noms[$cle] = $true
                return $cand
            }
            throw 'aucun nom libre'
        } finally { [Threading.Monitor]::Exit($Noms.SyncRoot) }
    }
}
. $fonctionsPartagees

# --- Nom de fichier sûr pour Windows -----------------------------------------------------------
function ConvertTo-NomFichier([string]$Nom) {
    $n = ConvertTo-Nfc ([string]$Nom)
    $n = [regex]::Replace($n, '[\u00A0\u2007\u202F\u3000]', ' ')
    $n = [regex]::Replace($n, '[<>:"/\\|?*\u0000-\u001F\u007F]', '_')
    $n = $n.Trim().TrimEnd(' ', '.')
    $ext = [IO.Path]::GetExtension($n)
    $racine = [IO.Path]::GetFileNameWithoutExtension($n)
    if ($ext -ine '.jpg' -and $ext -ine '.jpeg') { $racine = $n; $ext = '.jpg' }
    $racine = $racine.TrimEnd(' ', '.')
    if ($racine.Length -gt 180) { $racine = $racine.Substring(0, 180).TrimEnd(' ', '.') }
    if (-not $racine) { $racine = 'photo' }
    $avantPoint = $racine.Split('.')[0].Trim().ToUpperInvariant()
    if ($avantPoint -match '^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$') { $racine = '_' + $racine }
    return (ConvertTo-Nfc ($racine + $ext.ToLowerInvariant()))
}

# --- Contrôles ------------------------------------------------------------------------------
$Koinonia = $Koinonia.Trim().TrimEnd('/')
if ($Koinonia -notmatch '^https?://') {
    Stop-Export "L'adresse de Koinonia doit commencer par https:// (sans « / » final)." 1
}
if (-not [IO.Path]::IsPathRooted($Destination)) { $Destination = Join-Path $PWD.ProviderPath $Destination }
$Destination = [IO.Path]::GetFullPath($Destination).TrimEnd('\', '/')
if ([IO.File]::Exists($Destination)) { Stop-Export "La destination est un fichier, pas un dossier : $Destination" 1 }
if (-not $Journal) { $Journal = [IO.Path]::Combine($Destination, 'koinonia-export.csv') }
elseif (-not [IO.Path]::IsPathRooted($Journal)) { $Journal = [IO.Path]::GetFullPath((Join-Path $PWD.ProviderPath $Journal)) }

# --- Ticket (nécessaire même en simulation : la liste vient du serveur) ----------------------
$ticketJeton = $env:KOINONIA_TICKET
if (-not $ticketJeton) {
    $saisie = Read-Host -Prompt 'Ticket d''export (saisie masquée)' -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($saisie)
    try { $ticketJeton = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}
if (-not $ticketJeton -or -not $ticketJeton.Trim().StartsWith('kme_')) {
    Stop-Export "Le ticket est absent ou invalide (il doit commencer par kme_)." 1
}
$ticketJeton = $ticketJeton.Trim()

$codeSortie = 0
try {
    # --- Liste des photos (lecture seule) ----------------------------------------------------
    $auth = @{ Authorization = "Bearer $ticketJeton" }
    $photos = New-Object System.Collections.ArrayList
    $curseur = $null
    $messageFatal = $null
    $pages = 0
    do {
        $pages++
        if ($curseur) { $jsonListe = ConvertTo-Json -Compress -InputObject ([ordered]@{ cursor = $curseur }) } else { $jsonListe = '{}' }
        $rep = Appeler 'POST' "$Koinonia/api/media/export/list" $auth ([Text.Encoding]::UTF8.GetBytes($jsonListe)) 'application/json; charset=utf-8'
        if ($rep.Code -ne 200) {
            if ($rep.Code -eq 401 -or $rep.Code -eq 403) { $messageFatal = $rep.Message }
            elseif ($rep.Code -eq 0) { $messageFatal = "Koinonia est injoignable : " + $rep.Message }
            else { $messageFatal = ("La liste des photos a échoué (HTTP {0}) {1}" -f $rep.Code, $rep.Message) }
            break
        }
        $page = ConvertFrom-Json $rep.Contenu
        foreach ($p in @($page.photos)) {
            if ($null -eq $p) { continue }
            [void]$photos.Add([pscustomobject]@{ PhotoId = [string]$p.photoId; Filename = [string]$p.filename; Taille = [int64]$p.size })
        }
        $curseur = $null
        if ($page.nextCursor) { $curseur = [string]$page.nextCursor }
    } while ($curseur -and $pages -lt 1000)

    if ($messageFatal) {
        Write-Host ("ARRÊT : {0}" -f $messageFatal) -ForegroundColor Red
        $codeSortie = 2
    } else {
        # --- Reprise : journal relu ------------------------------------------------------------
        $connus = @{}
        if ([IO.File]::Exists($Journal)) {
            foreach ($ligne in (Import-Csv -LiteralPath $Journal -Delimiter ';' -Encoding UTF8)) {
                if (-not $ligne.photoId) { continue }
                if ($ligne.statut -eq 'écrite' -or $ligne.statut -eq 'déjà présente') { $connus[[string]$ligne.photoId] = ConvertTo-Nfc ([string]$ligne.fichier) }
                else { $connus.Remove([string]$ligne.photoId) }
            }
        }

        # --- Attribution des noms (thread principal, ordre de la liste) ---------------------------
        $noms = [hashtable]::Synchronized(@{})
        $elements = New-Object System.Collections.ArrayList
        foreach ($p in $photos) {
            $nom = $null
            if ($connus.ContainsKey($p.PhotoId)) {
                $cle = $connus[$p.PhotoId].ToLowerInvariant()
                if (-not $noms.ContainsKey($cle)) { $noms[$cle] = $true; $nom = $connus[$p.PhotoId] }
            }
            [void]$elements.Add([pscustomobject]@{ PhotoId = $p.PhotoId; Filename = $p.Filename; Taille = $p.Taille; Nom = $nom; Connu = [bool]$nom })
        }
        foreach ($e in $elements) {
            if ($e.Nom) { continue }
            $base = ConvertTo-NomFichier $e.Filename
            $cand = $base
            $n = 2
            while ($noms.ContainsKey($cand.ToLowerInvariant())) { $cand = Get-NomSuffixe $base $n; $n++ }
            $noms[$cand.ToLowerInvariant()] = $true
            $e.Nom = $cand
        }

        # --- Simulation ----------------------------------------------------------------------
        if (-not $Appliquer) {
            Write-Host "SIMULATION : rien n'est téléchargé ni écrit. Ajoutez -Appliquer pour exporter." -ForegroundColor Yellow
            $presentes = 0; $aEcrire = 0
            foreach ($e in $elements) {
                $chemin = [IO.Path]::Combine($Destination, $e.Nom)
                $deja = $false
                if ([IO.File]::Exists($chemin)) {
                    if ($e.Connu -or ((New-Object IO.FileInfo($chemin)).Length -eq $e.Taille)) { $deja = $true }
                }
                if ($deja) { $presentes++; Write-Host ("  déjà présente : {0}" -f $e.Nom) }
                else { $aEcrire++; Write-Host ("  à écrire      : {0}" -f $e.Nom) }
            }
            Write-Host ''
            Write-Host ("Bilan : {0} photo(s), dont {1} à écrire et {2} déjà présente(s)." -f $elements.Count, $aEcrire, $presentes)
        } else {
            # --- Préparation de la destination et du journal -----------------------------------
            [void][IO.Directory]::CreateDirectory($Destination)
            $utf8Bom = New-Object System.Text.UTF8Encoding($true)
            function Add-Journal([string]$Fichier, [string]$Statut, [string]$Motif, [string]$PhotoId, [string]$Sha) {
                $champs = @($Fichier, $Statut, $Motif, $PhotoId, $Sha) | ForEach-Object { '"' + ([string]$_).Replace('"', '""') + '"' }
                [IO.File]::AppendAllText($script:Journal, (($champs -join ';') + "`r`n"), $script:utf8Bom)
            }
            if (-not [IO.File]::Exists($Journal)) {
                [IO.File]::WriteAllText($Journal, "fichier;statut;motif;photoId;sha256`r`n", $utf8Bom)
            }

            # --- Travail d'une photo (exécuté dans un runspace) ---------------------------------
            $travail = {
                param($Photo, $Base, $Jeton, $Dest, $Noms, $Arret, $Defs)
                $ErrorActionPreference = 'Stop'
                try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch { }
                . ([scriptblock]::Create($Defs))

                $nomFinal = $Photo.Nom
                $res = { param($s, $m, $f, $h, $saut) [pscustomobject]@{ PhotoId = $Photo.PhotoId; Nom = $nomFinal; Statut = $s; Motif = $m; Fatal = $f; Sha = $h; Saute = $saut } }
                if ($Arret.Stop) { return (& $res 'annulé' '' $false '' $false) }
                $auth = @{ Authorization = "Bearer $Jeton" }
                $typeJson = 'application/json; charset=utf-8'
                $part = $null
                $chemin = [IO.Path]::Combine($Dest, $nomFinal)
                $envoyerDone = {
                    param($statut, $motif)
                    $d = [ordered]@{ photoId = $Photo.PhotoId; status = $statut }
                    if ($motif) { $d.reason = ([string]$motif).Substring(0, [Math]::Min(200, ([string]$motif).Length)) }
                    try { [void](Appeler 'POST' "$Base/api/media/export/done" $auth ([Text.Encoding]::UTF8.GetBytes((ConvertTo-Json -Compress -InputObject $d))) $typeJson) } catch { }
                }
                try {
                    # Reprise par le journal : fichier présent à la taille annoncée par la liste.
                    if ($Photo.Connu -and [IO.File]::Exists($chemin) -and ((New-Object IO.FileInfo($chemin)).Length -eq $Photo.Taille)) {
                        return (& $res 'déjà présente' '' $false '' $true)
                    }
                    $corpsSign = [Text.Encoding]::UTF8.GetBytes((ConvertTo-Json -Compress -InputObject ([ordered]@{ photoId = $Photo.PhotoId })))
                    $tour = 0
                    $meme = $false
                    while ($true) {
                        $tour++
                        $sign = Appeler 'POST' "$Base/api/media/export/sign" $auth $corpsSign $typeJson
                        if ($sign.Code -eq 401 -or $sign.Code -eq 403) { return (& $res 'erreur' $sign.Message $true '' $false) }
                        if ($sign.Code -eq 404) { return (& $res 'indisponible' 'photo indisponible (refusée entre-temps)' $false '' $false) }
                        if ($sign.Code -ne 200) { return (& $res 'erreur' ("signature : HTTP {0} {1}" -f $sign.Code, $sign.Message) $false '' $false) }
                        $s = ConvertFrom-Json $sign.Contenu
                        $taille = [int64]$s.size
                        if ($Arret.Stop) { return (& $res 'annulé' '' $false '' $false) }

                        $existe = [IO.File]::Exists($chemin)
                        if ($existe) { $tailleExistant = (New-Object IO.FileInfo($chemin)).Length }
                        if ($existe -and $Photo.Connu -and $tailleExistant -eq $taille) {
                            & $envoyerDone 'PRESENT' ''
                            return (& $res 'déjà présente' '' $false '' $true)
                        }
                        $meme = $false
                        if ($existe) {
                            if ($tailleExistant -eq $taille) { $meme = $true }
                            else {
                                # Fichier différent : jamais écrasé, nom suffixé.
                                $nomFinal = Reserve-Nom $Noms $Dest $nomFinal
                                $chemin = [IO.Path]::Combine($Dest, $nomFinal)
                            }
                        }
                        $part = $chemin + '.part'
                        $d = Telecharger ([string]$s.url) $part
                        if ($d.Code -eq 403 -and $tour -lt 2) { continue }   # adresse signée expirée : une seule redemande
                        if ($d.Code -ne 200) {
                            if ([IO.File]::Exists($part)) { Remove-Item -LiteralPath $part -Force -ErrorAction SilentlyContinue }
                            $motif = ("téléchargement : HTTP {0} {1}" -f $d.Code, $d.Message)
                            & $envoyerDone 'ERROR' $motif
                            return (& $res 'erreur' $motif $false '' $false)
                        }
                        break
                    }
                    if ($d.Taille -ne $taille) {
                        Remove-Item -LiteralPath $part -Force -ErrorAction SilentlyContinue
                        $motif = ("taille reçue {0} au lieu de {1}" -f $d.Taille, $taille)
                        & $envoyerDone 'ERROR' $motif
                        return (& $res 'erreur' $motif $false '' $false)
                    }
                    if ($meme) {
                        if ((Get-Sha256Fichier $chemin) -eq $d.Sha) {
                            Remove-Item -LiteralPath $part -Force
                            & $envoyerDone 'PRESENT' ''
                            return (& $res 'déjà présente' '' $false $d.Sha $false)
                        }
                        $nomFinal = Reserve-Nom $Noms $Dest $nomFinal
                        $chemin = [IO.Path]::Combine($Dest, $nomFinal)
                    }
                    Move-Item -LiteralPath $part -Destination $chemin
                    $part = $null
                    & $envoyerDone 'WRITTEN' ''
                    return (& $res 'écrite' '' $false $d.Sha $false)
                } catch {
                    if ($part -and [IO.File]::Exists($part)) { Remove-Item -LiteralPath $part -Force -ErrorAction SilentlyContinue }
                    $motif = $_.Exception.Message
                    & $envoyerDone 'ERROR' $motif
                    return (& $res 'erreur' $motif $false '' $false)
                }
            }

            # --- Téléchargement parallèle ------------------------------------------------------
            $compte = @{ 'écrite' = 0; 'déjà présente' = 0; 'indisponible' = 0; 'erreur' = 0 }
            $sautes = 0
            $arret = [hashtable]::Synchronized(@{ Stop = $false })
            $defs = $fonctionsPartagees.ToString()
            $pool = [runspacefactory]::CreateRunspacePool(1, $Threads)
            $pool.Open()
            $taches = New-Object System.Collections.ArrayList
            foreach ($e in $elements) {
                $ps = [powershell]::Create()
                $ps.RunspacePool = $pool
                [void]$ps.AddScript($travail).AddArgument($e).AddArgument($Koinonia).AddArgument($ticketJeton).AddArgument($Destination).AddArgument($noms).AddArgument($arret).AddArgument($defs)
                [void]$taches.Add([pscustomobject]@{ PS = $ps; Handle = $ps.BeginInvoke() })
            }
            $total = $taches.Count
            $faits = 0
            try {
                while ($taches.Count -gt 0) {
                    for ($k = $taches.Count - 1; $k -ge 0; $k--) {
                        $t = $taches[$k]
                        if (-not $t.Handle.IsCompleted) { continue }
                        try { $sortie = @($t.PS.EndInvoke($t.Handle)) } catch { $sortie = @() }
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
                            if ($r.Saute) { $sautes++; $compte['déjà présente']++; continue }
                            Add-Journal $r.Nom $r.Statut $r.Motif $r.PhotoId $r.Sha
                            $compte[$r.Statut]++
                            if ($r.Statut -ne 'écrite' -and $r.Statut -ne 'déjà présente') {
                                Write-Host ("  {0} : {1} {2}" -f $r.Statut, $r.Nom, $r.Motif) -ForegroundColor DarkYellow
                            }
                        }
                    }
                    Write-Progress -Activity 'Export depuis Koinonia' -Status ("{0} / {1}" -f $faits, $total) -PercentComplete ([int](100 * $faits / [Math]::Max(1, $total)))
                    Start-Sleep -Milliseconds 150
                }
            } finally {
                $arret.Stop = $true
                foreach ($t in $taches) { try { $t.PS.Dispose() } catch { } }
                $pool.Close()
                $pool.Dispose()
                Write-Progress -Activity 'Export depuis Koinonia' -Completed
            }

            Write-Host ''
            if ($messageFatal) {
                Write-Host ("ARRÊT : {0}" -f $messageFatal) -ForegroundColor Red
                Write-Host "L'export est interrompu. Les photos déjà écrites restent ; relancez avec le même journal (ou demandez un nouveau ticket)."
                $codeSortie = 2
            }
            Write-Host ("Bilan : {0} écrite(s), {1} déjà présente(s), {2} indisponible(s), {3} erreur(s)." -f $compte['écrite'], $compte['déjà présente'], $compte['indisponible'], $compte['erreur'])
            if ($sautes -gt 0) { Write-Host ("{0} photo(s) sautée(s) (déjà exportées d'après le journal)." -f $sautes) }
            Write-Host ("Journal : {0}" -f $Journal)
        }
    }
} finally {
    $ticketJeton = $null
    $auth = $null
    $env:KOINONIA_TICKET = $null
}
if ($codeSortie -ne 0) { exit $codeSortie }
