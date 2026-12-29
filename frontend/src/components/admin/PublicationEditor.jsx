import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { apiRequest, authHeaders } from '../../lib/api';
import { apiMediaUrl } from '../../lib/publication-media';
import { PublicationArticle } from '../Publications';
import ConfirmDialog from '../ui/ConfirmDialog';
import './publication-editor.css';
import { publicationStatuses, publicationTypes } from './publicationLabels';

const importance = { INFO: 'Informativo', IMPORTANT: 'Importante', URGENT: 'Urgente' };
const blockTypes = { paragraph: 'Parágrafo', heading: 'Subtítulo', list: 'Lista', orderedList: 'Lista numerada', quote: 'Citação', image: 'Imagem', link: 'Link', divider: 'Separador' };
const imageFields = { url: '', alt: '', caption: '', credit: '' };
const defaults = { title: '', slug: '', subtitle: '', summary: '', authorName: '', categoryId: '', communityId: '', eventId: '', type: 'NEWS', importance: 'INFO', status: 'DRAFT', coverUrl: '', coverAlt: '', coverCaption: '', coverCredit: '', publishAt: '', expiresAt: '', seoTitle: '', seoDescription: '', featured: false, pinned: false, mediaAuthorized: false, gallery: [] };
const bahia = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Bahia', hourCycle: 'h23' });
const toInput = (value) => value ? bahia.format(new Date(value)).replace(' ', 'T') : '';
function toInstant(value) {
  if (!value) return null;
  const wallTime = Date.parse(`${value}:00Z`);
  if (!Number.isFinite(wallTime)) return null;
  const offset = Date.parse(`${toInput(wallTime)}:00Z`) - wallTime;
  const instant = new Date(wallTime - offset).toISOString();
  return toInput(instant) === value ? instant : null;
}
const toSlug = (value) => value.normalize('NFD').replace(/\p{Mark}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100).replace(/-$/, '');
const localMedia = /^\/api\/publication-media\/[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}\.webp$/i;
const allowedImage = (url) => Boolean(apiMediaUrl(url));

export function PublicationSelect({ label, value, onChange, items, blank }) {
  return <label className="field"><span>{label}</span><select value={value} onChange={(event) => onChange(event.target.value)}>
    {blank && <option value="">{blank}</option>}
    {items.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
  </select></label>;
}

function TextField({ label, value, onChange, required, type = 'text', maxLength, pattern, placeholder, className = '' }) {
  return <label className={`field ${className}`}><span>{label}</span><input type={type} value={value} required={required} maxLength={maxLength} pattern={pattern} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} /></label>;
}

