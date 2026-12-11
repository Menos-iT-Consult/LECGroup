import './env.js';
import { configureR2Cors } from './services/r2.js';

configureR2Cors()
  .then(() => console.log('R2 CORS configured'))
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
