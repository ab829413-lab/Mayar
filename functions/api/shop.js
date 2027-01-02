import config from '../../firebase-applet-config.json';
import { manage, shopInfo } from '../../src/server/shop.js';
const OWNER = 'bilalahmadedeh85@gmail.com';
export const onRequestGet = ({ env }) => shopInfo(env);
export const onRequestPost = ({ request, env }) => manage(request, env, OWNER, config.projectId);