function useProtectedImages(urls, token) {
  const [resolved, setResolved] = useState({});
  const pathKey = [...new Set(urls.filter((url) => localMedia.test(url)))].join('|');
  useEffect(() => {
    if (!pathKey) return undefined;
    const controller = new AbortController();
    const objectUrls = [];
    Promise.all(pathKey.split('|').map(async (url) => {
      try {
        const response = await fetch(apiMediaUrl(url), { headers: authHeaders(token), signal: controller.signal, redirect: 'error' });
        if (!response.ok || !response.headers.get('content-type')?.startsWith('image/webp')) return [];
        const blob = await response.blob();
        if (controller.signal.aborted) return [];
        const objectUrl = URL.createObjectURL(blob);
        objectUrls.push(objectUrl);
        return [[url, objectUrl]];
      } catch { return []; }
    })).then((pairs) => { if (!controller.signal.aborted) setResolved(Object.fromEntries(pairs.flat())); });
    return () => {
      controller.abort();
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [pathKey, token]);
  return (url) => localMedia.test(url) ? resolved[url] || '' : apiMediaUrl(url) || '';
}

function ProtectedPreview({ item, token }) {
  const paths = [item.coverUrl, ...item.gallery.map(({ url }) => url), ...item.content.filter(({ type }) => type === 'image').map(({ url }) => url)];
  const image = useProtectedImages(paths, token);
  return <PublicationArticle preview item={{ ...item, coverUrl: image(item.coverUrl),
    gallery: item.gallery.map((entry) => ({ ...entry, url: image(entry.url) })),
    content: item.content.map((entry) => entry.type === 'image' ? { ...entry, url: image(entry.url) } : entry),
  }} />;
}

function MediaFields({ image, setImage, token, authorized, setAuthorized, busy, uploading, credit = true }) {
  const [error, setError] = useState('');
  const [pendingFile, setPendingFile] = useState(null);
  const [pendingPreview, setPendingPreview] = useState('');
  const displayImage = useProtectedImages([image.url], token)(image.url);
  useEffect(() => () => { if (pendingPreview) URL.revokeObjectURL(pendingPreview); }, [pendingPreview]);
  const selectFile = (file) => {
    if (!file || busy) return;
    if (file.size > 4 * 1024 * 1024 || !/^image\/(jpeg|png|webp|avif)$/.test(file.type)) {
      setError('Selecione JPEG, PNG, WebP ou AVIF de até 4 MB.');
      return;
    }
    setError('');
    setPendingFile(file);
    setPendingPreview(URL.createObjectURL(file));
  };
  const upload = async (file) => {
    if (!file || busy) return;
    if (file.size > 4 * 1024 * 1024 || !/^image\/(jpeg|png|webp|avif)$/.test(file.type)) {
      setError('Selecione JPEG, PNG, WebP ou AVIF de até 4 MB.');
      return;
    }
    if (!authorized || !image.alt.trim()) {
      setError('Informe o texto alternativo e confirme a autorização de divulgação antes de enviar.');
      return;
    }
    setError('');
    uploading(true);
    try {
      const params = new URLSearchParams({ alt: image.alt, authorized: 'true' });
      const media = await apiRequest(`/admin/publications/media?${params}`, { method: 'POST', body: file,
        headers: { ...authHeaders(token), 'Content-Type': file.type } });
      setImage({ ...image, url: media.url });
      setPendingFile(null);
      setPendingPreview('');
    } catch (failure) { setError(failure.message); }
    finally { uploading(false); }
  };
  return <div className="publication-editor__grid publication-media-editor">
    {(pendingPreview || displayImage) && <img src={pendingPreview || displayImage} alt={image.alt || 'Prévia da foto selecionada'} width="640" height="360" />}
    <TextField label="Descreva a foto" value={image.alt} onChange={(alt) => setImage({ ...image, alt })} required={Boolean(image.url)} maxLength={191} placeholder="Ex.: Celebração na igreja matriz" />
    <label className="field publication-media-editor__upload" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); selectFile(event.dataTransfer.files?.[0]); }}><span>Selecionar foto</span><input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => { selectFile(event.target.files?.[0]); event.target.value = ''; }} disabled={busy} /><small>JPEG, PNG, WebP ou AVIF até 4 MB.</small></label>
    <label className="publication-editor__check"><input type="checkbox" checked={authorized} onChange={(event) => setAuthorized(event.target.checked)} disabled={busy} /> Confirmo que a foto pode ser divulgada pela paróquia.</label>
    {pendingFile && <div className="publication-editor__actions"><button type="button" className="button button--primary" disabled={busy || !authorized || !image.alt.trim()} onClick={() => { void upload(pendingFile); }}>Enviar foto</button><button type="button" className="button button--ghost" disabled={busy} onClick={() => { setPendingFile(null); setPendingPreview(''); setError(''); }}>Cancelar seleção</button></div>}
    <details><summary>Legenda e crédito (opcionais)</summary>
      <TextField label="Legenda" value={image.caption} onChange={(caption) => setImage({ ...image, caption })} maxLength={240} />
      {credit && <TextField label="Crédito da imagem" value={image.credit} onChange={(credit) => setImage({ ...image, credit })} maxLength={120} />}
    </details>
    <details><summary>Usar endereço externo</summary><TextField label="Endereço da imagem" value={image.url} onChange={(url) => setImage({ ...image, url })} maxLength={2048} /></details>
    {image.url && <button type="button" className="button button--ghost publication-editor__remove" onClick={() => setImage({ ...imageFields })}>Remover imagem</button>}
    {error && <p className="alert alert--error" role="alert">{error}</p>}
  </div>;
}

