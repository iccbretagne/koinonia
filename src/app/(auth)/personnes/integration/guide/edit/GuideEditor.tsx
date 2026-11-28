"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Eye, FileText, Plus, Trash2 } from "lucide-react";
import { Alert, Button, Checkbox, ConfirmModal, IconButton, Input, Select, StatusChip, TabPanel, Tabs, buttonClasses, useToast } from "@/components/ui";
import SiteRenderer from "@/components/site/SiteRenderer";
import { PageSections, type EditorUsage } from "@/components/site-editor/SitePagesEditor";
import ThemeFields, { Card } from "@/components/site-editor/ThemeFields";
import { useApi } from "@/app/(auth)/evenements/billetterie/use-api";
import { paths } from "@/lib/paths";
import { contrastIssues } from "@/lib/site-engine/contrast";
import { assetUsagesOf, type SiteDocument } from "@/lib/site-engine/site-schemas";
import type { GuideDraftView } from "@/modules/integration";
import { GUIDE_MAX_PAGES, guideChapters, readerDocument } from "@/modules/integration/schemas";
import GuideReader from "../GuideReader";
import { guideAssetUrl, guideScreenHref } from "../screens";
import { addChapter, moveChapter, removeChapter, renameChapter, siblingOf } from "./chapters";

interface Asset {
  id: string;
  kind: "image" | "pdf";
  name: string;
  alt: string;
  usedIn: { draft: string[]; published: string[] };
}

type Tab = "content" | "theme";

const when = (iso: string) => new Date(iso).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "long", timeStyle: "short" });

/** Adresse d'un chapitre : saisie libre, appliquée à la sortie du champ (les sous-chapitres suivent). */
function SlugField({ slug, onCommit }: { readonly slug: string; readonly onCommit: (slug: string) => string | null }) {
  const [value, setValue] = useState(slug);
  const [error, setError] = useState<string | undefined>();
  return (
    <Input
      label="Adresse du chapitre"
      hint="Elle fait partie du lien direct vers le chapitre."
      value={value}
      error={error}
      maxLength={40}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => {
        const refused = onCommit(value.trim());
        setError(refused ?? undefined);
      }}
    />
  );
}

