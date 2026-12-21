import { InjectionToken } from '@angular/core';
import type { ApiRoutes } from '@waegwiiser/api-types';
import { hc, type InferResponseType } from 'hono/client';
import { environment } from '../../../environments/environment';

/** The RPC client, typed from the API's routes (type-only import, no API code in the bundle). */
export const createApiClient = (baseUrl: string) =>
  hc<ApiRoutes>(baseUrl, { init: { credentials: 'include' } });

export type ApiClient = ReturnType<typeof createApiClient>;
export type Me = InferResponseType<ApiClient['api']['me']['$get'], 200>;

/** Sends the session cookie with every request. */
export const API_CLIENT = new InjectionToken<ApiClient>('API_CLIENT', {
  providedIn: 'root',
  factory: () => createApiClient(environment.apiUrl),
});
