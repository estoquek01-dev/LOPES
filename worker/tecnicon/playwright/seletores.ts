/* Textos e seletores das telas do Tecnicon (SPEC §7.3/§7.4).
   ATENÇÃO: escritos a partir da descrição do SPEC, sem acesso às telas reais. Cada item marcado
   "A VALIDAR" precisa ser conferido no Tecnicon (com o usuário de integração) antes de ligar
   TECNICON_ALLOW_WRITES=true. Mantenha tudo aqui para que o ajuste seja num lugar só.
   Alternativas de motores diferentes (css/text) são separadas por " || " (ver `alvo` em ./campos.ts). */

export const EMPRESA = '31';          // 31 – K3 LOCADORA
export const LOCAL_LOGIN = '1';       // local 1 serve só para entrar

export const LOGIN = {
  usuario: 'input[name="usuario"], input#usuario',        // A VALIDAR
  senha: 'input[type="password"]',
  entrar: 'text=Entrar',
  empresa: 'text=31 - K3 LOCADORA',                      // A VALIDAR
  local: 'text=1 - ESTOQUE PARA LOCAÇÃO',                // A VALIDAR
  erro: 'text=/inv[aá]lid|incorret|negad|bloquead/i',     // A VALIDAR: mensagem de login recusado
  sessaoExpirada: 'text=Sessão Expirada',
};

export const MENU = {
  osManutencao: ['PPCP', 'PCM', 'Controle de Manutenção', 'Ordem de Serviço Manutenção de Máquina'],
  consumoInterno: ['ERP', 'Materiais', 'Consumo Interno', 'Consumo Interno'],
  mySystem: 'My System',
};

/** Rótulos dos campos (o adapter acha o input pelo rótulo). A VALIDAR */
export const CAMPOS = {
  codMaquina: 'Cód. Máquina',
  cr: 'Centro de Resultado',
  codTarefa: 'Cód. Tarefa',
  codFuncionario: 'Cód. Funcionário',
  observacao: 'Observação',
  gravidade: 'Gravidade',
  urgencia: 'Urgência',
  tendencia: 'Tendência',
  numeroOS: 'Nº O.S.',
  codProduto: 'Cód. Produto',
  quantidade: 'Quantidade',
  local: 'Local',
  dataConsumo: 'Data Consumo',
  ciof: 'CIOF',
  status: 'Status',
};

export const BOTOES = {
  incluir: '[title="Incluir"] || text="+"',     // A VALIDAR
  salvar: '[title="Salvar"] || text="✓"',       // A VALIDAR
  fechar: '[title="Fechar"] || text="X"',       // A VALIDAR: remover o fallback text="X" depois da sondagem
  opcoes: 'text=Opções',
  produtos: 'text=Produtos',
  acoes: 'text=Ações',
  verCustos: 'text=Ver Custos',
  fechamentoOS: 'text=Fechamento da OS Manutenção',
  itensConsumo: 'text=Itens Consumo',
  imprimir: '[title="Imprimir"]',           // A VALIDAR
  visualizar: 'text=Visualizar',
  consultar: 'text=Consultar',
};

export const RELATORIO = { host: '#mmRelatorio', tipoTexto: 'Texto' };
