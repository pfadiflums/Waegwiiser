import type { ClientResponse, InferResponseType } from 'hono/client';
import type { SuccessStatusCode } from 'hono/utils/http-status';
import type { ApiClient } from '../../core/api/client';

type Admin = ApiClient['api']['admin'];
export type AdminStufe = InferResponseType<Admin['stufen']['$get'], 200>[number];
export type AdminStufeDetail = InferResponseType<Admin['stufen'][':slug']['$get'], 200>;
export type AdminLeiter = AdminStufeDetail['leiter'][number];
export type AdminUser = InferResponseType<Admin['users']['$get'], 200>[number];
export type AdminUebung = InferResponseType<Admin['uebungen'][':id']['$get'], 200>;
export type UebungFilter = 'upcoming' | 'past' | 'drafts';

/** A refused request; `message` is the API's German text, or a generic one. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyResponse = ClientResponse<any, number, any>;
type Success<R> =
  R extends ClientResponse<infer T, infer S> ? (S extends SuccessStatusCode ? T : never) : never;

/** Awaits an RPC call: the success body (undefined for 204), else throws ApiError. */
export async function ok<R extends AnyResponse>(request: Promise<R>): Promise<Success<R>> {
  let res: R;
  try {
    res = await request;
  } catch {
    throw new ApiError('Der Server ist gerade nicht erreichbar. Versuche es später nochmals.', 0);
  }
  if (res.ok) return (res.status === 204 ? undefined : await res.json()) as Success<R>;
  const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
  const message =
    res.status === 401
      ? 'Du bist nicht mehr angemeldet. Bitte melde dich neu an.'
      : res.status === 403
        ? 'Dafür hast du keine Berechtigung.'
        : (body?.error?.message ?? 'Das hat nicht geklappt. Versuche es nochmals.');
  throw new ApiError(message, res.status);
}
