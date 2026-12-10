/** Sends the API's single error shape: {"error":{"code","message"}}. `code` is a stable machine-readable string. */
export function sendError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } });
}
