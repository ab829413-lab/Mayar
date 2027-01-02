import { unlock } from '../../src/server/shop.js';
export const onRequestPost = ({ request, env }) => unlock(request, env);
