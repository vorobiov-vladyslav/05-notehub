import type { IncomingMessage, ServerResponse } from 'node:http';
import { notes } from '../server/notes.js';
export default (req: IncomingMessage, res: ServerResponse) =>
  notes(req, res, false);
