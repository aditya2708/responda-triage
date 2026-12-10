import { Router } from 'express';
import {
  getIncident,
  listIncidents,
  retryIncidentSync,
  updateIncidentCategory,
} from '../controllers/incident.controller.js';

export const incidentRouter = Router();

incidentRouter.get('/incidents', listIncidents);
incidentRouter.get('/incidents/:id', getIncident);
incidentRouter.patch('/incidents/:id/category', updateIncidentCategory);
incidentRouter.post('/incidents/:id/retry-sync', retryIncidentSync);
