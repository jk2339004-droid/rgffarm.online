import { onRequest } from './functions/api/[[path]]';

interface AssetFetcher {
  fetch(request: Request | string | URL): Promise<Response>;
}

interface WorkerEnv {
  ASSETS?: AssetFetcher;
  DB?: Parameters<typeof onRequest>[0]['env']['DB'];
  SUPABASE_URL?: string;
  SUPABASE_SECRET_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  ADMIN_PASSCODE?: string;
  MERCHANT_PROVIDER?: string;
  MERCHANT_WEBHOOK_SECRET?: string;
  MERCHANT_API_KEY?: string;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      const pathPart = url.pathname.replace(/^\/api\/?/, '');
      return onRequest({
        request,
        env,
        params: { path: pathPart ? pathPart.split('/') : [] },
      });
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Static assets binding (ASSETS) is not configured.', { status: 500 });
  },
};
