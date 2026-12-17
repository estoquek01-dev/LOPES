/** Gera um texto no formato do 2304 (sintético, para testes). */
export function txt2304(itens: [number, string, string, number, string][], total = itens.length) {
  const cab = ' PRODUTO   REFERENCIA      DESCRICAO                                    QT.EST.ATUAL   CONTAGEM     UN   LOCALIZACAO';
  const linhas = itens.map(([cod, ref, desc, qtd, un]) => {
    const q = qtd.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
    return `${String(cod).padStart(8)}   ${ref.padEnd(16)}${desc.padEnd(44)}${q.padStart(13)}   __________   ${un}`;
  });
  return ['TECNICON - AUXILIO AO INVENTARIO', cab, ...linhas, `TOTAL GERAL: ${total}`].join('\n');
}
