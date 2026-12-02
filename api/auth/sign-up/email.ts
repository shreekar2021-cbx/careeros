import { handleAuthWebRequest } from '../../../server/apiHandler.js';

export function POST(request: Request): Promise<Response> {
  return handleAuthWebRequest(request);
}
