/* Páginas locais que imitam o Tecnicon (login + tela de OS) para testar a automação sem acesso ao sistema real. */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const USUARIO_TESTE = 'robo.k3';
export const SENHA_TESTE = 'segredo-teste-123';

/** modo 'ok': login entra; 'recusa': mostra erro e mantém o campo de senha. */
/** 'lento': o login nunca termina e não mostra erro visível (há um texto de erro escondido no HTML). */
export function paginaTecnicon(modo: 'ok' | 'recusa' | 'lento' = 'ok', opts: { semCampoMaquina?: boolean } = {}) {
  const maquina = opts.semCampoMaquina ? '' : '<label for="maq">Máquina</label><input id="maq" readonly>';
  const html = `<!doctype html><html><body>
<div id="login">
  <input id="usuario" name="usuario"><input type="password" id="senha">
  <button id="entrar" onclick="entrar()">Entrar</button>
  <div id="msg"></div>
  <div hidden>Usuário ou senha inválidos (texto escondido)</div>
</div>
<div id="pos" hidden><div id="emp" onclick="document.getElementById('loc').hidden=false">31 - K3 LOCADORA</div>
  <div id="loc" hidden onclick="document.getElementById('app').hidden=false">1 - ESTOQUE PARA LOCAÇÃO</div></div>
<div id="app" hidden>
  <span>PPCP</span><span>PCM</span><span>Controle de Manutenção</span>
  <span onclick="document.getElementById('os').hidden=false">Ordem de Serviço Manutenção de Máquina</span>
  <span>ERP</span><span>Materiais</span>
  <span onclick="document.getElementById('os').hidden=false">Consumo Interno</span>
  <div id="os" hidden>
    <button title="Incluir" onclick="document.getElementById('form').hidden=false">+</button>
    <div id="form" hidden>
      <label for="cmaq">Cód. Máquina</label><input id="cmaq" onchange="document.getElementById('maq') && (document.getElementById('maq').value='PLATAFORMA TESTE 16')">
      ${maquina}
      <label for="cr">Centro de Resultado</label><input id="cr" value="40">
      <label for="tar">Cód. Tarefa</label><input id="tar">
      <label for="func">Cód. Funcionário</label><input id="func">
      <label for="obs">Observação</label><input id="obs">
      <label for="grav">Gravidade</label><input id="grav">
      <label for="urg">Urgência</label><input id="urg">
      <label for="tend">Tendência</label><input id="tend">
      <label for="ciof">CIOF</label><input id="ciof" value="994">
      <label for="nos">Nº O.S.</label><input id="nos">
      <button title="Salvar" onclick="window.salvou=(window.salvou||0)+1;document.getElementById('nos').value='999'">✓</button>
      <button title="Fechar" onclick="if (confirm('Deseja salvar as alterações?')) { window.salvou=(window.salvou||0)+1 } if (confirm('Deseja atualizar o estoque?')) { window.estoque=(window.estoque||0)+1 } document.getElementById('form').hidden=true">X</button>
    </div>
  </div>
</div>
<script>
function entrar() {
  ${modo === 'ok'
    ? "document.getElementById('login').hidden = true; document.getElementById('pos').hidden = false;"
    : modo === 'lento' ? ''
    : "document.getElementById('msg').textContent = 'Usuário ou senha inválidos';"}
}
</script></body></html>`;
  const dir = mkdtempSync(path.join(tmpdir(), 'k3-local-'));
  const arq = path.join(dir, 'tecnicon.html');
  writeFileSync(arq, html);
  return `file://${arq}`;
}
