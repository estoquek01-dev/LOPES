'use client';
import { useEffect, useState } from 'react';
import { api, ApiErro } from './api';

type Tema = 'consumo' | 'dashboard';

/** Login + troca obrigatória de senha. As classes vêm do CSS de cada tema. */
export function LoginForm({ tema }: { tema: Tema }) {
  const [modo, setModo] = useState<'login' | 'trocar'>('login');
  const [msg, setMsg] = useState<{ t: string; erro?: boolean } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [login, setLogin] = useState('');
  const [senha, setSenha] = useState('');
  const [nova, setNova] = useState('');
  const [nova2, setNova2] = useState('');

  useEffect(() => {
    api<{ usuario: { trocarSenha: boolean } }>('/api/me', undefined, { semRedirecionar: true })
      .then((r) => { if (r.usuario.trocarSenha) setModo('trocar'); else location.href = destinoPadrao(tema); })
      .catch(() => {});
  }, [tema]);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true); setMsg({ t: 'Verificando…' });
    try {
      const r = await api<{ usuario: { trocarSenha: boolean } }>('/api/auth/login', { login, senha }, { semRedirecionar: true });
      if (r.usuario.trocarSenha) { setModo('trocar'); setMsg({ t: 'Primeiro acesso: crie uma nova senha.' }); }
      else location.href = destinoPadrao(tema);
    } catch (x) { setMsg({ t: x instanceof ApiErro ? x.message : 'Erro ao entrar.', erro: true }); }
    setOcupado(false);
  }

  async function trocar(e: React.FormEvent) {
    e.preventDefault();
    if (nova !== nova2) { setMsg({ t: 'As senhas novas não são iguais.', erro: true }); return; }
    setOcupado(true);
    try {
      await api('/api/auth/trocar-senha', { atual: senha, nova }, { semRedirecionar: true });
      location.href = destinoPadrao(tema);
    } catch (x) { setMsg({ t: x instanceof ApiErro ? x.message : 'Erro ao trocar a senha.', erro: true }); }
    setOcupado(false);
  }

  const erroCls = tema === 'consumo' ? undefined : 'k3-erro';
  const Msg = () => msg ? (tema === 'consumo'
    ? <div className="hint">{msg.erro ? <span style={{ color: 'var(--bad)' }}>{msg.t}</span> : msg.t}</div>
    : <p className={msg.erro ? erroCls : 'k3-sub'} role={msg.erro ? 'alert' : undefined}>{msg.t}</p>) : (tema === 'consumo' ? <div className="hint" /> : null);

  if (tema === 'consumo') {
    return (
      <div className="login-w">
        {modo === 'login' ? (
          <form className="login" onSubmit={entrar} autoComplete="off">
            <img src="/img/logo-k3.png" alt="K3 Locações" />
            <h2>Consumo de Peças</h2>
            <p className="sub" style={{ margin: 0 }}>Entre com seu usuário e senha.</p>
            <div className="f">
              <label className="l">Usuário<input className="i" value={login} onChange={(e) => setLogin(e.target.value)} autoCapitalize="none" spellCheck={false} placeholder="nome.sobrenome" required /></label>
              <label className="l">Senha<input className="i" type="password" value={senha} onChange={(e) => setSenha(e.target.value)} required /></label>
              <Msg />
              <button className="btn p lg" type="submit" disabled={ocupado}>Entrar</button>
            </div>
          </form>
        ) : (
          <form className="login" onSubmit={trocar} autoComplete="off">
            <img src="/img/logo-k3.png" alt="K3 Locações" />
            <h2>Trocar senha</h2>
            <p className="sub" style={{ margin: 0 }}>Crie uma senha nova com pelo menos 8 caracteres.</p>
            <div className="f">
              <label className="l">Senha atual<input className="i" type="password" value={senha} onChange={(e) => setSenha(e.target.value)} required /></label>
              <label className="l">Nova senha<input className="i" type="password" value={nova} onChange={(e) => setNova(e.target.value)} minLength={8} required /></label>
              <label className="l">Repita a nova senha<input className="i" type="password" value={nova2} onChange={(e) => setNova2(e.target.value)} minLength={8} required /></label>
              <Msg />
              <button className="btn p lg" type="submit" disabled={ocupado}>Salvar e entrar</button>
            </div>
          </form>
        )}
      </div>
    );
  }
  return (
    <div className="k3-wrap">
      <section className="k3-login">
        {modo === 'login' ? (
          <form className="k3-login-card" onSubmit={entrar} autoComplete="off">
            <img src="/img/logo-k3-branco.png" alt="K3 Aluguel de Equipamentos" style={{ width: 150 }} />
            <h2>Dashboard Comercial</h2>
            <p className="k3-sub">Entre com seu usuário e senha.</p>
            <label>Usuário<input className="k3-input" value={login} onChange={(e) => setLogin(e.target.value)} autoCapitalize="none" spellCheck={false} placeholder="nome.sobrenome" required /></label>
            <label>Senha<input className="k3-input" type="password" value={senha} onChange={(e) => setSenha(e.target.value)} required /></label>
            <Msg />
            <button className="k3-btn k3-btn-primary" type="submit" disabled={ocupado}>Entrar</button>
          </form>
        ) : (
          <form className="k3-login-card" onSubmit={trocar} autoComplete="off">
            <h2>Trocar senha</h2>
            <p className="k3-sub">Crie uma senha nova com pelo menos 8 caracteres.</p>
            <label>Senha atual<input className="k3-input" type="password" value={senha} onChange={(e) => setSenha(e.target.value)} required /></label>
            <label>Nova senha<input className="k3-input" type="password" value={nova} onChange={(e) => setNova(e.target.value)} minLength={8} required /></label>
            <label>Repita a nova senha<input className="k3-input" type="password" value={nova2} onChange={(e) => setNova2(e.target.value)} minLength={8} required /></label>
            <Msg />
            <button className="k3-btn k3-btn-primary" type="submit" disabled={ocupado}>Salvar e entrar</button>
          </form>
        )}
      </section>
    </div>
  );
}

function destinoPadrao(tema: Tema) {
  return tema === 'dashboard' ? '/dashboard' : '/';
}
