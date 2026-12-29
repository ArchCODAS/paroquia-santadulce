import { Router } from 'express';
import { createLiturgyService } from '../services/liturgy.js';

export function createLiturgyRouter(service = createLiturgyService()) {
  const router = Router();
  router.get('/liturgia/:data', async (req, res) => {
    const { status, body } = await service.get(req.params.data);
    res.set('Cache-Control', 'no-store');
    if (status === 503) res.set('Retry-After', '60');
    return res.status(status).json(body);
  });
  return router;
}