function ContentBlock({ block, index, update, move, remove, media }) {
  const input = useRef(null);
  const text = block.text || '';
  const wrap = (marker) => {
    const node = input.current;
    const start = node.selectionStart;
    const end = node.selectionEnd;
    const inside = text.slice(start, end) || 'texto';
    update({ ...block, text: `${text.slice(0, start)}${marker}${inside}${marker}${text.slice(end)}` });
    requestAnimationFrame(() => { node.focus(); node.setSelectionRange(start + marker.length, start + marker.length + inside.length); });
  };
  const textBlock = !['divider', 'image'].includes(block.type);
  return <fieldset className="publication-editor__block">
    <legend>Bloco {index + 1}</legend>
    <div className="publication-editor__block-head">
      <PublicationSelect label={`Tipo do bloco ${index + 1}`} value={block.type} items={Object.entries(blockTypes)}
        onChange={(type) => update(type === block.type ? block : { type, ...(['divider', 'image'].includes(type) ? {} : { text }) })} />
      <div className="publication-editor__actions">
        <button type="button" className="admin-row-button" aria-label={`Subir bloco ${index + 1}`} disabled={index === 0} onClick={() => move(-1)}>↑</button>
        <button type="button" className="admin-row-button" aria-label={`Descer bloco ${index + 1}`} disabled={media.last} onClick={() => move(1)}>↓</button>
        <button type="button" className="admin-row-button admin-row-button--danger" onClick={remove}>Remover bloco</button>
      </div>
    </div>
    {block.type === 'image' && <MediaFields {...media} credit={false} image={{ ...imageFields, ...block }} setImage={(image) => { const { url, alt, caption } = image; update({ type: 'image', url, alt, caption }); }} />}
    {textBlock && <>
      {block.type !== 'link' && <div className="publication-editor__actions">
        <button type="button" className="admin-row-button" onClick={() => wrap('**')}><strong>Negrito</strong></button>
        <button type="button" className="admin-row-button" onClick={() => wrap('*')}><em>Itálico</em></button>
      </div>}
      <label className="field"><span>Conteúdo do bloco {index + 1}</span><textarea ref={input} rows={block.type === 'paragraph' ? 6 : 3} maxLength={8000} value={text} onChange={(event) => update({ ...block, text: event.target.value })} /></label>
      {['list', 'orderedList'].includes(block.type) && <small>Escreva um item por linha.</small>}
    </>}
    {block.type === 'link' && <TextField label="Endereço do link" type="url" value={block.url || ''} required onChange={(url) => update({ ...block, url })} />}
  </fieldset>;
}

