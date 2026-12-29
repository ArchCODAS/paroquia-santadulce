import { Router } from 'express';
import { EventKind, MassIntentStatus, Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import { staffOnly } from '../middleware/auth.js';
import { agendaData } from '../utils.js';
import { parishMonthBounds, parseEventDate } from '../parish-time.js';
import { writeAudit } from '../services/audit.js';
import { hasStaleRevision, nextRecordRevision, readExpectedRevision, staleRevision } from '../services/record-revision.js';
import { cleanText, communityLocation, eventOrder, hasEnum, publicEvent, publicEventFields, publishedEvent, validId, validSlug, visibleCommunity } from '../services/communities.js';

const router = Router();
const invalidEvent = { error: 'Informe data, horário, celebração e celebrante válidos. As observações aceitam até 4.000 caracteres.' };
const missingEvent = { error: 'Evento não encontrado.' };
const invalidRevision = { error: 'Revisão de evento inválida.' };
const eventFields = ['startsAt', 'title', 'celebrant', 'notes', 'published', 'kind', 'communityId', 'externalName', 'externalAddress', 'cancelled', 'acceptsIntentions', 'intentionsDeadline', 'intentionLimit', 'intentionsAutoConfirm'];
const eventDetails = ({ title, startsAt, published, communityId, kind, cancelled }) => ({ title, startsAt: startsAt.toISOString(), published, communityId, kind, cancelled });
const include = { community: { select: communityLocation } };
// TiDB supports repeatable read, but does not support serializable isolation.
const agendaTransaction = { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead };

async function eventData(source, previous, tx) {
  const base = agendaData(source);
  if (!base) return invalidEvent;
  const { kind = 'OTHER', cancelled = false, communityId = null, acceptsIntentions = false, intentionsAutoConfirm = false } = source;
  if (!hasEnum(EventKind, kind) || typeof cancelled !== 'boolean' || typeof acceptsIntentions !== 'boolean' || typeof intentionsAutoConfirm !== 'boolean' || (communityId !== null && !validId(communityId))) return { error: 'Classificação, comunidade ou situação inválida.' };
  const intentionLimit = source.intentionLimit === '' || source.intentionLimit === null || source.intentionLimit === undefined ? null : Number(source.intentionLimit);
  if (intentionLimit !== null && (!Number.isInteger(intentionLimit) || intentionLimit < 1 || intentionLimit > 1000)) return { error: 'O limite de intenções deve ser um número inteiro entre 1 e 1.000.' };
  const intentionsDeadline = source.intentionsDeadline ? parseEventDate(source.intentionsDeadline) : null;
  if (source.intentionsDeadline && Number.isNaN(intentionsDeadline.getTime())) return { error: 'Prazo de intenções inválido.' };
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
  return { data: { ...base, published, kind, cancelled, communityId, externalName, externalAddress,
    acceptsIntentions, intentionsDeadline: acceptsIntentions ? intentionsDeadline : null, intentionLimit: acceptsIntentions ? intentionLimit : null,
    intentionsAutoConfirm: acceptsIntentions ? intentionsAutoConfirm : false } };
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
  const expected = id ? readExpectedRevision(req.body) : null;
  if (expected === false) return res.status(400).json(invalidRevision);
  try {
    const result = await prisma.$transaction(async (tx) => {
      const previous = id ? await tx.agendaEvent.findUnique({ where: { id } }) : null;
      if (id && !previous) return { status: 404, body: missingEvent };
      if (previous && hasStaleRevision(expected, previous.updatedAt)) return { status: 409, body: staleRevision };
      const source = previous ? { ...previous, startsAt: previous.startsAt.toISOString(), ...req.body } : { published: true, ...req.body };
      const { data, error } = await eventData(source, previous, tx);
      if (error) return { status: 400, body: { error } };
      const event = previous
        ? await tx.agendaEvent.update({ where: { id, ...(expected ? { updatedAt: expected } : {}) }, data: { ...data, updatedAt: nextRecordRevision(previous.updatedAt) }, include })
        : await tx.agendaEvent.create({ data, include });
      if (previous && (event.cancelled && !previous.cancelled || event.startsAt.getTime() !== previous.startsAt.getTime())) {
        const affected = await tx.massIntent.findMany({ where: { eventId: event.id, status: { in: [MassIntentStatus.PENDING, MassIntentStatus.UNDER_REVIEW, MassIntentStatus.CONFIRMED] } }, select: { id: true, requesterId: true, protocol: true } });
        const linked = affected.filter((intent) => intent.requesterId);
        if (linked.length) await tx.notification.createMany({ data: linked.map((intent) => ({ userId: intent.requesterId, intentId: intent.id, type: event.cancelled ? 'MASS_INTENT_EVENT_CANCELLED' : 'MASS_INTENT_EVENT_CHANGED', message: event.cancelled ? `A celebração da intenção ${intent.protocol} foi cancelada. A secretaria poderá reagendá-la.` : `A data ou horário da celebração da intenção ${intent.protocol} foi alterado.` })) });
      }
      await writeAudit(req, id ? 'AGENDA_UPDATED' : 'AGENDA_CREATED', 'AgendaEvent', event.id, eventDetails(event), tx);
      return { status: id ? 200 : 201, body: { event } };
    }, agendaTransaction);
    return res.status(result.status).json(result.body);
  } catch (error) {
    if (error.code === 'P2025') return expected ? res.status(409).json(staleRevision) : res.status(404).json(missingEvent);
    if (error.code === 'P2034') return res.status(409).json({ error: 'Houve outra alteração simultânea. Tente novamente.' });
    return next(error);
  }
}

router.post('/admin/agenda', ...staffOnly, saveEvent);
router.patch('/admin/agenda/:id', ...staffOnly, saveEvent);

router.delete('/admin/agenda/:id', ...staffOnly, async (req, res, next) => {
  const id = req.params.id;
  const expected = readExpectedRevision(req.body);
  if (expected === false) return res.status(400).json(invalidRevision);
  try {
    const result = await prisma.$transaction(async (tx) => {
      const stored = await tx.agendaEvent.findUnique({ where: { id }, select: { updatedAt: true } });
      if (!stored) return { status: 404, body: missingEvent };
      if (hasStaleRevision(expected, stored.updatedAt)) return { status: 409, body: staleRevision };
      const removed = await tx.agendaEvent.delete({ where: { id, ...(expected ? { updatedAt: expected } : {}) } });
      await writeAudit(req, 'AGENDA_DELETED', 'AgendaEvent', removed.id, eventDetails(removed), tx);
      return { status: 200, body: { message: 'Evento removido.' } };
    }, agendaTransaction);
    return res.status(result.status).json(result.body);
  } catch (error) {
    if (error.code === 'P2025') return expected ? res.status(409).json(staleRevision) : res.status(404).json(missingEvent);
    if (error.code === 'P2034') return res.status(409).json({ error: 'Houve outra alteração simultânea. Tente novamente.' });
    return next(error);
  }
});

export default router;
