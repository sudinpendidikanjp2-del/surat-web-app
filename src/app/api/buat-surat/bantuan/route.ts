import { route } from '@/server/http/handler';
import * as generator from '@/server/application/generator';

/** GET: apakah bantuan AI aktif. POST: bantu menulis satu bagian surat (usulan saja, tidak menyimpan apa pun). */
export const GET = route(async ({ deps }) => generator.assistStatus(deps));
export const POST = route(async ({ deps, ctx, body }) => generator.assist(deps, ctx, (await body()).fields));
export const maxDuration = 120;

export const dynamic = 'force-dynamic';
