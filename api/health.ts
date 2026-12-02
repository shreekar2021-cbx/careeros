import { handleHealthWebRequest } from '../server/apiHandler.js';

export async function GET(): Promise<Response> {
  return handleHealthWebRequest();
}
