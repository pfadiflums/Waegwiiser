export interface Environment {
  production: boolean;
  /** Origin of the API (no trailing slash). */
  apiUrl: string;
  /** Show the "Dev-Login" button. The API only offers it with NODE_ENV=development. */
  devLogin: boolean;
}
