import { useState } from 'react';
import { communityTypes, massFrequencies, weekdays } from '../../lib/communities';
import { AdminDraftDialog } from './AdminListControls';

const groups = [
  ['Identidade', [['name', 'Nome da comunidade', 191], ['slug', 'Slug público', 100], ['patron', 'Padroeiro', 191], ['feastDate', 'Dia da festa (MM-DD)', 5], ['summary', 'Descrição resumida', 500, 'textarea'], ['history', 'História ou apresentação', 12000, 'textarea']]],
  ['Localização', [['postalCode', 'CEP', 9], ['street', 'Logradouro', 191], ['streetNumber', 'Número', 30], ['complement', 'Complemento', 191], ['district', 'Bairro', 191], ['city', 'Cidade', 191], ['state', 'UF', 2], ['latitude', 'Latitude', 90, 'number'], ['longitude', 'Longitude', 180, 'number'], ['mapUrl', 'Link de localização', 2048, 'url']]],
  ['Atendimento e contatos', [['phone', 'Telefone institucional', 32, 'tel'], ['whatsapp', 'WhatsApp com código do país', 32, 'tel'], ['email', 'E-mail institucional', 191, 'email'], ['officeHours', 'Horários de atendimento', 2000, 'textarea'], ['additionalInfo', 'Informações adicionais', 4000, 'textarea']]],
];
const fieldNames = groups.flatMap(([, fields]) => fields.map(([key]) => key));
const blankSchedule = { weekday: 0, time: '', frequency: 'WEEKLY', notes: '', validFrom: '', validUntil: '', active: true };
const imageValue = ({ url, alt }) => ({ url, alt });
const scheduleValue = ({ weekday, time, frequency, notes, validFrom, validUntil, active }) => ({ weekday, time, frequency, notes: notes || '', validFrom: validFrom?.slice(0, 10) || '', validUntil: validUntil?.slice(0, 10) || '', active });
const suggestedSlug = (value) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100).replace(/-$/, '');
const canPreview = (url) => /^https:\/\/[^\s]+$/i.test(url) || /^\/community\/[a-z\d._-]+\.(?:png|jpe?g|webp|avif)$/i.test(url);

function CommunityField({ definition, value, change }) {
  const [name, label, limit, type = 'text'] = definition;
  const onChange = (event) => change(name, name === 'state' ? event.target.value.toUpperCase() : event.target.value);
  return <label className={`field${type === 'textarea' ? ' community-admin-wide' : ''}`}><span>{label}</span>
    {type === 'textarea' ? <textarea value={value} maxLength={limit} rows={3} onChange={onChange} /> :
      <input type={type} value={value} maxLength={type === 'number' ? undefined : limit}
        min={type === 'number' ? -limit : undefined} max={type === 'number' ? limit : undefined} step={type === 'number' ? 'any' : undefined}
        required={name === 'name' || name === 'slug'} minLength={name === 'name' ? 3 : undefined}
        pattern={name === 'slug' ? '[a-z0-9]+(?:-[a-z0-9]+)*' : name === 'feastDate' ? '[0-9]{2}-[0-9]{2}' : undefined} onChange={onChange} />}
  </label>;
}

function ImageFields({ item, change, remove, index }) {
  return <fieldset className="community-admin-entry">
    <legend>{index === 0 ? 'Fotografia principal' : `Foto ${index + 1}`}</legend>
    {canPreview(item.url) && <img className="community-admin-preview" src={item.url} alt={item.alt || ''} referrerPolicy="no-referrer" loading="lazy" />}
    <label className="field"><span>Endereço da foto</span><input value={item.url} required maxLength={2048} onChange={(event) => change('url', event.target.value)} /></label>
    <label className="field"><span>Texto alternativo</span><input value={item.alt} required maxLength={191} onChange={(event) => change('alt', event.target.value)} /></label>
    <button type="button" className="admin-row-button admin-row-button--danger" onClick={remove}>Remover foto</button>
  </fieldset>;
}

