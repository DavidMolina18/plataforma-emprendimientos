import { ApiError } from '../../utils/api-error';
import { env } from '../../config/env';
import { featureError } from './business.gallery';

type Route = '/businesses/me' | '/businesses/me/analytics';
type Stage = 'client-init' | 'business' | 'legacy-views' | 'whatsapp-count' | 'gallery' | 'missing-count';
const codes = new Set(['PGRST202', 'PGRST204', 'PGRST205', '42P01', '42883', '42703', '42501', 'XX000']);
const identifiers = new Set([
  'public.businesses', 'public.whatsapp_clicks', 'public.business_gallery',
  'businesses', 'whatsapp_clicks', 'business_gallery', 'categories',
  'id', 'owner_id', 'created_at', 'views_count', 'business_id',
  'image_url', 'caption', 'display_order', 'deleted_at',
  'record_whatsapp_click', 'add_business_gallery', 'public_business_gallery',
]);
const relations = new Set(['businesses', 'whatsapp_clicks', 'business_gallery', 'categories']);
const columns = new Set(['id', 'owner_id', 'created_at', 'views_count', 'business_id',
  'image_url', 'caption', 'display_order', 'deleted_at']);
const functions = new Set(['record_whatsapp_click', 'add_business_gallery', 'public_business_gallery']);
const arguments_ = new Set(['target_business', 'target_owner', 'image_id', 'target_url', 'target_path', 'target_caption']);

function knownRelation(value: string): boolean {
  return relations.has(value.replace(/^public\./, ''));
}
function knownColumn(value: string): boolean {
  const parts = value.split('.');
  return columns.has(parts.pop()!) && (parts.length === 0 || knownRelation(parts.join('.')));
}
function knownFunction(value: string): boolean {
  return functions.has(value.replace(/^public\./, ''));
}
function knownList(value: string, allowed: Set<string>): boolean {
  return value === '' || value.split(', ').every((item) => allowed.has(item));
}
function knownSignature(value: string): boolean {
  const match = /^([a-z_.]+)\(([a-z_, ]*)\)$/.exec(value);
  return !!match && knownFunction(match[1])
    && knownList(match[2], new Set([...arguments_, 'uuid', 'text']));
}

/** Describes query shape only; never interpolate filter values or request data. */
function queryDescriptor(route: Route, stage: Stage): string {
  switch (stage) {
    case 'client-init': return 'getSupabaseDbAdmin (no query)';
    case 'business': return route === '/businesses/me'
      ? 'businesses select *,category:categories(*) where owner_id order created_at desc limit 1 maybeSingle'
      : 'businesses select id where owner_id order created_at desc limit 1 maybeSingle';
    case 'gallery': return 'business_gallery select id,image_url,caption,display_order where business_id and deleted_at is null order display_order asc,id asc';
    case 'legacy-views': return 'businesses select views_count where id maybeSingle';
    case 'whatsapp-count':
    case 'missing-count': return 'whatsapp_clicks select id count exact head where business_id';
  }
}

/** Fail closed: database text can contain entire user rows or transport stacks.
 * Only complete recognized templates with known schema identifiers survive. */
function safeDiagnostic(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value !== 'string' || value.length > 240 || /[\x00-\x1f\x7f]/.test(value)) return '[redacted]';
  if (value === 'WhatsApp click count unavailable') return value;
  const missing = /^(relation|column|function) "([a-z_.]+)" does not exist$/.exec(value);
  if (missing && (missing[1] === 'column' ? knownColumn(missing[2]) : identifiers.has(missing[2]))) return value;
  const column = /^column ([a-z_.]+) does not exist$/.exec(value);
  if (column && knownColumn(column[1])) return value;
  const functionMissing = /^function ([a-z_.]+\([a-z_, ]*\)) does not exist$/.exec(value);
  if (functionMissing && knownSignature(functionMissing[1])) return value;
  const permission = /^permission denied for (table|schema|function) ([a-z_.]+)$/.exec(value);
  if (permission && (permission[1] === 'schema' ? permission[2] === 'public'
    : permission[1] === 'function' ? knownFunction(permission[2]) : knownRelation(permission[2]))) return value;
  const cache = /^Could not find the table '(public\.[a-z_]+)' in the schema cache$/.exec(value);
  if (cache && knownRelation(cache[1])) return value;
  const cacheColumn = /^Could not find the '([a-z_]+)' column of '([a-z_.]+)' in the schema cache$/.exec(value);
  if (cacheColumn && columns.has(cacheColumn[1]) && knownRelation(cacheColumn[2])) return value;
  const cacheFunction = /^Could not find the ([a-z_.]+\([a-z_, ]*\)) function in the schema cache$/.exec(value);
  if (cacheFunction && knownSignature(cacheFunction[1])) return value;
  const rpc = /^(?:Could not find the function|Searched for the function) ([a-z_.]+) (without parameters|with parameters ([a-z_, ]+))(?: or with a single unnamed json\/jsonb parameter)?(?: in the schema cache|, but no matches were found in the schema cache\.)$/.exec(value);
  if (rpc && knownFunction(rpc[1]) && (rpc[2] === 'without parameters' || knownList(rpc[3], arguments_))) return value;
  const hint = /^Perhaps you meant (?:to call the function ([a-z_.]+)|the table '([a-z_.]+)'|to reference the column "([a-z_.]+)")\.?$/.exec(value);
  if (hint && (hint[1] ? knownFunction(hint[1]) : hint[2] ? knownRelation(hint[2]) : knownColumn(hint[3]))) return value;
  return '[redacted]';
}

export async function ownerReadStep<T>(route: Route, stage: Stage, operation: () => T | PromiseLike<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    const fields = error != null && typeof error === 'object'
      ? error as Record<string, unknown> : {};
    const code = typeof fields.code === 'string' && codes.has(fields.code) ? fields.code : undefined;
    const diagnostic = {
      route, stage, code: code ?? '[redacted]',
      message: safeDiagnostic(fields.message),
      details: safeDiagnostic(fields.details),
      hint: safeDiagnostic(fields.hint),
    };
    if (route === '/businesses/me/analytics') console.error('[GET /me/analytics] Error:', diagnostic);
    else console.error('[business-owner-read] failed', diagnostic);
    if (env.NODE_ENV === 'development') {
      console.error('[ownerReadStep]', { ...diagnostic, query: queryDescriptor(route, stage) });
    }
    // Never forward arbitrary database/transport text to the global middleware.
    if (stage === 'missing-count') throw ApiError.internal('WhatsApp click count unavailable');
    throw featureError({ code, message: '' });
  }
}
