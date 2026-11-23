import type { NextFunction, Request, Response } from 'express';
import { isValidUuid } from '../utils/uuid.js';

/** Rejects requests whose `:paramName` route param is not a well-formed
 * UUID before it can be used to build a filesystem path. */
export function validateUuidParam(paramName: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const value = req.params[paramName];
    if (!value || !isValidUuid(value)) {
      res.status(400).json({ error: `Invalid ${paramName}` });
      return;
    }
    next();
  };
}
