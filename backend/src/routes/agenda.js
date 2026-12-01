import { Router } from 'express';
import { EventKind, Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import { staffOnly } from '../middleware/auth.js';
import { agendaData } from '../utils.js';
import { parishMonthBounds } from '../parish-time.js';
import { writeAudit } from '../services/audit.js';
import { cleanText, communityLocation, eventOrder, hasEnum, publicEvent, publicEventFields, publishedEvent, validId, validSlug, visibleCommunity } from '../services/communities.js';

const router = Router();
const invalidEvent = { error: 'Informe data, horário, celebração e celebrante válidos. As observações aceitam até 4.000 caracteres.' };
const eventFields = ['startsAt', 'title', 'celebrant', 'notes', 'published', 'kind', 'communityId', 'externalName', 'externalAddress', 'cancelled'];
const eventDetails = ({ title, startsAt, published, communityId, kind, cancelled }) => ({ title, startsAt: startsAt.toISOString(), published, communityId, kind, cancelled });
const include = { community: { select: communityLocation } };
const serializable = { isolationLevel: Prisma.TransactionIsolationLevel.Serializable };

async function eventData(source, previous, tx) {
  const base = agendaData(source);
  if (!base) return invalidEvent;
  const { kind = 'OTHER', cancelled = false, communityId = null } = source;
  if (!hasEnum(EventKind, kind) || typeof cancelled !== 'boolean' || (communityId !== null && !validId(communityId))) return { error: 'Classificação, comunidade ou situação inválida.' };
  const externalName = cleanText(source.externalName, 191);
  const externalAddress = cleanText(source.externalAddress, 500);
  if (externalName === undefined || externalAddress === undefined || (communityId && (externalName || externalAddress))
    || Boolean(externalName) !== Boolean(externalAddress) || (externalName && externalName.length < 3)) return { error: 'Selecione uma comunidade ou informe nome e endereço do local externo.' };
  if (!communityId && !externalName && (!previous || previous.communityId || previous.externalName)) return { error: 'Informe o local de realização.' };
  const published = !cancelled && (base.published ?? false);
  const newAssociation = communityId !== previous?.communityId;
  if (communityId && (newAssociation || (published && !previous?.published))) {
    const community = await tx.community.findUnique({ where: { id: communityId }, select: { status: true, published: true } });
    if (community?.status !== 'ACTIVE') return { error: 'Selecione uma comunidade ativa.' };
    if (published && !community.published) return { error: 'Publique a comunidade antes de divulgar este evento.' };
  }
  return { data: { ...base, published, kind, cancelled, communityId, externalName, externalAddress } };
}

router.get('/agenda', async (req, res) => {
  const startsAt = parishMonthBounds(req.query.month);
  if (!startsAt) return res.status(400).json({ error: 'Mês inválido.' });
  const { community, kind } = req.query;
  if ((community !== undefined && !validSlug(community)) || (kind !== undefined && !hasEnum(EventKind, kind))) return res.status(400).json({ error: 'Filtro de agenda inválido.' });
  const events = await prisma.agendaEvent.findMany({
    where: { ...publishedEvent, startsAt, ...(kind ? { kind } : {}), ...(community ? { community: { slug: community, ...visibleCommunity } } : {}) },
    orderBy: eventOrder,
    select: publicEventFields,
  });
  return res.json(events.map(publicEvent));
});

router.get('/admin/agenda', ...staffOnly, async (_req, res) => {
  return res.json(await prisma.agendaEvent.findMany({ orderBy: eventOrder, include }));
});

async function saveEvent(req, res, next) {
  const id = req.params.id;
  if (id && !eventFields.some((key) => Object.hasOwn(req.body, key))) return res.status(400).json(invalidEvent);
  try {
    const result = await prisma.$transaction(async (tx) => {
      const previous = id ? await tx.agendaEvent.findUniqueOrThrow({ where: { id } }) : null;
      const source = previous ? { ...previous, startsAt: previous.startsAt.toISOString(), ...req.body } : { published: true, ...req.body };
      const { data, error } = await eventData(source, previous, tx);
      if (error) return { error };
      const event = id ? await tx.agendaEvent.update({ where: { id }, data, include }) : await tx.agendaEvent.create({ data, include });
      await writeAudit(req, id ? 'AGENDA_UPDATED' : 'AGENDA_CREATED', 'AgendaEvent', event.id, eventDetails(event), tx);
      return { event };
    }, serializable);
    return result.error ? res.status(400).json(result) : res.status(id ? 200 : 201).json(result);
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Evento não encontrado.' });
    if (error.code === 'P2034') return res.status(409).json({ error: 'Houve outra alteração simultânea. Tente novamente.' });
    return next(error);
  }
}

router.post('/admin/agenda', ...staffOnly, saveEvent);
router.patch('/admin/agenda/:id', ...staffOnly, saveEvent);

router.delete('/admin/agenda/:id', ...staffOnly, async (req, res, next) => {
  try {
    await prisma.$transaction(async (tx) => {
      const removed = await tx.agendaEvent.delete({ where: { id: req.params.id } });
      await writeAudit(req, 'AGENDA_DELETED', 'AgendaEvent', removed.id, eventDetails(removed), tx);
    });
    return res.json({ message: 'Evento removido.' });
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Evento não encontrado.' });
    return next(error);
  }
});

export default router;