function ScheduleFields({ item, change, remove, index }) {
  const handle = ({ target: { name, value, type, checked } }) => change(name, type === 'checkbox' ? checked : name === 'weekday' ? Number(value) : value);
  return <fieldset className="community-admin-entry">
    <legend>Horário habitual {index + 1}</legend>
    <div className="community-admin-fields">
      <label className="field"><span>Dia da semana</span><select name="weekday" value={item.weekday} onChange={handle}>{weekdays.map((day, value) => <option value={value} key={day}>{day}</option>)}</select></label>
      <label className="field"><span>Horário habitual</span><input type="time" name="time" value={item.time} onChange={handle} required /></label>
      <label className="field"><span>Frequência</span><select name="frequency" value={item.frequency} onChange={handle}>{Object.entries(massFrequencies).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
      <label className="field"><span>Válido a partir de</span><input type="date" name="validFrom" value={item.validFrom} onChange={handle} /></label>
      <label className="field"><span>Válido até</span><input type="date" name="validUntil" value={item.validUntil} min={item.validFrom || undefined} onChange={handle} /></label>
      <label className="checkbox-field"><input type="checkbox" name="active" checked={item.active} onChange={handle} /><span>Horário ativo</span></label>
      <label className="field community-admin-wide"><span>Observações do horário</span><input name="notes" maxLength={500} value={item.notes} onChange={handle} /></label>
    </div>
    <button type="button" className="admin-row-button admin-row-button--danger" onClick={remove}>Remover horário</button>
  </fieldset>;
}

export default function CommunityEditor({ item, error, busy, onClose, onSave }) {
  const [initial] = useState(() => ({
    ...Object.fromEntries(fieldNames.map((key) => [key, item?.[key] ?? ''])),
    type: item?.type || 'CHAPEL', images: (item?.images || []).map(imageValue),
    schedules: (item?.schedules || []).map(scheduleValue),
  }));
  const [value, setValue] = useState(initial);
  const [slugEdited, setSlugEdited] = useState(Boolean(item));
  const [imagesAuthorized, setImagesAuthorized] = useState(false);
  const [contactsAuthorized, setContactsAuthorized] = useState(false);
  const imagesChanged = JSON.stringify(value.images) !== JSON.stringify(initial.images);
  const schedulesChanged = JSON.stringify(value.schedules) !== JSON.stringify(initial.schedules);
  const contactsChanged = ['phone', 'whatsapp', 'email'].some((key) => value[key] !== initial[key]);
  const change = (key, selection) => {
    if (key === 'slug') setSlugEdited(true);
    setValue((current) => ({ ...current, [key]: selection, ...(key === 'name' && !slugEdited ? { slug: suggestedSlug(selection) } : {}) }));
  };
  const changeEntry = (group, index, key, selection) => change(group, value[group].map((entry, position) => position === index ? { ...entry, [key]: selection } : entry));
  const removeEntry = (group, index) => change(group, value[group].filter((_, position) => position !== index));
  const submit = (event) => {
    event.preventDefault();
    const { images, schedules, latitude, longitude, ...fields } = value;
    onSave({ ...fields, latitude: latitude === '' ? null : Number(latitude), longitude: longitude === '' ? null : Number(longitude),
      ...(imagesChanged ? { images, imagesAuthorized } : {}), ...(schedulesChanged ? { schedules } : {}), contactsAuthorized });
  };
  return <AdminDraftDialog title={item ? 'Editar comunidade' : 'Nova comunidade'} dirty={JSON.stringify(value) !== JSON.stringify(initial)} busy={busy} onCancel={onClose} className="admin-editor community-admin-editor">
    {(close) => <form className="stack-form" onSubmit={submit}>
      {error && <p role="alert" className="alert alert--error">{error}</p>}
      <fieldset className="community-admin-base stack-form" disabled={busy}>
        {groups.map(([title, fields], index) => <section className="community-admin-form-section" key={title}>
          <h3>{title}</h3>
          <div className="community-admin-fields">
            {index === 0 && <label className="field"><span>Tipo de local</span><select value={value.type} onChange={(event) => change('type', event.target.value)}>
              {Object.entries(communityTypes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select></label>}
            {fields.map((definition) => <CommunityField key={definition[0]} definition={definition} value={value[definition[0]]} change={change} />)}
          </div>
          {index === 2 && item?.published && contactsChanged && Boolean(value.phone || value.whatsapp || value.email) &&
            <label className="checkbox-field"><input required type="checkbox" checked={contactsAuthorized} onChange={(event) => setContactsAuthorized(event.target.checked)} /><span>Confirmo a autorização para divulgar estes contatos.</span></label>}
        </section>)}
        <section className="community-admin-form-section">
          <h3>Fotografias</h3><p className="admin-field-help">A primeira foto aparece como principal. Use um endereço HTTPS autorizado ou um arquivo institucional já publicado em /community/.</p>
          {value.images.map((image, index) => <ImageFields key={index} item={image} index={index} change={(key, next) => changeEntry('images', index, key, next)} remove={() => removeEntry('images', index)} />)}
          {value.images.length < 12 && <button type="button" className="admin-row-button" onClick={() => change('images', [...value.images, { url: '', alt: '' }])}>Adicionar foto</button>}
          {imagesChanged && value.images.length > 0 && <label className="checkbox-field"><input required type="checkbox" checked={imagesAuthorized} onChange={(event) => setImagesAuthorized(event.target.checked)} /><span>Confirmo a autorização de uso destas fotografias.</span></label>}
        </section>
        <section className="community-admin-form-section">
          <h3>Horários habituais das missas</h3><p className="admin-field-help">Em horário de Brasília. Para confirmar uma celebração em uma data, use a agenda.</p>
          {value.schedules.map((schedule, index) => <ScheduleFields key={index} item={schedule} index={index} change={(key, next) => changeEntry('schedules', index, key, next)} remove={() => removeEntry('schedules', index)} />)}
          {value.schedules.length < 28 && <button type="button" className="admin-row-button" onClick={() => change('schedules', [...value.schedules, blankSchedule])}>Adicionar horário habitual</button>}
        </section>
      </fieldset>
      <div className="dialog-actions"><button className="button button--ghost" type="button" onClick={close} disabled={busy}>Cancelar</button><button className="button button--primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar comunidade'}</button></div>
    </form>}
  </AdminDraftDialog>;
}
