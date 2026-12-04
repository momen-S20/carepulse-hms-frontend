import type { Handler, HandlerEvent } from '@netlify/functions';

const TARGET_BASE_URL = 'http://carepulse-api.runasp.net';

export const handler: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      },
      body: '',
    };
  }

  try {
    const rawPath = event.path || '';
    const forwardedPath = rawPath.startsWith('/.netlify/functions/api')
      ? rawPath.replace('/.netlify/functions/api', '/api')
      : rawPath.startsWith('/api')
        ? rawPath
        : `/api${rawPath.startsWith('/') ? '' : '/'}${rawPath}`;

    // إزالة أي تكرار لـ /api/api إذا دُمج /api مع مسار يبدأ بـ /api
    const cleanPath = forwardedPath.replace(/^\/api\/api(\/|$)/, '/api$1');

    const queryString = event.rawQuery
      ? `?${event.rawQuery}`
      : event.queryStringParameters && Object.keys(event.queryStringParameters).length > 0
        ? `?${new URLSearchParams(
            Object.entries(event.queryStringParameters).filter(
              (entry): entry is [string, string] => typeof entry[1] === 'string'
            )
          ).toString()}`
        : '';

    const targetUrl = `${TARGET_BASE_URL}${cleanPath}${queryString}`;

    const headers: Record<string, string> = {};
    if (event.headers['content-type']) {
      headers['Content-Type'] = event.headers['content-type'];
    }
    if (event.headers['authorization']) {
      headers['Authorization'] = event.headers['authorization'];
    }

    const fetchOptions: RequestInit = {
      method: event.httpMethod,
      headers,
    };

    if (event.httpMethod !== 'GET' && event.httpMethod !== 'HEAD' && event.body) {
      if (event.isBase64Encoded) {
        const binaryString = atob(event.body);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        fetchOptions.body = new TextDecoder('utf-8').decode(bytes);
      } else {
        fetchOptions.body = event.body;
      }
    }

    const upstreamResponse = await fetch(targetUrl, fetchOptions);
    const responseText = await upstreamResponse.text();

    const responseHeaders: Record<string, string> = {
      'Content-Type': upstreamResponse.headers.get('content-type') || 'application/json',
    };

    return {
      statusCode: upstreamResponse.status,
      headers: responseHeaders,
      body: responseText,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown proxy error';
    return {
      statusCode: 502,
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: 'فشل الاتصال بخادم الباك إند عبر Netlify Function',
        error: message,
      }),
    };
  }
};