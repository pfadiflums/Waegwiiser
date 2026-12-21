import { z } from '@hono/zod-openapi';
import { DESCRIPTION_MAX, PFADINAME_MAX, ROLE_MAX } from './stufen.ts';

export const Photo = z.object({ src: z.url(), srcset: z.string() }).nullable().openapi('Photo');

export const StufeSummary = z
  .object({ slug: z.string(), name: z.string(), color: z.string() })
  .openapi('StufeSummary');

export const PublicLeiter = z
  .object({ pfadiname: z.string(), role: z.string(), photo: Photo })
  .openapi('PublicLeiter');

export const PublicStufe = StufeSummary.extend({
  description: z.string(),
  leitungsteam: z.array(PublicLeiter),
}).openapi('PublicStufe');

export const AdminLeiter = z
  .object({
    id: z.number().int(),
    pfadiname: z.string(),
    role: z.string(),
    photo: Photo,
    sortOrder: z.number().int(),
  })
  .openapi('AdminLeiter');

export const AdminStufe = StufeSummary.extend({ description: z.string() }).openapi('AdminStufe');

export const AdminStufeDetail = AdminStufe.extend({ leiter: z.array(AdminLeiter) }).openapi(
  'AdminStufeDetail',
);

const description = z.string().max(DESCRIPTION_MAX);
const pfadiname = z.string().trim().min(1).max(PFADINAME_MAX);
/** Short free text (e.g. "Stufenleitung"); the admin UI suggests common roles. */
const role = z.string().trim().max(ROLE_MAX);

/** Only the fields that are sent change. Unknown fields (e.g. name, colour) are refused. */
export const StufePatch = z
  .strictObject({ description: description.optional() })
  .openapi('StufePatch');

export const LeiterCreate = z
  .strictObject({ pfadiname, role: role.optional() })
  .openapi('LeiterCreate');

export const LeiterPatch = z
  .strictObject({ pfadiname: pfadiname.optional(), role: role.optional() })
  .openapi('LeiterPatch');

export const LeiterOrder = z
  .strictObject({ ids: z.array(z.number().int().positive()).max(200) })
  .openapi('LeiterOrder');

export const SlugParam = z.object({
  slug: z.string().openapi({ param: { name: 'slug', in: 'path' }, example: 'woelfe' }),
});

export const IdParam = z.object({
  id: z.coerce
    .number()
    .int()
    .positive()
    .openapi({ param: { name: 'id', in: 'path' }, example: 1 }),
});
