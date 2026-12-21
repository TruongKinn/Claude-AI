import { McpServer } from '@modelcontextprotocol/server';
import type { XnkConfig } from './config.js';
import { runTool, TOOLS } from './tools.js';

export const SERVER_NAME = 'xnk-mcp';
export const SERVER_VERSION = '0.1.0';

/** Tạo MCP server đăng ký toàn bộ tool chỉ đọc của XNK. */
export function createServer(cfg: XnkConfig): McpServer {
    const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });

    for (const tool of TOOLS) {
        server.registerTool(
            tool.name,
            {
                description: tool.description,
                inputSchema: tool.inputSchema,
                annotations: { readOnlyHint: true },
            },
            async (args) => {
                const result = await runTool(tool, args as Record<string, any>, cfg);
                return { content: [{ type: 'text', text: result.text }], isError: result.isError };
            },
        );
    }

    return server;
}