export default function PublicationEditor({ item, token, categories, options, busy, error, onSave, onClose, onAutosave, initialPreview = false }) {
  const [fields, setFields] = useState(() => ({ ...defaults, ...Object.fromEntries(Object.entries(item || {}).filter(([key, value]) => Object.hasOwn(defaults, key) && value != null)),
    status: item?.storedStatus || (item?.status === 'EXPIRED' ? 'UNPUBLISHED' : item?.status) || 'DRAFT', publishAt: toInput(item?.publishAt), expiresAt: toInput(item?.expiresAt) }));
  const [history, setHistory] = useState(() => ({ before: [], current: item?.content?.length ? item.content : [{ type: 'paragraph', text: '' }], after: [] }));
  const [preview, setPreview] = useState(initialPreview);
  const [viewport, setViewport] = useState('desktop');
  const [review, setReview] = useState(false);
  const [coverOpen, setCoverOpen] = useState(Boolean(item?.coverUrl));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [advancedContent, setAdvancedContent] = useState(() => Boolean(item?.content?.some(({ type }) => type !== 'paragraph')));
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftError, setDraftError] = useState('');
  const editedVersion = useRef(0);
  const revision = useRef(item?.updatedAt);
  const draftConflict = useRef(false);
  const pageHeading = useRef(null);
  const [dirty, setDirty] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [validation, setValidation] = useState('');
  const [manualSlug, setManualSlug] = useState(Boolean(item));
  const blocks = history.current;
  const touch = () => { editedVersion.current += 1; setDirty(true); if (!draftConflict.current) setDraftError(''); };
  const set = (key, value) => { touch(); setFields((current) => ({ ...current, [key]: value, ...(key === 'title' && !manualSlug ? { slug: toSlug(value) } : {}) })); };
  const setBlocks = (next) => { touch(); setHistory((current) => ({ before: [...current.before.slice(-39), current.current], current: next, after: [] })); };
  const stepHistory = (undo) => { touch(); setHistory(({ before, current, after }) => undo
    ? { before: before.slice(0, -1), current: before.at(-1), after: [current, ...after] }
    : { before: [...before, current], current: after[0], after: after.slice(1) }); };
  const setBlock = (index, value) => setBlocks(blocks.map((block, position) => position === index ? value : block));
  const moveBlock = (index, offset) => {
    const next = [...blocks];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    setBlocks(next);
  };
  const content = blocks.filter((block) => block.type === 'divider' || block.text?.trim() || block.url);
  const simpleContent = blocks.every(({ type }) => type === 'paragraph');
  const generatedSummary = content.map(({ text }) => text || '').join(' ').replace(/\s+/g, ' ').trim().slice(0, 500);
  const storedStatus = item?.storedStatus || item?.status;
  const payloadFor = (status, now = false) => {
    const publishAt = now ? null : fields.publishAt === toInput(item?.publishAt) ? item?.publishAt || null : toInstant(fields.publishAt);
    const expiresAt = fields.type === 'NOTICE' ? (fields.expiresAt === toInput(item?.expiresAt) ? item?.expiresAt || null : toInstant(fields.expiresAt)) : null;
    if (!fields.title.trim()) return { error: 'Informe o título da publicação.' };
    if (fields.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(fields.slug)) return { error: 'Use letras minúsculas, números e hífens no endereço da publicação.' };
    if ((!now && fields.publishAt && !publishAt) || (fields.type === 'NOTICE' && fields.expiresAt && !expiresAt)) return { error: 'Informe datas válidas para o horário da Bahia.' };
    if (status === 'SCHEDULED' && (!publishAt || (Date.parse(publishAt) <= Date.now() && fields.publishAt !== toInput(item?.publishAt)))) return { error: 'Informe uma data futura para agendar a publicação.' };
    if (expiresAt && publishAt && Date.parse(expiresAt) <= Date.parse(publishAt)) {
      return { error: 'A expiração deve ocorrer depois da publicação.' };
    }
    const summary = fields.summary.trim() || generatedSummary;
    if (['PUBLISHED', 'SCHEDULED'].includes(status) && (!summary || !content.some(({ type }) => type !== 'divider'))) return { error: 'Escreva o texto da publicação antes de publicar.' };
    const photos = [fields.coverUrl, ...fields.gallery.map(({ url }) => url), ...content.filter(({ type }) => type === 'image').map(({ url }) => url)].filter(Boolean);
    if (photos.some((url) => !allowedImage(url))) return { error: 'Use endereços HTTPS ou envie a imagem pelo formulário.' };
    const gallery = fields.gallery.filter(({ url }) => url);
    return { data: { ...fields, summary, status, content, gallery, publishAt, expiresAt, categoryId: fields.categoryId || null, communityId: fields.communityId || null, eventId: fields.eventId || null } };
  };

  const saveAutomatically = useEffectEvent(async () => {
    const { data } = payloadFor('DRAFT');
    if (!data || draftConflict.current) return;
    const version = editedVersion.current;
    setSavingDraft(true);
    try {
      const saved = await onAutosave(data, revision.current);
      if (saved?.updatedAt) revision.current = saved.updatedAt;
      if (editedVersion.current === version) setDirty(false);
    } catch (failure) {
      if (failure.status === 409) draftConflict.current = true;
      setDraftError(failure.message || 'Não foi possível salvar o rascunho. O conteúdo continua aberto para edição.');
    } finally { setSavingDraft(false); }
  });
  useEffect(() => {
    if (storedStatus !== 'DRAFT' || fields.status !== 'DRAFT' || !dirty || !onAutosave || busy || uploading || savingDraft || draftError || review) return undefined;
    const debounce = window.setTimeout(() => void saveAutomatically(), 1600);
    return () => window.clearTimeout(debounce);
  }, [fields, history, item?.id, storedStatus, dirty, onAutosave, busy, uploading, savingDraft, draftError, review]);

  useEffect(() => { pageHeading.current?.focus(); }, []);
  useEffect(() => {
    if (!dirty && !savingDraft && !uploading && !busy) return undefined;
    const unload = (event) => { event.preventDefault(); };
    const navigate = (event) => {
      if (savingDraft || uploading || busy) {
        event.preventDefault();
        window.alert('Aguarde a conclusão da operação antes de sair do editor.');
        return;
      }
      if (!window.confirm('Descartar alterações não salvas?')) event.preventDefault();
    };
    window.addEventListener('beforeunload', unload);
    window.addEventListener('paroquia:before-admin-navigation', navigate);
    return () => {
      window.removeEventListener('beforeunload', unload);
      window.removeEventListener('paroquia:before-admin-navigation', navigate);
    };
  }, [dirty, savingDraft, uploading, busy]);

  const save = (status = fields.status, now = false) => {
    const { data, error: invalid } = payloadFor(status, now);
    if (invalid) { setValidation(invalid); setReview(false); return; }
    setValidation('');
    setReview(false);
    void onSave(data, revision.current);
  };
  const statusOptions = storedStatus === 'ARCHIVED'
    ? ['ARCHIVED', 'DRAFT'] : ['DRAFT', 'PUBLISHED', 'SCHEDULED', 'UNPUBLISHED', 'ARCHIVED'].filter((status) => status !== 'DRAFT' || !['PUBLISHED', 'SCHEDULED'].includes(storedStatus));
  const categoryItems = categories.filter((category) => !(category.archived || category.archivedAt) || category.id === fields.categoryId).map(({ id, name }) => [id, name]);
  const media = { token, authorized: fields.mediaAuthorized, setAuthorized: (value) => set('mediaAuthorized', value), uploading: setUploading, busy: busy || uploading };
  const cover = { url: fields.coverUrl, alt: fields.coverAlt, caption: fields.coverCaption, credit: fields.coverCredit };

  const disabled = busy || uploading || savingDraft;
  const canPublish = !['ARCHIVED', 'PUBLISHED'].includes(storedStatus);
  const statusText = publicationStatuses[item?.status || 'DRAFT'];
  const saveText = !item || storedStatus === 'DRAFT' ? 'Salvar rascunho' : 'Salvar alterações';
  const settings = useRef(null);
  const schedule = () => {
    set('status', 'SCHEDULED');
    setReview(false);
    setSettingsOpen(true);
    requestAnimationFrame(() => settings.current?.querySelector('input[type="datetime-local"]')?.focus());
  };
  const previewItem = { ...fields, summary: fields.summary || generatedSummary, content, publishAt: toInstant(fields.publishAt),
    category: categories.find(({ id }) => id === fields.categoryId), community: options.communities.find(({ id }) => id === fields.communityId),
    event: options.events.find(({ id }) => id === fields.eventId) };

  return <section className="publication-editor" aria-labelledby="publication-editor-title">
    <form className="publication-editor__form" noValidate onSubmit={(event) => {
      event.preventDefault();
      save();
    }}>
      <header className="publication-editor__header">
        <div className="publication-editor__identity">
          <button type="button" className="admin-row-button publication-editor__back" onClick={onClose} disabled={busy || savingDraft}>← <span>Voltar às publicações</span></button>
          <h1 id="publication-editor-title" tabIndex="-1" ref={pageHeading}>{item ? 'Editar publicação' : 'Nova publicação'}</h1>
          <div className="publication-editor__save-state">
            <span className="admin-status admin-status--neutral">{statusText}</span>
            <span role="status">{uploading ? 'Enviando imagem…' : busy || savingDraft ? 'Salvando…' : draftError ? 'Falha ao salvar' : dirty ? 'Alterações não salvas' : item ? 'Alterações salvas' : ''}</span>
          </div>
        </div>
        <div className="publication-editor__actions">
          <button type="button" className="button button--ghost" onClick={() => setPreview((value) => !value)} disabled={disabled}>{preview ? 'Voltar à edição' : 'Pré-visualizar'}</button>
          {!preview && <>
            <button type="button" className="button button--ghost" onClick={() => save(storedStatus === 'DRAFT' || !item ? 'DRAFT' : fields.status)} disabled={disabled}>{saveText}</button>
            {canPublish && <button type="button" className="button button--primary" onClick={() => fields.status === 'SCHEDULED' ? save('SCHEDULED') : setReview(true)} disabled={disabled}>{fields.status === 'SCHEDULED' ? 'Agendar' : 'Publicar'}</button>}
          </>}
        </div>
      </header>
      {(error || validation || draftError) && <p className="alert alert--error" role="alert">{error || validation || draftError}</p>}
      {preview ? <div className="publication-preview">
        <div role="group" aria-label="Formato da prévia" className="publication-editor__actions">
          {[['desktop', 'Desktop'], ['tablet', 'Tablet'], ['mobile', 'Celular']].map(([key, label]) =>
            <button type="button" key={key} className="admin-row-button" aria-pressed={viewport === key} onClick={() => setViewport(key)}>{label}</button>)}
        </div>
        <div className="publication-preview__canvas" data-viewport={viewport}><ProtectedPreview token={token} item={previewItem} /></div>
      </div> : <fieldset className="publication-editor__fields" disabled={busy || uploading}>
        <div className="publication-editor__workspace">
          <div className="publication-editor__writing">
            <TextField label="Título" className="publication-editor__headline" placeholder="Escreva o título da publicação" value={fields.title} onChange={(value) => set('title', value)} required maxLength={160} />
            <div className="publication-editor__basic-fields">
              <PublicationSelect label="Tipo" value={fields.type} onChange={(value) => set('type', value)} items={Object.entries(publicationTypes)} />
              <PublicationSelect label="Categoria" value={fields.categoryId} onChange={(value) => set('categoryId', value)} items={categoryItems} blank="Selecione uma categoria" />
            </div>
            <section className="publication-editor__photos" aria-labelledby="publication-images-title">
              <h3 id="publication-images-title">Imagem de capa</h3>
              {!coverOpen && <button type="button" className="button button--ghost" onClick={() => setCoverOpen(true)}>Adicionar imagem de capa</button>}
              {coverOpen && <MediaFields {...media} image={cover} setImage={({ url, alt, caption, credit }) => {
                touch();
                setFields((previous) => ({ ...previous, coverUrl: url, coverAlt: alt, coverCaption: caption, coverCredit: credit }));
              }} />}
            </section>
            <fieldset className="publication-editor__writing-content">
              <legend>Texto da publicação</legend>
              {!advancedContent && simpleContent ? <>
                <textarea className="publication-editor__simple-text" aria-label="Texto da publicação" rows={12} maxLength={8000} placeholder="Escreva a notícia ou o aviso aqui…" value={blocks.map(({ text }) => text || '').join('\n\n')} onChange={(event) => setBlocks(event.target.value.split(/\n\s*\n/).map((text) => ({ type: 'paragraph', text })))} />
                <small>Use uma linha em branco para separar os parágrafos.</small>
                <button type="button" className="admin-row-button" onClick={() => setAdvancedContent(true)}>Formatação avançada</button>
              </> : <>
              <div className="publication-editor__actions">
                <button type="button" className="admin-row-button" disabled={!history.before.length} onClick={() => stepHistory(true)}>Desfazer</button>
                <button type="button" className="admin-row-button" disabled={!history.after.length} onClick={() => stepHistory(false)}>Refazer</button>
              </div>
              {blocks.map((block, index) => <ContentBlock key={index} block={block} index={index} update={(value) => setBlock(index, value)} move={(offset) => moveBlock(index, offset)} remove={() => setBlocks(blocks.filter((_, position) => index !== position))} media={{ ...media, last: index === blocks.length - 1 }} />)}
              <button type="button" className="button button--ghost" disabled={blocks.length >= 60} onClick={() => setBlocks([...blocks, { type: 'paragraph', text: '' }])}>Adicionar bloco</button>
              {simpleContent && <button type="button" className="admin-row-button" onClick={() => setAdvancedContent(false)}>Voltar ao texto simples</button>}
              </>}
            </fieldset>
            <details className="publication-editor__section"><summary>Resumo personalizado (opcional)</summary><div className="field publication-editor__summary"><label htmlFor="publication-summary">Resumo</label>
              <textarea id="publication-summary" rows="3" maxLength={500} value={fields.summary} onChange={(event) => set('summary', event.target.value)} aria-describedby="publication-summary-help" />
              <small id="publication-summary-help">Se ficar vazio, será usado o início do texto.</small>
            </div></details>
            <details className="publication-editor__photos" open={fields.gallery.length > 0}>
              <summary id="publication-gallery-title">Mais fotos (opcional)</summary>
              {fields.gallery.map((image, index) => <details className="publication-editor__section" key={index} open={!image.url}>
                <summary>{image.alt || ('Imagem ' + (index + 1))}</summary>
                <MediaFields {...media} image={image} setImage={(next) => set('gallery', fields.gallery.map((entry, position) => index === position ? next : entry))} />
                <div className="publication-editor__actions">
                  {[[-1, 'Subir'], [1, 'Descer']].map(([offset, label]) => <button type="button" key={label} className="admin-row-button"
                    disabled={index + offset < 0 || index + offset >= fields.gallery.length} onClick={() => {
                      const next = [...fields.gallery];
                      [next[index], next[index + offset]] = [next[index + offset], next[index]];
                      set('gallery', next);
                    }}>{label}</button>)}
                  <button type="button" className="admin-row-button admin-row-button--danger" onClick={() => set('gallery', fields.gallery.filter((_, position) => index !== position))}>Remover da galeria</button>
                </div>
              </details>)}
              <button type="button" className="button button--ghost" disabled={fields.gallery.length >= 12} onClick={() => set('gallery', [...fields.gallery, { ...imageFields }])}>Adicionar à galeria</button>
            </details>
          </div>
          <details className="publication-editor__settings" ref={settings} open={settingsOpen} onToggle={(event) => setSettingsOpen(event.currentTarget.open)}>
            <summary>Configurações</summary>
            <div className="publication-editor__setting">
              <h3>Publicação</h3>
              <PublicationSelect label="Status da publicação" value={fields.status} onChange={(value) => set('status', value)} items={statusOptions.map((key) => [key, publicationStatuses[key]])} />
              {(fields.status === 'SCHEDULED' || fields.publishAt) && <TextField label="Data de publicação (Bahia)" type="datetime-local" value={fields.publishAt} onChange={(value) => set('publishAt', value)} />}
              {fields.type === 'NOTICE' && <TextField label="Expiração do aviso (Bahia)" type="datetime-local" value={fields.expiresAt} onChange={(value) => set('expiresAt', value)} />}
            </div>
            <div className="publication-editor__setting">
              <h3>Classificação</h3>
              {fields.type === 'NOTICE' && <PublicationSelect label="Importância do aviso" value={fields.importance} onChange={(value) => set('importance', value)} items={Object.entries(importance)} />}
              <TextField label="Subtítulo (opcional)" value={fields.subtitle} onChange={(value) => set('subtitle', value)} maxLength={240} />
              <TextField label="Autor institucional" value={fields.authorName} onChange={(value) => set('authorName', value)} maxLength={120} />
            </div>
            <details className="publication-editor__setting">
              <summary>Relacionamentos</summary>
              <PublicationSelect label="Comunidade relacionada" value={fields.communityId} onChange={(value) => set('communityId', value)} items={options.communities.map(({ id, name }) => [id, name])} blank="Paróquia em geral" />
              <PublicationSelect label="Evento relacionado" value={fields.eventId} onChange={(value) => set('eventId', value)} items={options.events.map(({ id, title, startsAt }) => [id, startsAt ? title + ' · ' + toInput(startsAt).replace('T', ' ') : title])} blank="Sem evento" />
            </details>
            <details className="publication-editor__setting" open={fields.featured || fields.pinned}>
              <summary>Visibilidade</summary>
              <label className="publication-editor__check"><input type="checkbox" checked={fields.featured} onChange={(event) => set('featured', event.target.checked)} /> Destacar na página inicial</label>
              <label className="publication-editor__check"><input type="checkbox" checked={fields.pinned} onChange={(event) => set('pinned', event.target.checked)} /> Fixar na listagem pública</label>
            </details>
            <details className="publication-editor__setting">
              <summary>SEO e URL</summary>
              <TextField label="Slug" value={fields.slug} onChange={(value) => { setManualSlug(Boolean(value)); set('slug', value); }} maxLength={100} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" />
              <small className="publication-editor__url">/noticias/{fields.slug || toSlug(fields.title)}</small>
              <TextField label="Título SEO" value={fields.seoTitle} onChange={(value) => set('seoTitle', value)} maxLength={70} />
              <TextField label="Descrição SEO" value={fields.seoDescription} onChange={(value) => set('seoDescription', value)} maxLength={165} />
            </details>
          </details>
        </div>
      </fieldset>}
    </form>
    {review && <ConfirmDialog title="Revisar publicação" action="Publicar agora" busy={disabled} onConfirm={() => save('PUBLISHED', true)} onCancel={() => setReview(false)}>
      <div className="publication-review">
        <p><strong>{fields.title || 'Publicação sem título'}</strong></p>
        <p>{publicationTypes[fields.type]} · {categoryItems.find(([id]) => id === fields.categoryId)?.[1] || 'Sem categoria'}</p>
        <p>{fields.featured ? 'Com destaque na página inicial' : 'Exibida na listagem pública'}</p>
        {fields.type === 'NOTICE' && fields.expiresAt && <p>Expiração em {fields.expiresAt.replace('T', ' ')} (Bahia).</p>}
        <button type="button" className="button button--ghost" onClick={schedule}>Agendar publicação</button>
      </div>
    </ConfirmDialog>}
  </section>;
}
