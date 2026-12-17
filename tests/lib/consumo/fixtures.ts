import type { OsAbertaV, PedidoV } from '@/lib/consumo/tipos';

export const os = (numero: number, cmaq: number, itens: [number, number][] = []): OsAbertaV => ({
  numero, cmaq, maquina: `MAQ ${cmaq}`, data: '17/12/2026', hora: '08:00', tarefa: 'CORRETIVA INTERNA', gravidade: 'LEVE 72HRS',
  obs: `CORRETIVA INTERNA M${cmaq}`, funcionario: 'X', valor: 100,
  itens: itens.map(([codigo, qtd]) => ({ codigo, qtd, produto: `P${codigo}`, func: 'FULANO' })),
});

let seq = 0;
export const ped = (p: Partial<PedidoV>): PedidoV => ({
  id: p.id ?? `p${++seq}`, tipo: 'consumo', dia: '2026-12-17', criadoEm: '2026-12-17T12:00:00.000Z', status: 'Aguardando',
  funcCod: 32, funcNome: 'JULIANO', codigo: 85397, produto: 'FILTRO', un: 'UN', qtd: 1, destino: '1001', obs: '', historico: [], ...p,
});
