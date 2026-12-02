import { handleReadinessWebRequest } from '../../server/apiHandler.js';

export async function POST(request: Request): Promise<Response> {
  return handleReadinessWebRequest(request);
}
