// Runs the small Qwen away from the page, so the dive never stutters while it thinks.
import { WebWorkerMLCEngineHandler } from '../vendor/web-llm.js';
const handler = new WebWorkerMLCEngineHandler();
self.onmessage = e => handler.onmessage(e);
