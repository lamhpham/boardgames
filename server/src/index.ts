import { createApp } from './app';

const port = Number(process.env.PORT ?? 3000);
createApp().http.listen(port, () => console.log('Card games on http://localhost:' + port));
