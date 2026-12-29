import { createPortal } from 'react-dom';
import { parishTimeZone } from '../../lib/format';

const dateLabel = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeStyle: 'short', timeZone: parishTimeZone });

export default function MassIntentPrintSheet({ items }) {
  const celebrations = new Map();
  for (const item of items) {
    const id = item.event?.id || 'unlinked';
    if (!celebrations.has(id)) celebrations.set(id, { event: item.event, community: item.celebrationCommunity?.name, categories: new Map() });
    const group = celebrations.get(id);
    const category = item.category?.name || 'Intenções';
    if (!group.categories.has(category)) group.categories.set(category, []);
    group.categories.get(category).push(item);
  }
  const groups = [...celebrations.values()].sort((a, b) => (a.event?.startsAt || '').localeCompare(b.event?.startsAt || ''));
  return createPortal(<article className="mass-intent-print">
    <header className="mass-intent-print__header">
      <p>Paróquia Santa Dulce dos Pobres</p>
      <h1>Intenções da Santa Missa</h1>
    </header>
    {groups.map((group) => <section className="mass-intent-print__celebration" key={group.event?.id || 'unlinked'}>
      <h2>{group.event?.title || 'Celebração sem vínculo'}</h2>
      {group.event?.startsAt && <p className="mass-intent-print__date">{dateLabel.format(new Date(group.event.startsAt))}</p>}
      {group.community && <p className="mass-intent-print__community">{group.community}</p>}
      {[...group.categories].map(([category, entries]) => <section className="mass-intent-print__category" key={category}>
        <h3>{category}</h3>
        <ul>{entries.map((item) => <li key={item.id}>{item.personNames}</li>)}</ul>
      </section>)}
    </section>)}
  </article>, document.body);
}
