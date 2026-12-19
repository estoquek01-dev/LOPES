import { corpo, rota, usuarioAtual } from '@/server/http';
import { agora } from '@/server/relogio';
import { exigirPerfil, HttpErro } from '@/server/perm';
import { listarCr, listarExecucoes, listarUsuarios, removerCr, resetarSenha, salvarCr, salvarUsuario } from '@/server/admin';
import { gerarTokenDia, gerarTokenUsuario, setLiberarAgora, tokenDoDia } from '@/server/tokens';
import { hojeSP } from '@/lib/time';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ acao: string }> };

export const GET = rota(async (_req: Request, ctx: Ctx) => {
  const u = exigirPerfil(await usuarioAtual(), 'admin');
  const { acao } = await ctx.params;
  if (acao !== 'estado') throw new HttpErro(404, 'Não encontrado.');
  const dia = hojeSP(agora());
  const [usuarios, cr, execucoes, token] = await Promise.all([listarUsuarios(u), listarCr(u), listarExecucoes(u), tokenDoDia(dia)]);
  return { dia, usuarios, cr, execucoes, token: token ? { token: token.token, porUsuario: token.porUsuario, liberarAgora: token.liberarAgora, geradoPor: token.geradoPor, geradoEm: token.geradoEm } : null };
});

export const POST = rota(async (req: Request, ctx: Ctx) => {
  const u = exigirPerfil(await usuarioAtual(), 'admin');
  const { acao } = await ctx.params;
  const b = await corpo<Record<string, unknown>>(req);
  const dia = hojeSP(agora());
  switch (acao) {
    case 'gerar-token': return { token: await gerarTokenDia(u, dia) };
    case 'token-usuario': return { token: await gerarTokenUsuario(u, dia, Number(b.cod)) };
    case 'liberar-agora': await setLiberarAgora(u, dia, !!b.valor); return { ok: true };
    case 'usuario': return { usuario: { id: (await salvarUsuario(u, b as never)).id } };
    case 'senha': return { senhaTemporaria: await resetarSenha(u, Number(b.id)) };
    case 'cr': return { cr: await salvarCr(u, b as never) };
    case 'cr-remover': await removerCr(u, Number(b.id)); return { ok: true };
    default: throw new HttpErro(404, 'Não encontrado.');
  }
});
