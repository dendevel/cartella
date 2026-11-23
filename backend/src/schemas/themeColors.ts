import { z } from 'zod';

// Theme colours: one `#RRGGBB` value per colour slot of the layout. Which
// keys are allowed depends on the layout, so routes additionally check them
// with `colorSlotMismatch` (services/layoutRegistry.ts). The hex whitelist
// matters: the values end up inside `\definecolor{...}{HTML}{...}` in the
// generated LaTeX, so this is what keeps them from becoming an injection
// point.
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Must be a valid hex colour, e.g. #2EB6E1');

export const themeColorsSchema = z
  .record(z.string().regex(/^[a-z][a-z0-9]*$/).max(32), hexColor)
  .refine((colors) => Object.keys(colors).length <= 12, 'Too many colours');
