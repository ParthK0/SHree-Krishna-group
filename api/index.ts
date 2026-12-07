import type { Request, Response } from 'express';
import appExport from '../backend/src/app.js';

const app =
  (appExport as unknown as { default?: (req: Request, res: Response) => void }).default ||
  (appExport as unknown as (req: Request, res: Response) => void);

export default function handler(req: Request, res: Response) {
  return app(req, res);
}
