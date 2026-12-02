import {
  handleAccountStateGetWebRequest,
  handleAccountStatePutWebRequest,
} from '../../server/apiHandler.js';

export async function GET(request: Request): Promise<Response> {
  return handleAccountStateGetWebRequest(request);
}

export async function PUT(request: Request): Promise<Response> {
  return handleAccountStatePutWebRequest(request);
}
