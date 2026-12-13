// node cannot fetch the cdn urls, so map them to the npm copies (same versions) and stub firebase-service for database-setup.js
import {register} from 'node:module';
register('./loader.mjs',import.meta.url);
