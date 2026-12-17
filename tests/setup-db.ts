import { prisma } from '@/server/db';

const TABELAS = [
  'sessoes', 'usuarios', 'funcionarios', 'maquinas', 'pecas', 'estado_sync', 'os_itens', 'os_abertas',
  'pedidos', 'conferencias', 'fechamentos', 'tokens', 'token_bloqueios', 'cr_maquina', 'execucoes_rotina',
  'nf_saida_mensal', 'vendas_vendedor', 'vendas_subgrupo', 'vendas_itens', 'capacidade_itens',
];

export async function resetDb() {
  await prisma.$executeRawUnsafe(`TRUNCATE ${TABELAS.map((t) => `"${t}"`).join(', ')} RESTART IDENTITY CASCADE`);
}
