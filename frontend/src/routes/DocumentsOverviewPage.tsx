import { useEffect, useState } from 'react';
import type { DragEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import type { Attachment, Application, BundleSourceRef, DocumentBundle } from '@cartella/shared';
import {
  bundleExportUrl,
  defaultExportUrl,
  downloadExport,
  getApplication,
  getDocumentSources,
  saveBundles,
} from '../api/applications.js';
import type { SkippedExportSource } from '../api/applications.js';
import { sameContent } from '../state/sameContent.js';
import ApplicationPageHeader from '../components/application/ApplicationPageHeader.js';
import {
  IconClip,
  IconClose,
  IconDownload,
  IconDropIn,
  IconFile,
  IconGrip,
  IconMail,
  IconPlus,
  IconStack,
  IconTrash,
} from '../components/layout/icons.js';
import { attachmentFileUrl } from '../api/attachments.js';
import { generateId } from '../state/id.js';
import { t as translate, uiLocale, useT } from '../i18n/index.js';

// DocumentsOverviewPage (F1) + DocumentsWorkspace (F2): F1's read-only "what
// do I have to work with" overview, extended with drag-and-drop bundling.
// Uses native HTML5 drag-and-drop (draggable/onDragStart/onDragOver/onDrop)
// rather than a DnD library -- there is exactly one interaction to support
// (drag a source into a card, reorder within a card) and the native browser
// API covers it without a new dependency.
//
// Bundles are edited as local state and only ever reach the backend via the
// explicit "Save bundles" button (no autosave per drag/drop, consistent
// with the rest of the app). PDF export itself is out of scope (F4).

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString(uiLocale(), { maximumFractionDigits: 1 })} MB`;
}

// ---------- F2: drag-and-drop bundle helpers ----------

/** Custom MIME type for the payload carried across a single drag gesture.
 * `origin: 'available'` is a source being dragged in from the "Available"
 * sources list (copy semantics -- the same source may end up in several
 * bundles); `origin: 'bundle-item'` is a source already inside a bundle
 * being dragged to reorder it within that same bundle. */
const DND_MIME = 'application/x-cartella-bundle-source';

type DragPayload =
  | { origin: 'available'; source: BundleSourceRef }
  | { origin: 'bundle-item'; bundleId: string; index: number };

function readDragPayload(event: DragEvent<HTMLElement>): DragPayload | null {
  const raw = event.dataTransfer.getData(DND_MIME);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as DragPayload;
  } catch {
    return null;
  }
}

function sourceKey(source: BundleSourceRef): string {
  return source.kind === 'attachment' ? `attachment:${source.attachmentId}` : source.kind;
}

/** Exhaustive over `BundleSourceRef['kind']`; a `never` fallthrough makes
 * this fail to compile if a new source kind is ever added. */
function sourceLabel(source: BundleSourceRef, attachments: Attachment[]): string {
  switch (source.kind) {
    case 'cv':
      return translate('nav.cv');
    case 'coverLetter':
      return translate('common.coverLetter');
    case 'attachment': {
      const attachment = attachments.find((a) => a.id === source.attachmentId);
      return attachment ? attachment.label : translate('documents.unknownAttachment');
    }
    default: {
      const _exhaustive: never = source;
      return _exhaustive;
    }
  }
}

function emptyBundle(): DocumentBundle {
  return { id: generateId(), name: '', outputFileName: '', sources: [] };
}

export default function DocumentsOverviewPage() {
  const { id, applicationId } = useParams<{ id: string; applicationId: string }>();
  const queryClient = useQueryClient();
  const { t } = useT();

  const sourcesQuery = useQuery({
    queryKey: ['documentSources', id, applicationId],
    queryFn: () => getDocumentSources(id as string, applicationId as string),
    enabled: Boolean(id && applicationId),
  });

  const applicationQuery = useQuery({
    queryKey: ['application', id, applicationId],
    queryFn: () => getApplication(id as string, applicationId as string),
    enabled: Boolean(id && applicationId),
  });

  // Local editing state for bundles, decoupled from the query cache -- only
  // ever reaches the backend via the explicit "Save bundles" button
  // below, same pattern as CoverLetterEditorPage's form state.
  const [bundles, setBundles] = useState<DocumentBundle[] | null>(null);
  const [initializedForId, setInitializedForId] = useState<string | null>(null);


  useEffect(() => {
    if (applicationQuery.data && initializedForId !== applicationQuery.data.id) {
      setBundles(applicationQuery.data.bundles);
      setInitializedForId(applicationQuery.data.id);
    }
  }, [applicationQuery.data, initializedForId]);

  const saveMutation = useMutation({
    mutationFn: (next: DocumentBundle[]) => saveBundles(id as string, applicationId as string, next),
    onSuccess: (saved) => {
      setBundles(saved);
      queryClient.setQueryData(['application', id, applicationId], (prev: Application | undefined) =>
        prev ? { ...prev, bundles: saved } : prev,
      );
    },
  });

  // Downloads always reflect what is on screen: unsaved bundle edits are
  // saved first. (Before, the link exported the last *saved* state, so
  // documents dragged in afterwards were silently missing from the PDF.)
  const isDirty = Boolean(bundles && applicationQuery.data && !sameContent(bundles, applicationQuery.data.bundles));
  const [exportResult, setExportResult] = useState<{ skipped: SkippedExportSource[]; failed?: string } | null>(null);
  const exportMutation = useMutation({
    mutationFn: async (target: { bundleId: string | null }) => {
      if (target.bundleId !== null && bundles && isDirty) {
        await saveMutation.mutateAsync(bundles);
      }
      return downloadExport(
        target.bundleId === null
          ? defaultExportUrl(id as string, applicationId as string)
          : bundleExportUrl(id as string, applicationId as string, target.bundleId),
      );
    },
    onMutate: () => setExportResult(null),
    onSuccess: (skipped) => {
      setExportResult({ skipped });
      // The export step is done now (the server recorded it).
      void queryClient.invalidateQueries({ queryKey: ['application', id, applicationId] });
    },
    onError: (err) =>
      setExportResult({ skipped: [], failed: err instanceof Error ? err.message : t('documents.exportFailed') }),
  });

  function addBundle() {
    setBundles((prev) => [...(prev ?? []), emptyBundle()]);
  }

  function removeBundle(bundleId: string) {
    setBundles((prev) => (prev ?? []).filter((bundle) => bundle.id !== bundleId));
  }

  function updateBundleField(bundleId: string, field: 'name' | 'outputFileName', value: string) {
    setBundles((prev) =>
      (prev ?? []).map((bundle) => (bundle.id === bundleId ? { ...bundle, [field]: value } : bundle)),
    );
  }

  function insertSource(bundleId: string, source: BundleSourceRef, index: number | null) {
    setBundles((prev) =>
      (prev ?? []).map((bundle) => {
        if (bundle.id !== bundleId) return bundle;
        const sources = [...bundle.sources];
        sources.splice(index === null ? sources.length : index, 0, source);
        return { ...bundle, sources };
      }),
    );
  }

  function removeSource(bundleId: string, index: number) {
    setBundles((prev) =>
      (prev ?? []).map((bundle) =>
        bundle.id === bundleId ? { ...bundle, sources: bundle.sources.filter((_, i) => i !== index) } : bundle,
      ),
    );
  }

  function moveSourceWithinBundle(bundleId: string, fromIndex: number, toIndex: number) {
    if (fromIndex === toIndex) return;
    setBundles((prev) =>
      (prev ?? []).map((bundle) => {
        if (bundle.id !== bundleId) return bundle;
        const sources = [...bundle.sources];
        const [moved] = sources.splice(fromIndex, 1);
        if (moved === undefined) return bundle;
        const adjustedTo = fromIndex < toIndex ? toIndex - 1 : toIndex;
        sources.splice(adjustedTo, 0, moved);
        return { ...bundle, sources };
      }),
    );
  }

  // Where a dragged document would land (drives the insert line and the
  // highlighted drop zone); index null = at the end of the bundle.
  const [dropTarget, setDropTarget] = useState<{ bundleId: string; index: number | null } | null>(null);

  function handleDragOver(bundleId: string, index: number | null) {
    return (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      event.stopPropagation();
      if (dropTarget?.bundleId !== bundleId || dropTarget.index !== index) setDropTarget({ bundleId, index });
    };
  }

  function handleDropOnBundle(bundleId: string, index: number | null) {
    return (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      event.stopPropagation();
      setDropTarget(null);
      const payload = readDragPayload(event);
      if (!payload) return;
      if (payload.origin === 'available') {
        insertSource(bundleId, payload.source, index);
      } else if (payload.origin === 'bundle-item' && payload.bundleId === bundleId) {
        const length = bundles?.find((b) => b.id === bundleId)?.sources.length ?? 0;
        moveSourceWithinBundle(bundleId, payload.index, index ?? length);
      }
      // Dragging a bundle-item onto a *different* bundle's card is a no-op:
      // F2's acceptance criteria only call for reordering within a bundle,
      // not moving between bundles (a source can simply be dragged in again
      // from the "Available" sources list to appear in more than one).
    };
  }

  function handleSave() {
    if (!bundles) return;
    saveMutation.mutate(bundles);
  }

  if (!id || !applicationId) {
    return <p style={{ color: 'var(--danger)' }}>{t('common.noApplication')}</p>;
  }

  const attachments = sourcesQuery.data?.attachments ?? [];
  const availableSources: BundleSourceRef[] = [];
  if (sourcesQuery.data?.cv.available) availableSources.push({ kind: 'cv' });
  if (sourcesQuery.data?.coverLetter.available) availableSources.push({ kind: 'coverLetter' });
  for (const attachment of attachments) availableSources.push({ kind: 'attachment', attachmentId: attachment.id });

  const application = applicationQuery.data;
  const summary = sourcesQuery.data;
  const defaultFileName = application
    ? `${[application.employer, application.position].map((v) => v.trim().replace(/[\\/]+/g, '-')).filter(Boolean).join(' - ')}.pdf`
    : '';

  function sourceIcon(source: BundleSourceRef) {
    if (source.kind === 'cv') return <IconFile />;
    if (source.kind === 'coverLetter') return <IconMail />;
    return <IconClip />;
  }

  function sourceDetail(source: BundleSourceRef): string {
    if (source.kind === 'cv') return application?.cvOverride ? t('documents.cvTailored') : t('documents.cvFromProfile');
    if (source.kind === 'coverLetter') return application?.coverLetter?.subject ?? '';
    const attachment = attachments.find((a) => a.id === source.attachmentId);
    return attachment ? `PDF · ${formatSize(attachment.sizeBytes)}` : '';
  }

  function documentCard(source: BundleSourceRef) {
    const label = sourceLabel(source, attachments);
    return (
      <li
        key={sourceKey(source)}
        aria-label={label}
        className="doc-card"
        draggable
        onDragStart={(event) => {
          event.dataTransfer.setData(DND_MIME, JSON.stringify({ origin: 'available', source }));
          event.dataTransfer.effectAllowed = 'copy';
        }}
        onDragEnd={() => setDropTarget(null)}
      >
        <span className="doc-icon" aria-hidden="true">
          {sourceIcon(source)}
        </span>
        <span className="doc-text">
          <strong>{label}</strong>
          <small>{sourceDetail(source)}</small>
        </span>
        <span className="doc-grip" aria-hidden="true">
          <IconGrip />
        </span>
      </li>
    );
  }

  function missingCard(key: string, icon: JSX.Element, title: string, hint: string, link: string, linkLabel: string) {
    return (
      <li key={key} className="doc-card missing">
        <span className="doc-icon" aria-hidden="true">
          {icon}
        </span>
        <span className="doc-text">
          <strong>{title}</strong>
          <small>{hint}</small>
          <Link to={link}>{linkLabel}</Link>
        </span>
      </li>
    );
  }

  const base = `/profiles/${id}/applications/${applicationId}`;

  return (
    <section>
      <ApplicationPageHeader profileId={id} application={application} current="export" />

      <div className="export-quick">
        <span className="export-quick-icon" aria-hidden="true">
          <IconDownload />
        </span>
        <div>
          <h3>{t('documents.standardPdf')}</h3>
          <p>{t('documents.standardPdfText', { fileName: defaultFileName })}</p>
        </div>
        <span className="spacer" />
        <button
          type="button"
          className="btn-primary"
          aria-label={t('documents.downloadAll')}
          onClick={() => exportMutation.mutate({ bundleId: null })}
          disabled={exportMutation.isPending}
        >
          <IconDownload />
          {t('documents.download')}
        </button>
      </div>

      {exportMutation.isPending && <p className="muted">{t('documents.exporting')}</p>}
      {exportResult?.failed && <p style={{ color: 'var(--danger)' }}>{exportResult.failed}</p>}
      {exportResult && exportResult.skipped.length > 0 && (
        <div role="alert" className="export-warning">
          <strong>{t('documents.skippedTitle', { count: exportResult.skipped.length })}</strong>
          <ul>
            {exportResult.skipped.map((entry, index) => (
              <li key={`${sourceKey(entry.source)}-${index}`}>
                {sourceLabel(entry.source, attachments)}: {t(`documents.skipped.${entry.reason}`)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {(sourcesQuery.isLoading || applicationQuery.isLoading) && <p>{t('common.loading')}</p>}
      {sourcesQuery.isError && (
        <p style={{ color: 'var(--danger)' }}>
          {sourcesQuery.error instanceof Error ? sourcesQuery.error.message : t('documents.loadFailed')}
        </p>
      )}

      {summary && bundles && (
        <div className="bundle-workspace">
          <aside className="doc-panel">
            <h3>{t('documents.sources')}</h3>
            <p className="doc-panel-hint">{t('documents.sourcesHint')}</p>

            <div className="doc-group">{t('documents.forApplication')}</div>
            <ul className="doc-list">
              {summary.cv.available
                ? documentCard({ kind: 'cv' })
                : missingCard('cv', <IconFile />, t('nav.cv'), t('documents.cvUnavailable'), `${base}/cv`, t('cvEditor.title'))}
              {summary.coverLetter.available
                ? documentCard({ kind: 'coverLetter' })
                : missingCard(
                    'coverLetter',
                    <IconMail />,
                    t('common.coverLetter'),
                    t('documents.coverLetterMissing'),
                    `${base}/cover-letter`,
                    t('applicationDetail.writeCoverLetter'),
                  )}
            </ul>

            <div className="doc-group">{t('documents.fromProfile')}</div>
            {attachments.length === 0 ? (
              <p className="muted" style={{ fontSize: '0.88em', margin: '0 2px 8px' }}>
                {t('documents.noAttachments')}
              </p>
            ) : (
              <ul className="doc-list">
                {attachments.map((attachment) => documentCard({ kind: 'attachment', attachmentId: attachment.id }))}
              </ul>
            )}
            <Link to={`/profiles/${id}/attachments`} className="doc-manage">
              <IconPlus />
              {t('profiles.manageAttachments')}
            </Link>
          </aside>

          <div>
            <div className="bundle-head">
              <h3>{t('documents.bundles')}</h3>
              <span className="bundle-meta">{t('documents.bundleCount', { count: bundles.length })}</span>
              <span className="spacer" />
              {isDirty && (
                <span className="save-state dirty">
                  <span className="status-dot warn" />
                  {t('common.unsavedChanges')}
                </span>
              )}
              {!isDirty && saveMutation.isSuccess && <span className="save-state saved">{t('common.saved')}</span>}
              <button type="button" onClick={handleSave} disabled={saveMutation.isPending || !isDirty}>
                {saveMutation.isPending ? t('common.saving') : t('documents.saveBundles')}
              </button>
            </div>
            {saveMutation.isError && (
              <p style={{ color: 'var(--danger)' }}>
                {saveMutation.error instanceof Error ? saveMutation.error.message : t('documents.saveFailed')}
              </p>
            )}

            {bundles.map((bundle) => {
              const target = dropTarget?.bundleId === bundle.id ? dropTarget : null;
              return (
                <div
                  key={bundle.id}
                  data-testid={`bundle-card-${bundle.id}`}
                  className="bundle-card"
                  onDragOver={handleDragOver(bundle.id, null)}
                  onDragLeave={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(null);
                  }}
                  onDrop={handleDropOnBundle(bundle.id, null)}
                >
                  <div className="bundle-card-head">
                    <span className="bundle-icon" aria-hidden="true">
                      <IconStack />
                    </span>
                    <div className="bundle-titles">
                      <input
                        className="bundle-name"
                        aria-label={t('documents.bundleName')}
                        type="text"
                        placeholder={t('documents.bundleName')}
                        value={bundle.name}
                        onChange={(event) => updateBundleField(bundle.id, 'name', event.target.value)}
                      />
                      <label className="bundle-file">
                        {t('documents.fileName')}
                        <input
                          aria-label={t('documents.bundleFileName')}
                          type="text"
                          placeholder={t('documents.fileNamePlaceholder')}
                          value={bundle.outputFileName.replace(/\.pdf$/i, '')}
                          onChange={(event) => updateBundleField(bundle.id, 'outputFileName', event.target.value)}
                        />
                        .pdf
                      </label>
                    </div>
                    <span className="bundle-meta">
                      {bundle.sources.length === 0
                        ? t('documents.bundleEmpty')
                        : t('documents.documentCount', { count: bundle.sources.length })}
                    </span>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={t('documents.removeBundle')}
                      title={t('documents.removeBundle')}
                      onClick={() => removeBundle(bundle.id)}
                    >
                      <IconTrash />
                    </button>
                  </div>

                  {bundle.sources.length > 0 && (
                    <ol data-testid={`bundle-sources-${bundle.id}`} className="bundle-items">
                      {bundle.sources.map((source, index) => (
                        <li
                          key={`${sourceKey(source)}-${index}`}
                          className={`bundle-item${target?.index === index ? ' insert-before' : ''}`}
                          draggable
                          onDragStart={(event) => {
                            event.dataTransfer.setData(
                              DND_MIME,
                              JSON.stringify({ origin: 'bundle-item', bundleId: bundle.id, index }),
                            );
                            event.dataTransfer.effectAllowed = 'move';
                          }}
                          onDragEnd={() => setDropTarget(null)}
                          onDragOver={handleDragOver(bundle.id, index)}
                          onDrop={handleDropOnBundle(bundle.id, index)}
                        >
                          <span className="bundle-item-num" aria-hidden="true">
                            {index + 1}
                          </span>
                          <span className="bundle-item-icon" aria-hidden="true">
                            {sourceIcon(source)}
                          </span>
                          <span className="bundle-item-label">{sourceLabel(source, attachments)}</span>
                          <span className="doc-grip" aria-hidden="true">
                            <IconGrip />
                          </span>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`${t('common.remove')}: ${sourceLabel(source, attachments)}`}
                            title={t('common.remove')}
                            onClick={() => removeSource(bundle.id, index)}
                          >
                            <IconClose />
                          </button>
                        </li>
                      ))}
                    </ol>
                  )}

                  <div
                    className={`bundle-drop${bundle.sources.length === 0 ? ' large' : ''}${target && target.index === null ? ' over' : ''}`}
                  >
                    <IconDropIn />
                    <span>{bundle.sources.length === 0 ? t('documents.dropHere') : t('documents.dropMore')}</span>
                  </div>

                  {bundle.sources.length > 0 && (
                    <div className="bundle-foot">
                      <span className="muted">{t('documents.orderHint')}</span>
                      <span className="spacer" />
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => exportMutation.mutate({ bundleId: bundle.id })}
                        disabled={exportMutation.isPending}
                      >
                        <IconDownload />
                        {t('documents.downloadPdf')}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            <button type="button" className="bundle-add" onClick={addBundle}>
              <IconPlus />
              {t('documents.addBundle')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
