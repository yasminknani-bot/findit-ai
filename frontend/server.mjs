/* Serves this folder (the frontend) on Railway; web.mjs holds the server itself.
   Variables: AUTH_URL, API_URL, PORT. */
import { createWebServer } from './web.mjs';

const { AUTH_URL, API_URL } = process.env;
if (!AUTH_URL || !API_URL) {
  console.error('AUTH_URL and API_URL are required.');
  process.exit(1);
}
createWebServer({ authUrl: AUTH_URL, apiUrl: API_URL })
  .listen(process.env.PORT || 3000, () => console.log('findit frontend is listening'));
