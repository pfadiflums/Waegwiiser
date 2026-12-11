import { InjectionToken } from '@angular/core';
import createClient from 'openapi-fetch';
import { environment } from '../../../environments/environment';
import type { components, paths } from './schema';

export type ApiClient = ReturnType<typeof createClient<paths>>;
export type Me = components['schemas']['Me'];

/** Typed client for the API contract (apps/api/openapi.json). Sends the session cookie. */
export const API_CLIENT = new InjectionToken<ApiClient>('API_CLIENT', {
  providedIn: 'root',
  factory: () => createClient<paths>({ baseUrl: environment.apiUrl, credentials: 'include' }),
});
