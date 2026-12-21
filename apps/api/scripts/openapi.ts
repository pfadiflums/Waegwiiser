// Writes openapi.json from the route definitions. Run: npm run openapi -w apps/api
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generateOpenApiJson } from '../src/openapi.ts';

const target = fileURLToPath(new URL('../openapi.json', import.meta.url));
writeFileSync(target, generateOpenApiJson());
console.log(`Wrote ${target}`);
