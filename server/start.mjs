/* Entry point on Railway. Two services run from this repository; SERVICE picks which one this is. */
const service = process.env.SERVICE;
if (service === 'frontend') await import('./web.mjs');
else if (service === 'backend') await import('./server.mjs');
else {
  console.error('Set the SERVICE variable to "frontend" or "backend".');
  process.exit(1);
}
