import { Environment } from './environment.interface';

export const environment: Environment = {
  production: false,
  apiUrl: 'http://localhost:8080/api/v1',
  midataAuthUrl: '/api/v1/oauth2/authorization/hitobito',
};
