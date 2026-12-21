export interface Environment {
  production: boolean;
  /** Origin of the API (no trailing slash). */
  apiUrl: string;
  /** Show the "Dev-Login" button. The API only offers it with NODE_ENV=development. */
  devLogin: boolean;
  /**
   * Where the public Stufe pages get description and Leitungsteam from: the placeholder in
   * shared/data/stufen.ts, or the API. Production stays on 'static' until phase 6.
   */
  stufenSource: 'static' | 'api';
}
