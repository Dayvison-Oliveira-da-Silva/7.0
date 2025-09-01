// javascript/carrinho.js
// Carrinho com nomes via Firebase + quebra por "ch" +
// DESCONTO exclusivo (por item OU global) com input amigável (., ,) sem re-render a cada tecla

export function init(root) {
  // ====== CONFIG ======
  const MAX_DESC = 1.5;          // % máximo permitido
  const DESKTOP_CH = 34;         // ~caracteres por linha (desktop)
  const MOBILE_CH  = 26;         // ~caracteres por linha (mobile)

  // ====== KEYS LOCALSTORAGE ======
  const NOME_CACHE_KEY   = "carrinhoProposta_nomeCache";
  const DESC_MODE_KEY    = "carrinhoProposta_descMode";         // 'item' | 'global'
  const DESC_GLOBAL_KEY  = "carrinhoProposta_descGlobalPerc";   // número (0..MAX_DESC)

  // ------------------ BASE DO FIREBASE POR TIPO DE USUÁRIO ------------------
  const usuario = JSON.parse(localStorage.getItem("usuario_shelf") || "{}");
  let databaseBaseUrl = "https://estoque-distribuidora-default-rtdb.firebaseio.com/";
  if (usuario?.tipo === "grandes") {
    databaseBaseUrl = "https://estoque-distribuidora-grandes-default-rtdb.firebaseio.com/";
  } else if (usuario?.tipo === "especial") {
    databaseBaseUrl = "https://estoque-distribuidora-especial-default-rtdb.firebaseio.com/";
  }

  // ------------------ CACHE DE NOMES EM LOCALSTORAGE ------------------
  let nomeCache = {};
  try { nomeCache = JSON.parse(localStorage.getItem(NOME_CACHE_KEY)) || {}; } catch { nomeCache = {}; }
  const saveNomeCache = () => localStorage.setItem(NOME_CACHE_KEY, JSON.stringify(nomeCache));

  async function getNomeProdutoPorSKU(sku) {
    if (nomeCache[sku]) return nomeCache[sku];
    try {
      const res = await fetch(`${databaseBaseUrl}produtos/${encodeURIComponent(sku)}.json`);
      if (!res.ok) throw new Error("Produto não encontrado");
      const dados = await res.json();
      const nome = (dados && typeof dados.nome === "string" && dados.nome.trim())
        ? dados.nome.trim()
        : (dados?.descricao || dados?.titulo || null);
      nomeCache[sku] = nome ?? null;
      saveNomeCache();
      return nome;
    } catch {
      nomeCache[sku] = null;
      saveNomeCache();
      return null;
    }
  }

  // ------------------ UI DO CARRINHO ------------------
  root.classList.add("carrinhoProposta-host");
  root.innerHTML = `
    <main class="carrinhoProposta-main">
      <h1 class="carrinhoProposta-title">Carrinho</h1>
      <p class="carrinhoProposta-desc">Revise os itens e gere uma proposta ou pedido.</p>

      <section aria-labelledby="itens-carrinho">
        <h2 id="itens-carrinho" class="carrinhoProposta-section-title">Itens</h2>

        <!-- CONTROLES DE DESCONTO (modo exclusivo) -->
        <div id="carrinhoProposta-controls" style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin:6px 0 10px;">
          <span style="font-weight:600;color:#107058;">Desconto:</span>
          <label style="display:flex;align-items:center;gap:6px;">
            <input type="radio" name="carrinhoProposta-modo" value="item"> por item
          </label>
          <label style="display:flex;align-items:center;gap:6px;">
            <input type="radio" name="carrinhoProposta-modo" value="global"> todos os itens
          </label>
          <div id="carrinhoProposta-global-wrap" style="display:flex;align-items:center;gap:6px;">
            <input id="carrinhoProposta-desc-global" type="text" inputmode="decimal"
                   placeholder="0,0" maxlength="5"
                   style="width:80px;padding:6px 8px;border:1px solid #d4dde7;border-radius:7px;text-align:right;"
                   aria-label="Desconto global em porcentagem (máx ${MAX_DESC}%)"> %
            <small style="color:#5c6a67">máx ${MAX_DESC}%</small>
          </div>
        </div>

        <div id="carrinhoProposta-cart"></div>
      </section>

      <section aria-labelledby="dados-cliente">
        <h2 id="dados-cliente" class="carrinhoProposta-section-title">Dados do cliente</h2>
        <div class="carrinhoProposta-campos">
          <div>
            <label for="carrinhoProposta-nome">Nome do cliente</label>
            <input id="carrinhoProposta-nome" type="text" placeholder="Ex.: Dra. Sabrina">
          </div>
          <div>
            <label for="carrinhoProposta-tipo">Tipo de pessoa</label>
            <select id="carrinhoProposta-tipo">
              <option value="">Selecione</option>
              <option value="pf">Pessoa Física</option>
              <option value="pj">Pessoa Jurídica</option>
            </select>
          </div>
          <div>
            <label for="carrinhoProposta-cpfcnpj">CPF/CNPJ</label>
            <input id="carrinhoProposta-cpfcnpj" type="text" inputmode="numeric" placeholder="Somente números">
          </div>
        </div>

        <div class="carrinhoProposta-botoes">
          <button id="carrinhoProposta-btn-proposta" class="carrinhoProposta-btn">Gerar Proposta</button>
          <button id="carrinhoProposta-btn-pedido" class="carrinhoProposta-btn">Gerar Pedido</button>
        </div>
        <div id="carrinhoProposta-msg" class="carrinhoProposta-msg"></div>
      </section>
    </main>
  `;

  // ------------------ STORAGE & STATE ------------------
  const cartEl = root.querySelector('#carrinhoProposta-cart');

  function getCarrinho() {
    const arr = JSON.parse(localStorage.getItem('carrinhoProposta_itens')) || [];
    return Array.isArray(arr) ? arr : [];
  }
  function setCarrinho(arr) {
    localStorage.setItem('carrinhoProposta_itens', JSON.stringify(arr || []));
  }

  function getDescMode() {
    const m = localStorage.getItem(DESC_MODE_KEY);
    return (m === 'global' || m === 'item') ? m : 'item';
  }
  function setDescMode(m) {
    localStorage.setItem(DESC_MODE_KEY, (m === 'global') ? 'global' : 'item');
  }

  const clampPerc = (p) => Math.max(0, Math.min(MAX_DESC, Number(p) || 0));
  function getDescGlobalPerc() {
    const v = Number(localStorage.getItem(DESC_GLOBAL_KEY));
    return Number.isFinite(v) ? clampPerc(v) : 0;
  }
  function setDescGlobalPerc(v) {
    localStorage.setItem(DESC_GLOBAL_KEY, String(clampPerc(v)));
  }

  // ------------------ HELPERS ------------------
  const fmt = (v) => `R$ ${(Number(v) || 0).toFixed(2)}`;

  function applyNomeWidth() {
    const isMobile = window.matchMedia("(max-width: 980px)").matches;
    const ch = isMobile ? MOBILE_CH : DESKTOP_CH;
    root.querySelectorAll('.nome-produto-inner').forEach(span => {
      span.style.maxWidth = ch + "ch";
    });
  }

  const escapeHtml = (s) => String(s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");

  // normaliza entrada do usuário: aceita "," ou ".", remove lixo e múltiplos pontos
  function sanitizePercentText(str) {
    let s = String(str || "").trim().replace(',', '.');
    // apenas dígitos e pontos
    s = s.replace(/[^\d.]/g, '');
    // mantém só o primeiro ponto
    const i = s.indexOf('.');
    if (i !== -1) s = s.slice(0, i + 1) + s.slice(i + 1).replace(/\./g, '');
    return s;
  }
  // parse seguro para número
  function parsePercent(str) {
    const n = parseFloat(sanitizePercentText(str));
    return Number.isFinite(n) ? n : 0;
  }

  // ------------------ RENDER TABELA ------------------
  function renderCarrinho() {
    const itens = getCarrinho();
    const mode = getDescMode();
    const descGlobal = getDescGlobalPerc();

    // Atualiza UI dos controles de desconto (radios + input global)
    const radios = root.querySelectorAll('input[name="carrinhoProposta-modo"]');
    radios.forEach(r => { r.checked = (r.value === mode); });
    const wrapGlobal = root.querySelector('#carrinhoProposta-global-wrap');
    const inputGlobal = root.querySelector('#carrinhoProposta-desc-global');
    if (wrapGlobal && inputGlobal) {
      inputGlobal.value = String(descGlobal).replace('.', ',');
      wrapGlobal.style.opacity = (mode === 'global') ? '1' : '.55';
      inputGlobal.disabled = (mode !== 'global');
    }

    if (!itens.length) {
      cartEl.innerHTML = `<div class="carrinhoProposta-vazio">Seu carrinho está vazio :(</div>`;
      return;
    }

    const linhas = itens.map((item, idx) => {
      const preco = Number(item.preco) || 0;
      const qtd = Number(item.quantidade) || 0;

      const nomeCached = nomeCache[item.sku] ?? undefined;
      const nomeInicial = (nomeCached === null) ? "(sem nome)" : (nomeCached || "Carregando nome...");

      let descPercLinha = (mode === 'item') ? clampPerc(Number(item.descPerc) || 0) : getDescGlobalPerc();

      const subtotalBruto = preco * qtd;
      const descontoLinha = subtotalBruto * (descPercLinha / 100);
      const subtotal = subtotalBruto - descontoLinha;

      const descCell = (mode === 'item')
        ? `
          <input class="desc-item" data-idx="${idx}" type="text" inputmode="decimal"
                 placeholder="0,0" maxlength="5"
                 value="${String(clampPerc(Number(item.descPerc) || 0)).replace('.', ',')}"
                 style="width:68px; padding:6px 8px; border:1px solid #d4dde7; border-radius:7px; text-align:right;"
                 aria-label="Desconto do item em porcentagem (máx ${MAX_DESC}%)">
          <div style="font-size:11px;color:#5c6a67;margin-top:2px;">máx ${MAX_DESC}%</div>
        `
        : `<span>${getDescGlobalPerc().toFixed(1).replace('.', ',')}%</span>`;

      return `
        <tr>
          <td class="carrinhoProposta-td">${item.sku}</td>
          <td class="carrinhoProposta-td nome-produto" data-sku="${String(item.sku)}">
            <span class="nome-produto-inner"
                  style="display:inline-block; white-space:normal; word-break:break-word; hyphens:auto; line-height:1.25;">
              ${escapeHtml(nomeInicial)}
            </span>
          </td>
          <td class="carrinhoProposta-td" style="text-align:center">${qtd}</td>
          <td class="carrinhoProposta-td" style="text-align:right">${fmt(preco)}</td>
          <td class="carrinhoProposta-td" style="text-align:center">${descCell}</td>
          <td class="carrinhoProposta-td subtotal-cell" style="text-align:right">${fmt(subtotal)}</td>
          <td class="carrinhoProposta-td" style="text-align:right">
            <button class="remover-carrinho" data-idx="${idx}" style="background:#e74c3c;color:#fff;padding:4px 10px;border-radius:7px;border:none;cursor:pointer;">remover</button>
          </td>
        </tr>
      `;
    }).join('');

    // Totais (do bruto – sem empilhar descontos)
    const subtotalBrutoGeral = itens.reduce((acc, item) => acc + (Number(item.preco)||0) * (Number(item.quantidade)||0), 0);
    const descontoTotal = itens.reduce((acc, item) => {
      const base = (Number(item.preco)||0) * (Number(item.quantidade)||0);
      const perc = (getDescMode() === 'item')
        ? clampPerc(Number(item.descPerc) || 0)
        : getDescGlobalPerc();
      return acc + (base * (perc / 100));
    }, 0);
    const totalFinal = subtotalBrutoGeral - descontoTotal;

    cartEl.innerHTML = `
      <table class="carrinhoProposta-tabela">
        <thead>
          <tr>
            <th class="carrinhoProposta-th">SKU</th>
            <th class="carrinhoProposta-th" class="nomeproduto">Produto</th>
            <th class="carrinhoProposta-th">Qtd</th>
            <th class="carrinhoProposta-th">Preço (un)</th>
            <th class="carrinhoProposta-th">${getDescMode()==='item' ? 'Desc. (%)' : 'Desc. (%)'}</th>
            <th class="carrinhoProposta-th">Total</th>
            <th class="carrinhoProposta-th"></th>
          </tr>
        </thead>
        <tbody>
          ${linhas}
          <tr>
            <td class="carrinhoProposta-td" colspan="5" style="text-align:right;">Subtotal (bruto)</td>
            <td class="carrinhoProposta-td" style="text-align:right;">${fmt(subtotalBrutoGeral)}</td>
            <td class="carrinhoProposta-td"></td>
          </tr>
          <tr>
            <td class="carrinhoProposta-td" colspan="5" style="text-align:right;">
              Desconto ${getDescMode() === 'item' ? '(itens)' : `(global ${getDescGlobalPerc().toFixed(1).replace('.', ',')}%)`}
            </td>
            <td class="carrinhoProposta-td" style="text-align:right;">- ${fmt(descontoTotal)}</td>
            <td class="carrinhoProposta-td"></td>
          </tr>
          <tr>
            <td class="carrinhoProposta-td" colspan="5" style="text-align:right;font-weight:bold;">TOTAL</td>
            <td class="carrinhoProposta-td" style="font-weight:bold;text-align:right">${fmt(totalFinal)}</td>
            <td class="carrinhoProposta-td"></td>
          </tr>
        </tbody>
      </table>
    `;

    // Eventos: remover item
    cartEl.querySelectorAll('.remover-carrinho').forEach(btn => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.idx);
        const lista = getCarrinho();
        lista.splice(idx, 1);
        setCarrinho(lista);
        renderCarrinho();
      };
    });

    // Eventos: desconto por item (sem re-render a cada tecla)
    if (getDescMode() === 'item') {
      cartEl.querySelectorAll('.desc-item').forEach(inp => {
        // só saneia vírgula/ponto ao digitar
        inp.addEventListener('input', () => {
          const cur = sanitizePercentText(inp.value);
          inp.value = cur.replace('.', ','); // exibe com vírgula
        });

        // ao sair do campo: valida, limita, salva e re-render
        inp.addEventListener('blur', () => {
          const idx = Number(inp.dataset.idx);
          const lista = getCarrinho();
          let val = clampPerc(parsePercent(inp.value));
          // formata exibição com 1 casa e vírgula
          inp.value = val.toFixed(1).replace('.', ',');
          if (lista[idx]) {
            lista[idx].descPerc = val;
            setCarrinho(lista);
            renderCarrinho();
          }
        });
      });
    }

    // Ajusta largura por "ch" após inserir as linhas
    applyNomeWidth();

    // Hidrata nomes (puxa do Firebase)
    hidratarNomes(itens);
  }

  async function hidratarNomes(itens) {
    await Promise.all(itens.map(async (item) => {
      const nome = await getNomeProdutoPorSKU(item.sku);
      const seletor = (window.CSS && CSS.escape)
        ? `td.nome-produto[data-sku="${CSS.escape(String(item.sku))}"] .nome-produto-inner`
        : `td.nome-produto[data-sku="${String(item.sku).replace(/"/g, '\\"')}"] .nome-produto-inner`;
      const span = root.querySelector(seletor);
      if (span) {
        const texto = nome || "(sem nome)";
        span.textContent = texto;
        span.parentElement.title = texto;
      }
    }));
    applyNomeWidth();
  }

  // ------------------ CONTROLES DE DESCONTO (radios + input global) ------------------
  const radios = root.querySelectorAll('input[name="carrinhoProposta-modo"]');
  const inputGlobal = root.querySelector('#carrinhoProposta-desc-global');

  // normaliza estado salvo
  setDescMode(getDescMode());
  setDescGlobalPerc(getDescGlobalPerc());

  radios.forEach(r => {
    r.addEventListener('change', () => {
      setDescMode(r.value === 'global' ? 'global' : 'item');
      renderCarrinho();
    });
  });

  if (inputGlobal) {
    // sanitize durante digitação (sem re-render)
    inputGlobal.addEventListener('input', () => {
      const cur = sanitizePercentText(inputGlobal.value);
      inputGlobal.value = cur.replace('.', ',');
    });

    // valida/limita/salva ao sair do campo
    inputGlobal.addEventListener('blur', () => {
      let val = clampPerc(parsePercent(inputGlobal.value));
      inputGlobal.value = val.toFixed(1).replace('.', ',');
      setDescGlobalPerc(val);
      if (getDescMode() === 'global') renderCarrinho();
    });
  }

  // ------------------ FORMULÁRIO, BOTÕES E MENSAGENS ------------------
  const elNome = root.querySelector('#carrinhoProposta-nome');
  const elTipo = root.querySelector('#carrinhoProposta-tipo');
  const elDoc  = root.querySelector('#carrinhoProposta-cpfcnpj');
  const btnProp = root.querySelector('#carrinhoProposta-btn-proposta');
  const btnPed  = root.querySelector('#carrinhoProposta-btn-pedido');
  const msgEl   = root.querySelector('#carrinhoProposta-msg');

  const validarProposta = () => elNome && elNome.value.trim().length >= 2;
  function validarPedido() {
    let ok = validarProposta();
    ok = ok && elTipo && elTipo.value;
    ok = ok && elDoc && elDoc.value.replace(/\D/g, '').length >= 11;
    return ok;
  }
  function feedbackBotoes() {
    if (btnProp) btnProp.disabled = !validarProposta();
    if (btnPed)  btnPed.disabled  = !validarPedido();
  }
  function showMsg(texto, erro = false) {
    if (!msgEl) return;
    msgEl.innerHTML = texto;
    msgEl.className = 'carrinhoProposta-msg' + (erro ? ' carrinhoProposta-erro' : '');
    msgEl.style.display = 'flex';
    setTimeout(() => { msgEl.style.display = 'none'; }, 3000);
  }

  if (elNome) elNome.oninput = feedbackBotoes;
  if (elTipo) elTipo.onchange = feedbackBotoes;
  if (elDoc)  elDoc.oninput = feedbackBotoes;
  feedbackBotoes();

  if (btnProp) btnProp.onclick = () => {
    if (!validarProposta()) { showMsg("Informe ao menos o nome do cliente.", true); return; }
    showMsg("Proposta salva com sucesso! <b>Você pode transformar em pedido depois.</b>");
  };

  if (btnPed) btnPed.onclick = () => {
    if (!validarPedido()) {
      showMsg("Para pedido de venda preencha Nome, Tipo de Pessoa e CPF/CNPJ.", true); return;
    }
    showMsg("Pedido de venda gerado com sucesso! <b>Enviado para o sistema!</b>");
  };

  // ------------------ REAGIR A MUDANÇAS & RESIZE ------------------
  const onStorage = (e) => {
    if (e.key === "carrinhoProposta_itens" ||
        e.key === DESC_MODE_KEY ||
        e.key === DESC_GLOBAL_KEY) {
      renderCarrinho();
    }
  };
  window.addEventListener("storage", onStorage);

  const onResize = () => applyNomeWidth();
  window.addEventListener("resize", onResize);

  // ------------------ BOOT ------------------
  renderCarrinho();

  // ------------------ TEARDOWN ------------------
  return function teardown() {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("resize", onResize);
  };
}
