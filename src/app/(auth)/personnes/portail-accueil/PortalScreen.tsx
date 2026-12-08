"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, Download, ExternalLink, Trash2 } from "lucide-react";
import { Alert, Button, ConfirmModal, IconButton, StatusChip, TabPanel, Tabs, buttonClasses, useToast } from "@/components/ui";
import SiteRenderer from "@/components/site/SiteRenderer";
import SitePagesEditor from "@/components/site-editor/SitePagesEditor";
import SitePreviewDialog from "@/components/site-editor/SitePreviewDialog";
import ThemeFields, { Card } from "@/components/site-editor/ThemeFields";
import { contrastIssues } from "@/lib/site-engine/contrast";
import { assetIdsOf, journeyHref, type JourneyLinks, type SiteDocument } from "@/lib/site-engine/site-schemas";
import { useApi } from "@/app/(auth)/evenements/billetterie/use-api";
import type { PortalView } from "@/modules/portal";
import { portalWarnings } from "./warnings";

interface Asset {
  id: string;
  name: string;
  alt: string;
  usedIn: { draft: string[]; published: string[] };
}

type Tab = "content" | "share";

const when = (iso: string) => new Date(iso).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "long", timeStyle: "short" });

export default function PortalScreen({
  initial,
  churchName,
  canPublish,
  journeys,
  forms,
  address,
  qrPng,
  qrSvg,
}: {
  readonly initial: PortalView;
  readonly churchName: string;
  readonly canPublish: boolean;
  readonly journeys: JourneyLinks;
  readonly forms: readonly { slug: string; title: string }[];
  readonly address: string;
  readonly qrPng: string;
  readonly qrSvg: string;
}) {
  const { call, busy } = useApi();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("content");
  const [view, setView] = useState(initial);
  const [doc, setDoc] = useState<SiteDocument>(initial.draft);
  const [dirty, setDirty] = useState(false);
  const [confirm, setConfirm] = useState<"publish" | "withdraw" | null>(null);
  const [previewPage, setPreviewPage] = useState<string | undefined>();
  const [fullPreview, setFullPreview] = useState(false);
  const [library, setLibrary] = useState<Asset[]>([]);
  const [removing, setRemoving] = useState<Asset | null>(null);

  const assetUrl = (id: string, width?: number) => `/api/portal/assets/${id}${width ? `?w=${width}` : ""}`;
  const issues = contrastIssues(doc).map((i) => i.message);
  const warnings = portalWarnings(doc, (target) => !!journeyHref(journeys, target));

  const edit = (fn: (d: SiteDocument) => void) => {
    setDoc((prev) => {
      const next = structuredClone(prev);
      fn(next);
      return next;
    });
    setDirty(true);
  };

  // Quitter avec des modifications non enregistrées : le navigateur demande confirmation.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const loadAssets = useCallback(
    () =>
      fetch("/api/portal/assets")
        .then((res) => (res.ok ? res.json() : null))
        .then((body: Asset[] | null) => {
          if (Array.isArray(body)) setLibrary(body);
        })
        .catch(() => undefined),
    []
  );
  useEffect(() => {
    void loadAssets();
  }, [loadAssets]);

  const upload = async (file: File, alt: string, then: (id: string) => void) => {
    const body = new FormData();
    body.set("file", file);
    body.set("alt", alt);
    const res = await fetch("/api/portal/assets", { method: "POST", body });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.error ?? "Dépôt refusé");
      return;
    }
    await loadAssets();
    then(data.id as string);
  };
  const tools = { assetUrl, upload, library, pool: [...new Set([...assetIdsOf(doc), ...library.map((a) => a.id)])] };

  const apply = (next: PortalView | null) => {
    if (next) {
      setView(next);
      setDoc(next.draft);
      setDirty(false);
    }
    return next;
  };
  const save = async () => {
    apply(await call<PortalView>("/api/portal", "PUT", { document: doc, updatedAt: view.updatedAt }, "Brouillon enregistré"));
    await loadAssets();
  };
  const confirmed = async () => {
    const next =
      confirm === "publish"
        ? await call<PortalView>("/api/portal/publish", "POST", { updatedAt: view.updatedAt }, "Portail publié")
        : await call<PortalView>("/api/portal/publish", "DELETE", undefined, "Portail retiré");
    // Retrait avec des modifications en cours : elles restent à l'écran.
    if (next && confirm === "withdraw" && dirty) setView(next);
    else apply(next);
    if (next) setConfirm(null);
    await loadAssets();
  };
  const remove = async () => {
    if (!removing) return;
    await call(`/api/portal/assets/${removing.id}`, "DELETE", undefined, "Image supprimée");
    setRemoving(null);
    await loadAssets();
  };
  const copy = () =>
    navigator.clipboard.writeText(address).then(
      () => toast.success("Adresse copiée"),
      () => toast.error("Copie impossible : sélectionnez l'adresse.")
    );

  const renderer = { document: doc, journeys, title: churchName, assetUrl, pageHref: () => "#" };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <StatusChip tone={view.published ? "success" : "neutral"}>{view.published ? "Publié" : "Non publié"}</StatusChip>
        {view.published && view.unpublishedChanges && <StatusChip tone="warning">Modifications non publiées</StatusChip>}
        {view.publishedAt && (
          <span className="text-[13px] text-ink-muted">
            Publié le {when(view.publishedAt)}
            {view.publishedBy ? ` par ${view.publishedBy}` : ""}
          </span>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          <Button type="button" variant="secondary" disabled={busy || !dirty} onClick={save}>Enregistrer le brouillon</Button>
          {canPublish && (
            <Button type="button" disabled={busy || dirty || issues.length > 0} onClick={() => setConfirm("publish")}>{view.published ? "Republier" : "Publier"}</Button>
          )}
          {canPublish && view.published && <Button type="button" variant="secondary" disabled={busy} onClick={() => setConfirm("withdraw")}>Retirer</Button>}
        </div>
      </div>
      {!canPublish && <p className="text-[13px] text-ink-muted">Vous préparez le portail ; sa publication revient au responsable de l&apos;intégration, à l&apos;administration ou au secrétariat.</p>}
      {dirty && <p className="text-[13px] text-ink-muted">Modifications non enregistrées : enregistrez le brouillon avant de publier.</p>}
      {issues.length > 0 && (
        <Alert tone="danger" title="Textes peu lisibles.">
          <ul className="list-disc pl-5">{issues.map((m) => <li key={m}>{m}</li>)}</ul>
        </Alert>
      )}
      {warnings.length > 0 && (
        <Alert tone="warning" title="Certains éléments ne seront pas montrés au public.">
          <ul className="list-disc pl-5">{warnings.map((m) => <li key={m}>{m}</li>)}</ul>
        </Alert>
      )}

      <Tabs
        ariaLabel="Portail des nouveaux"
        idBase="portal"
        value={tab}
        onChange={setTab}
        tabs={[{ value: "content", label: "Contenu" }, { value: "share", label: "Diffusion" }]}
      />
      <TabPanel idBase="portal" value={tab}>
        {tab === "content" ? (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_1fr]">
            <div className="min-w-0 space-y-4">
              <ThemeFields doc={doc} edit={edit} tools={tools} />
              <SitePagesEditor doc={doc} edit={edit} tools={tools} options={{ usage: "portal", journeys, forms }} />
              {library.length > 0 && (
                <Card title="Images du portail">
                  <ul className="space-y-2">
                    {library.map((a) => {
                      const used = a.usedIn.draft.length + a.usedIn.published.length > 0;
                      return (
                        <li key={a.id} className="flex items-center gap-3">
                          {/* eslint-disable-next-line @next/next/no-img-element -- miniature servie par l'API de l'équipe */}
                          <img src={assetUrl(a.id, 640)} alt="" className="h-12 w-16 rounded-chip border border-line object-cover" />
                          <span className="min-w-0 flex-1 truncate text-[15px] text-ink">{a.alt}</span>
                          {used ? (
                            <span className="text-[13px] text-ink-muted">Utilisée</span>
                          ) : (
                            <IconButton icon={Trash2} aria-label={`Supprimer l'image « ${a.alt} »`} onClick={() => setRemoving(a)} />
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </Card>
              )}
            </div>
            <div className="min-w-0 space-y-2 lg:sticky lg:top-[calc(var(--k-sticky-top,56px)+3.5rem)] lg:self-start">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-semibold text-ink">Aperçu du brouillon</h2>
                <Button type="button" size="sm" variant="secondary" onClick={() => setFullPreview(true)}>Voir en plein écran</Button>
              </div>
              <div className="max-h-[70vh] overflow-auto rounded-card border border-line">
                <SiteRenderer {...renderer} pageSlug={previewPage} onNavigate={setPreviewPage} />
              </div>
              <SitePreviewDialog open={fullPreview} onClose={() => setFullPreview(false)} renderer={renderer} />
            </div>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Adresse permanente">
              <p className="break-all rounded-control border border-line bg-surface-sunken px-3 py-2 text-[15px] text-ink">{address}</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="secondary" onClick={copy}><Copy className="size-4" aria-hidden="true" /> Copier l&apos;adresse</Button>
                {view.published && (
                  <a href={address} target="_blank" rel="noreferrer" className={buttonClasses("secondary")}>
                    <ExternalLink className="size-4" aria-hidden="true" /> Ouvrir la page publique
                  </a>
                )}
              </div>
              <p className="text-[13px] text-ink-muted">Cette adresse et le QR code ne changent jamais avec les contenus : ils peuvent être imprimés.</p>
              {!view.published && <p className="text-[13px] text-ink-muted">Tant que le portail n&apos;est pas publié, l&apos;adresse affiche « page non disponible ».</p>}
            </Card>
            <Card title="QR code">
              {/* eslint-disable-next-line @next/next/no-img-element -- image générée, aucune optimisation utile */}
              <img src={qrSvg} alt={`QR code menant à ${address}`} className="size-56 rounded-card border border-line" />
              <div className="flex flex-wrap gap-2">
                <a href={qrPng} download="qr-portail-accueil.png" className={buttonClasses("secondary")}><Download className="size-4" aria-hidden="true" /> PNG haute définition</a>
                <a href={qrSvg} download="qr-portail-accueil.svg" className={buttonClasses("secondary")}><Download className="size-4" aria-hidden="true" /> SVG</a>
              </div>
            </Card>
          </div>
        )}
      </TabPanel>

      {confirm && (
        <ConfirmModal
          open
          title={confirm === "publish" ? "Publier le portail des nouveaux ?" : "Retirer le portail des nouveaux ?"}
          message={
            confirm === "publish"
              ? "Le dernier brouillon enregistré sera visible de tout le monde, sans connexion."
              : "La page publique affichera « page non disponible ». Le brouillon est conservé."
          }
          confirmLabel={confirm === "publish" ? "Publier" : "Retirer"}
          variant={confirm === "publish" ? "primary" : "danger"}
          confirming={busy}
          onConfirm={() => void confirmed()}
          onCancel={() => {
            if (!busy) setConfirm(null);
          }}
        />
      )}
      {removing && (
        <ConfirmModal
          open
          title="Supprimer cette image ?"
          message={`« ${removing.alt} » sera supprimée définitivement.`}
          confirmLabel="Supprimer"
          confirming={busy}
          onConfirm={() => void remove()}
          onCancel={() => {
            if (!busy) setRemoving(null);
          }}
        />
      )}
    </div>
  );
}
