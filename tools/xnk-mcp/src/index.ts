#!/usr/bin/env node
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { loadConfig } from './config.js';
import { createServer } from './server.js';

const cfg = loadConfig();
if (!cfg.token) {
    console.error('[xnk-mcp] Cảnh báo: chưa đặt XNK_BEARER_TOKEN, mọi tool sẽ trả lỗi cho đến khi có token.');
}

void serveStdio(() => createServer(cfg));
console.error('[xnk-mcp] đang chạy trên stdio (chỉ đọc)');