export default function GuideEditor({ initial }: { readonly initial: GuideDraftView }) {
  const { call, busy } = useApi();
  const toast = useToast();
  const [view, setView] = useState(initial);
  const [doc, setDoc] = useState<SiteDocument>(initial.draft);
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState<Tab>("content");
  const [selected, setSelected] = useState(0);
  const [readerChapter, setReaderChapter] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"publish" | "withdraw" | "chapter" | null>(null);
  const [library, setLibrary] = useState<Asset[]>([]);
  const [removing, setRemoving] = useState<Asset | null>(null);

  const index = Math.min(selected, doc.pages.length - 1);
  const page = doc.pages[index];
  const hasChildren = doc.pages.some((p) => p.parent === page.slug);
  const issues = contrastIssues(doc).map((i) => i.message);

  const edit = (fn: (d: SiteDocument) => void) => {
    setDoc((prev) => {
      const next = structuredClone(prev);
      fn(next);
      return next;
    });
    setDirty(true);
  };
  /** Modification de la liste des chapitres, suivie de la position à afficher. */
  const restructure = (fn: (d: SiteDocument) => number) => {
    const next = structuredClone(doc);
    setSelected(fn(next));
    setDoc(next);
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
      fetch("/api/integration/guide/assets")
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

  const send = async (body: FormData, then: (id: string) => void) => {
    const res = await fetch("/api/integration/guide/assets", { method: "POST", body });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.error ?? "Dépôt refusé");
      return;
    }
    await loadAssets();
    then(data.id as string);
  };
  const upload = async (file: File, alt: string, then: (id: string) => void) => {
    const body = new FormData();
    body.set("file", file);
    body.set("alt", alt);
    await send(body, then);
  };
  const uploadPdf = async (file: File, title: string, then: (id: string) => void) => {
    const body = new FormData();
    body.set("file", file);
    body.set("kind", "pdf");
    body.set("name", title);
    await send(body, then);
  };

  const images = library.filter((a) => a.kind === "image");
  const imageIds = assetUsagesOf(doc).filter((u) => !u.pdf).map((u) => u.assetId);
  // « Utilisé » : brouillon et version publiée enregistrés, mais aussi le brouillon à l'écran.
  const onScreen = new Set(assetUsagesOf(doc).map((u) => u.assetId));
  const tools = { assetUrl: guideAssetUrl, upload, library: images, pool: [...new Set([...imageIds, ...images.map((a) => a.id)])] };
  const options: EditorUsage = {
    usage: "guide",
    documents: { list: library.filter((a) => a.kind === "pdf").map((a) => ({ id: a.id, name: a.name })), upload: uploadPdf },
  };

  const apply = (next: GuideDraftView | null) => {
    if (next) {
      setView(next);
      setDoc(next.draft);
      setDirty(false);
    }
    return next;
  };
  const save = async () => {
    apply(await call<GuideDraftView>("/api/integration/guide/draft", "PUT", { document: doc, updatedAt: view.updatedAt }, "Brouillon enregistré"));
    await loadAssets();
  };
  const confirmed = async () => {
    if (confirm === "chapter") {
      restructure((d) => {
        removeChapter(d, index);
        return 0;
      });
      setConfirm(null);
      return;
    }
    const next =
      confirm === "publish"
        ? await call<GuideDraftView>("/api/integration/guide/publish", "POST", { updatedAt: view.updatedAt }, "Guide publié")
        : await call<GuideDraftView>("/api/integration/guide/publish", "DELETE", undefined, "Guide retiré");
    // Retrait avec des modifications en cours : elles restent à l'écran.
    if (next && confirm === "withdraw" && dirty) setView(next);
    else apply(next);
    if (next) setConfirm(null);
    await loadAssets();
  };
  const remove = async () => {
    if (!removing) return;
    await call(`/api/integration/guide/assets/${removing.id}`, "DELETE", undefined, "Fichier supprimé");
    setRemoving(null);
    await loadAssets();
  };

  const chapters = guideChapters(doc).flatMap((c) => [c.page, ...c.children]);
  const chapterOptions = chapters.map((p) => ({
    value: String(doc.pages.indexOf(p)),
    label: `${p.parent ? "— " : ""}${p.title || p.slug}${p.hidden ? " (masqué)" : ""}`,
  }));
  const parents = doc.pages.filter((p, i) => i > 0 && !p.parent && p !== page);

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
          <Link href={paths.integration.guide()} className={buttonClasses("ghost")}>Voir le guide publié</Link>
          <Button type="button" variant="secondary" disabled={busy || !dirty} onClick={save}>Enregistrer le brouillon</Button>
          <Button type="button" disabled={busy || dirty || issues.length > 0} onClick={() => setConfirm("publish")}>{view.published ? "Republier" : "Publier"}</Button>
          {view.published && <Button type="button" variant="secondary" disabled={busy} onClick={() => setConfirm("withdraw")}>Retirer</Button>}
        </div>
      </div>
      {dirty && <p className="text-[13px] text-ink-muted">Modifications non enregistrées : enregistrez le brouillon avant de publier.</p>}
      <Alert tone="info" title="Avant de publier.">
        N&apos;écrivez aucune coordonnée personnelle : « Contacts utiles » ne cite que des adresses et des canaux de fonction. Koinonia ne protège que l&apos;affichage d&apos;un lien Canva : réglez son partage dans Canva.
      </Alert>
      {issues.length > 0 && (
        <Alert tone="danger" title="Textes peu lisibles.">
          <ul className="list-disc pl-5">{issues.map((m) => <li key={m}>{m}</li>)}</ul>
        </Alert>
      )}

      {readerChapter !== null ? (
        <section className="space-y-4" aria-label="Aperçu lecteur">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold text-ink">Aperçu : ce que lira l&apos;équipe après publication</h2>
            <Button type="button" variant="secondary" onClick={() => setReaderChapter(null)}>Revenir à la rédaction</Button>
          </div>
          <GuideReader document={readerDocument(doc)} chapter={readerChapter} onSelect={setReaderChapter} />
        </section>
      ) : (
        <>
          <Tabs ariaLabel="Rédaction du guide" idBase="guide" value={tab} onChange={setTab} tabs={[{ value: "content", label: "Contenu" }, { value: "theme", label: "Apparence" }]} />
          <TabPanel idBase="guide" value={tab}>
            <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_1fr]">
              <div className="min-w-0 space-y-4">
                {tab === "theme" ? (
                  <ThemeFields doc={doc} edit={edit} tools={tools} />
                ) : (
                  <>
                    <Card title={`Chapitres (${doc.pages.length}/${GUIDE_MAX_PAGES})`}>
                      <Select label="Chapitre en cours" value={String(index)} options={chapterOptions} onChange={(e) => setSelected(Number(e.target.value))} />
                      <Input label="Titre" value={page.title} maxLength={60} onChange={(e) => edit((d) => void (d.pages[index].title = e.target.value))} />
                      {index > 0 && (
                        <>
                          <SlugField
                            key={`${index}:${page.slug}`}
                            slug={page.slug}
                            onCommit={(slug) => {
                              const next = structuredClone(doc);
                              const refused = renameChapter(next, index, slug);
                              if (!refused && slug !== page.slug) {
                                setDoc(next);
                                setDirty(true);
                              }
                              return refused;
                            }}
                          />
                          <Select
                            label="Rangé sous"
                            disabled={hasChildren}
                            hint={hasChildren ? "Ce chapitre a des sous-chapitres : un seul niveau est possible." : undefined}
                            value={page.parent ?? ""}
                            options={[{ value: "", label: "Aucun (chapitre principal)" }, ...parents.map((p) => ({ value: p.slug, label: p.title }))]}
                            onChange={(e) => edit((d) => void (d.pages[index].parent = e.target.value || undefined))}
                          />
                          <label className="flex min-h-11 items-center gap-3 text-[15px] text-ink">
                            <Checkbox checked={!!page.hidden} onChange={(e) => edit((d) => void (d.pages[index].hidden = e.target.checked || undefined))} /> Masquer aux lecteurs
                          </label>
                          <div className="flex gap-1">
                            <IconButton size="sm" icon={ArrowUp} aria-label="Monter le chapitre" disabled={siblingOf(doc, index, -1) < 0} onClick={() => restructure((d) => moveChapter(d, index, -1))} />
                            <IconButton size="sm" icon={ArrowDown} aria-label="Descendre le chapitre" disabled={siblingOf(doc, index, 1) < 0} onClick={() => restructure((d) => moveChapter(d, index, 1))} />
                            <IconButton size="sm" icon={Trash2} aria-label="Supprimer le chapitre" onClick={() => setConfirm("chapter")} />
                          </div>
                        </>
                      )}
                      {doc.pages.length < GUIDE_MAX_PAGES && (
                        <div className="flex flex-wrap gap-2">
                          <Button type="button" variant="secondary" size="sm" onClick={() => restructure((d) => addChapter(d))}><Plus className="size-4" aria-hidden="true" /> Chapitre</Button>
                          {index > 0 && (
                            <Button type="button" variant="secondary" size="sm" onClick={() => restructure((d) => addChapter(d, page.parent ?? page.slug))}><Plus className="size-4" aria-hidden="true" /> Sous-chapitre</Button>
                          )}
                        </div>
                      )}
                    </Card>
                    <PageSections key={`${index}:${page.slug}`} doc={doc} p={index} edit={edit} tools={tools} options={options} />
                    {library.length > 0 && (
                      <Card title="Images et documents du guide">
                        <ul className="space-y-2">
                          {library.map((a) => {
                            const label = a.kind === "pdf" ? a.name : a.alt;
                            return (
                              <li key={a.id} className="flex items-center gap-3">
                                {a.kind === "pdf" ? (
                                  <FileText className="size-6 shrink-0 text-ink-muted" aria-hidden="true" />
                                ) : (
                                  // eslint-disable-next-line @next/next/no-img-element -- miniature servie par l'API du guide
                                  <img src={guideAssetUrl(a.id, 640)} alt="" className="h-12 w-16 rounded-chip border border-line object-cover" />
                                )}
                                <span className="min-w-0 flex-1 truncate text-[15px] text-ink">{label}</span>
                                {onScreen.has(a.id) || a.usedIn.draft.length + a.usedIn.published.length > 0 ? (
                                  <span className="text-[13px] text-ink-muted">Utilisé</span>
                                ) : (
                                  <IconButton icon={Trash2} aria-label={`Supprimer « ${label} »`} onClick={() => setRemoving(a)} />
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </Card>
                    )}
                  </>
                )}
              </div>
              <div className="min-w-0 space-y-2 lg:sticky lg:top-[calc(var(--k-sticky-top,56px)+3.5rem)] lg:self-start">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-semibold text-ink">Aperçu du chapitre</h2>
                  <Button type="button" size="sm" variant="secondary" onClick={() => setReaderChapter(page.slug)}><Eye className="size-4" aria-hidden="true" /> Voir comme un lecteur</Button>
                </div>
                <div className="max-h-[70vh] overflow-auto rounded-card border border-line">
                  <SiteRenderer document={doc} pageSlug={page.slug} title="Guide du conseiller" chrome={false} assetUrl={guideAssetUrl} pageHref={() => "#"} screenHref={guideScreenHref} onNavigate={() => undefined} />
                </div>
              </div>
            </div>
          </TabPanel>
        </>
      )}

      {confirm && (
        <ConfirmModal
          open
          title={confirm === "publish" ? "Publier le guide ?" : confirm === "withdraw" ? "Retirer le guide ?" : "Supprimer ce chapitre ?"}
          message={
            confirm === "publish"
              ? "Le dernier brouillon enregistré sera lu par l'équipe d'intégration, MSDP et les bergers. Rien n'est public."
              : confirm === "withdraw"
                ? "L'équipe ne verra plus le guide. Le brouillon est conservé."
                : `« ${page.title} » et son contenu seront retirés du brouillon. Ses sous-chapitres deviennent des chapitres.`
          }
          confirmLabel={confirm === "publish" ? "Publier" : confirm === "withdraw" ? "Retirer" : "Supprimer"}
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
          title="Supprimer ce fichier ?"
          message={`« ${removing.kind === "pdf" ? removing.name : removing.alt} » sera supprimé définitivement.`}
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
