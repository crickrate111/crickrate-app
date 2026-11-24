// Test-only: lets Node resolve the app's extensionless TypeScript imports ("../scoring/shots").
import { register } from 'node:module';

register('./ts-resolve-hooks.mjs', import.meta.url);
