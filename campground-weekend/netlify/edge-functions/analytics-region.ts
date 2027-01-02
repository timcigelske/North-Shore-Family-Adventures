// Return only whether US default analytics is available. No IP, city, or identifier is returned or logged.
export default function handler(request: Request, context: {geo?: {country?: {code?: string}}}) {
  const allowDefault = context.geo?.country?.code === 'US' && request.headers.get('sec-gpc') !== '1';
  return new Response(JSON.stringify({allowDefault}), {
    headers: {'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
  });
}
export const config = {path:'/api/analytics-region'};
