import { escapeHTML } from "../utils/format.js";
import { icon } from "../utils/icons.js";

export function authScreen({ setup, error = "" }) {
  const title = setup ? "Configure sua conta" : "Acesse sua conta";
  const description = setup
    ? "Crie o primeiro usuário administrador deste dispositivo."
    : "Entre para continuar no sistema.";

  return `
    <main class="auth-screen">
      <section class="auth-card" aria-labelledby="auth-title">
        <div class="auth-brand">
          <span class="brand-mark">SA</span>
          <span class="brand-copy"><strong>SYSTEM SA</strong><span>GESTÃO COMERCIAL</span></span>
        </div>
        <h1 id="auth-title">${title}</h1>
        <p class="auth-intro">${description}</p>
        <form class="form-stack" id="auth-form">
          ${setup ? `
            <div class="field"><label for="auth-name">Nome</label><input id="auth-name" name="name" autocomplete="name" required maxlength="80" /></div>
          ` : ""}
          <div class="field"><label for="auth-email">E-mail</label><input id="auth-email" name="email" type="email" autocomplete="username" required maxlength="160" /></div>
          <div class="field"><label for="auth-password">Senha</label><input id="auth-password" name="password" type="password" autocomplete="${setup ? "new-password" : "current-password"}" required minlength="${setup ? "10" : "1"}" maxlength="128" />${setup ? '<span class="field-hint">Use pelo menos 10 caracteres. A senha é protegida antes de ser salva neste navegador.</span>' : ""}</div>
          ${setup ? '<div class="field"><label for="auth-confirm">Confirme a senha</label><input id="auth-confirm" name="confirm" type="password" autocomplete="new-password" required minlength="10" maxlength="128" /></div>' : ""}
          <p class="error-message" id="auth-error" role="alert">${escapeHTML(error)}</p>
          <button class="button button-primary button-block" type="submit">${icon(setup ? "shield" : "check", 18)}${setup ? "Criar administrador" : "Entrar"}</button>
        </form>
        <p class="auth-warning">${setup ? "Esta conta é local deste navegador e dispositivo. Crie uma senha exclusiva; não há conta de demonstração." : "A autenticação desta versão é local. Use somente para avaliação; ainda não há servidor nem controle de acesso remoto."}</p>
      </section>
    </main>
  `;
}
