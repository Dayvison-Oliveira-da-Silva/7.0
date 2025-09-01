// javascript/propostas.js
const PROPOSTAS_DB =
  "https://proposta-shelf-distribuidora-default-rtdb.firebaseio.com";

function onlyDigits(s = "") {
  return String(s).replace(/\D/g, "");
}
function fmtBRL(n) {
  const v = Number(n) || 0;
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
function fmtDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("pt-BR");
}
function badge(status) {
  const s = String(status || "").toLowerCase();
  const base =
    "display:inline-block;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:600;";
  if (s === "rascunho") return `${base}background:#f3f4f6;color:#374151;border:1px solid #e5e7eb;`;
  if (s === "enviado")  return `${base}background:#dbeafe;color:#1d4ed8;border:1px solid #bfdbfe;`;
  if (s === "aprovado") return `${base}background:#d1fae5;color:#065f46;border:1px solid #a7f3d0;`;
  if (s === "reprovado")return `${base}background:#fee2e2;color:#991b1b;border:1px solid #fecaca;`;
  return `${base}background:#eef2ff;color:#3730a3;border:1px solid #e0e7ff;`;
}

function readLoggedUser() {
  try {
    const raw = localStorage.getItem("usuario_shelf") || "{}";
    const u = JSON.parse(raw);
    // Em seu index, você testa `usuario.cpf` para redirecionar (abertura.html).
    // Vamos aceitar vários formatos para garantir:
    const cpfKey = onlyDigits(u.cpf || u.cpfKey || u.cpfCnpj || u.cpf_cnpj || "");
    const id = Number.isFinite(Number(u.id)) ? Number(u.id) : null;
    const nome = u.usuario || u.nome || "Vendedor";
    return { cpfKey: cpfKey || null, id, nome };
  } catch {
    return { cpfKey: null, id: null, nome: "Vendedor" };
  }
}

function buildFilterUrl({ cpfKey, id }) {
  const base = `${PROPOSTAS_DB}/.json`;
  if (cpfKey) {
    // Strings precisam de aspas na query do RTDB REST
    const orderBy = encodeURIComponent('"vendedor/cpfKey"');
    const equalTo = encodeURIComponent(`"${cpfKey}"`);
    return `${base}?orderBy=${orderBy}&equalTo=${equalTo}`;
  }
  if (typeof id === "number" && Number.isFinite(id)) {
    const orderBy = encodeURIComponent('"vendedor/id"');
    const equalTo = encodeURIComponent(String(id)); // número não usa aspas
    return `${base}?orderBy=${orderBy}&equalTo=${equalTo}`;
  }
  return base; // fallback (evite em produção se houver muito dado)
}

async function fetchJSON(url) {
  const res = await fetch(url);
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}: ${txt}`);
  }
  return res.json();
}

function mountRow(p) {
  const c = p?.clienteSnapshot || {};
  const total = p?.totais?.total ?? 0;
  const qtd = Array.isArray(p?.itens) ? p.itens.length : 0;

  const linha = document.createElement("div");
  linha.style.display = "grid";
  linha.style.gridTemplateColumns = "3fr 2fr 2fr 2fr 1fr";
  linha.style.gap = "8px";
  linha.style.padding = "10px 12px";
  linha.style.borderTop = "1px solid #e0e4e7";
  linha.style.alignItems = "center";

  const colCliente = document.createElement("div");
  const nm = document.createElement("div");
  nm.textContent = c?.nome || "—";
  nm.style.fontWeight = "600";
  nm.style.color = "#111827";
  const em = document.createElement("div");
  em.textContent = c?.email || "";
  em.style.fontSize = "12px";
  em.style.color = "#6b7280";
  colCliente.appendChild(nm);
  colCliente.appendChild(em);

  const colCpf = document.createElement("div");
  colCpf.textContent = c?.cpfCnpj || "—";
  colCpf.style.color = "#374151";

  const colData = document.createElement("div");
  colData.textContent = fmtDate(p?.createdAt);

  const colTotal = document.createElement("div");
  colTotal.textContent = fmtBRL(total);
  colTotal.style.fontWeight = "700";
  colTotal.style.color = "#111827";

  const colItens = document.createElement("div");
  colItens.textContent = String(qtd);
  colItens.style.textAlign = "right";

  // status ao lado do nome
  const st = document.createElement("span");
  st.setAttribute("style", badge(p?.status));
  st.textContent = p?.status || "—";
  st.style.marginLeft = "6px";
  nm.appendChild(st);

  linha.appendChild(colCliente);
  linha.appendChild(colCpf);
  linha.appendChild(colData);
  linha.appendChild(colTotal);
  linha.appendChild(colItens);

  return linha;
}

export function init(rootMainEl) {
  // pega elementos inseridos pelo propostas.html
  const buscaEl  = document.getElementById("pp-busca");
  const statusEl = document.getElementById("pp-status");
  const corpoEl  = document.getElementById("pp-corpo");
  const vazioEl  = document.getElementById("pp-vazio");
  const erroEl   = document.getElementById("pp-erro");

  const user = readLoggedUser();
  let baseData = [];

  async function load() {
    try {
      erroEl.style.display = "none";
      vazioEl.style.display = "none";
      corpoEl.innerHTML = '<div style="padding:14px;color:#6b7280;">Carregando…</div>';

      const url = buildFilterUrl({ cpfKey: user.cpfKey, id: user.id });
      const data = await fetchJSON(url);

      baseData = Object.entries(data || {}).map(([key, v]) => ({ key, ...v }))
        .sort((a, b) => {
          const da = new Date(a.createdAt).getTime() || 0;
          const db = new Date(b.createdAt).getTime() || 0;
          return db - da;
        });

      render();
    } catch (e) {
      corpoEl.innerHTML = "";
      erroEl.textContent = e?.message || "Falha ao carregar propostas.";
      erroEl.style.display = "block";
    }
  }

  function render() {
    const term = (buscaEl.value || "").trim().toLowerCase();
    const st = (statusEl.value || "todos").toLowerCase();

    const view = baseData.filter((p) => {
      const okStatus = st === "todos" || String(p.status || "").toLowerCase() === st;
      if (!okStatus) return false;
      if (!term) return true;
      const c = p?.clienteSnapshot || {};
      const blob = [
        c?.nome, c?.cpfCnpj, c?.email,
        p?.vendedor?.nome, p?.vendedor?.cpfKey
      ].filter(Boolean).join(" ").toLowerCase();
      return blob.includes(term);
    });

    corpoEl.innerHTML = "";
    if (view.length === 0) {
      vazioEl.style.display = "block";
      return;
    }
    vazioEl.style.display = "none";
    view.forEach((p) => corpoEl.appendChild(mountRow(p)));
  }

  // listeners
  buscaEl.addEventListener("input", render);
  statusEl.addEventListener("change", render);

  // carrega ao entrar na página
  load();

  // opcional: função de limpeza se o SPA trocar de rota
  return () => {
    buscaEl.removeEventListener("input", render);
    statusEl.removeEventListener("change", render);
    // nada assíncrono pendente aqui
  };
}
