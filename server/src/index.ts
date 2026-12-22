import { createApp } from './app';

const port = Number(process.env.PORT || 3000);
const app = createApp();
app.http.listen(port, () => console.log('Card games on http://localhost:' + port));

// As process 1 in a container, node ignores these signals unless they are handled.
for (const signal of ['SIGTERM', 'SIGINT'] as const)
  process.once(signal, () => void app.close().then(() => process.exit(0)));
