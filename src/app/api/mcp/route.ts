// POST /api/mcp — 원격 MCP 서버(Streamable HTTP, 무상태 JSON 응답). 개인 API 키(Authorization: Bearer)로 인증한다.
// 세션·SSE 스트림을 두지 않아 서버리스에서 요청 하나가 응답 하나로 끝난다.
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { HttpError, json, requireApiUser } from '@/server/http';
import { buildMcpServer } from '@/server/mcp';
import type { ApiError } from '@/shared/types';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  let user;
  try {
    user = await requireApiUser(request);
  } catch (error) {
    if (error instanceof HttpError) {
      return json<ApiError>(
        { error: error.message, ...error.extra },
        error.status,
        error.status === 401 ? { 'www-authenticate': 'Bearer realm="podroom"' } : undefined,
      );
    }
    console.error(error);
    return json<ApiError>({ error: '서버 오류' }, 500);
  }

  const server = buildMcpServer(user);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  try {
    await server.connect(transport);
    return await transport.handleRequest(request);
  } catch (error) {
    console.error(error);
    return json({ jsonrpc: '2.0', error: { code: -32603, message: '서버 오류' }, id: null }, 500);
  }
}

/** 무상태 서버라 서버 → 클라이언트 스트림(GET)과 세션 종료(DELETE)가 없다 */
function methodNotAllowed(): Response {
  return json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed' }, id: null }, 405, { allow: 'POST' });
}

export const GET = methodNotAllowed;
export const DELETE = methodNotAllowed;
