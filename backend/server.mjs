/* The api on a plain Node server (Railway). The request handling is the same as the Neon
   Function: http.mjs only turns a Node request into a Request and the Response back.
   Variables: DATABASE_URL, NEON_AUTH_BASE_URL, NEON_AUTH_JWKS_URL, ALLOWED_ORIGINS, PORT. */
import api from './api/index.mjs';
import { createApiServer } from './http.mjs';

createApiServer((request) => api.fetch(request))
  .listen(process.env.PORT || 8787, () => console.log('findit api is listening'));
