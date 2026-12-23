/* Trampaki - servidor em arquivo unico para subir no GitHub/Render pelo celular.
   Suba ESTE arquivo (server.js) e o package.json na raiz do repositorio - nao suba zip. */
'use strict';
/*
 * Trampaki — servidor próprio (Node.js, sem dependências externas).
 *
 * Fluxo do negócio:
 *  - Trabalhador se cadastra -> fica "pending" até o dono aprovar.
 *  - Cliente cria pedido -> vai só para o painel do dono.
 *  - Dono escolhe o trabalhador, define valor total e comissão (padrão 20%).
 *  - Cliente paga via Pix direto ao dono; dono repassa ao trabalhador.
 *  - Telefones e comissão só aparecem nas rotas do dono (token).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
'use strict';
// Gera Pix Copia e Cola (BR Code / EMV) estático com valor, sem biblioteca externa.

function field(id, value) {
  const len = String(value.length).padStart(2, '0');
  return id + len + value;
}

function crc16(payload) {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function normalize(text, max) {
  return String(text || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim().slice(0, max) || 'TRAMPAKI';
}

// amount: número em reais (ex.: 200 ou 199.9). Retorna a string copia-e-cola ou null.
function pixPayload({ pixKey, pixName, pixCity, amount, txid }) {
  if (!pixKey) return null;
  const merchantAccount = field('00', 'br.gov.bcb.pix') + field('01', String(pixKey).trim());
  const additionalData = field('05', normalize(txid || 'TRAMPAKI', 25).replace(/ /g, '') || 'TRAMPAKI');
  let payload =
    field('00', '01') +
    field('26', merchantAccount) +
    field('52', '0000') +
    field('53', '986') +
    (amount > 0 ? field('54', Number(amount).toFixed(2)) : '') +
    field('58', 'BR') +
    field('59', normalize(pixName, 25)) +
    field('60', normalize(pixCity, 15)) +
    field('62', additionalData) +
    '6304';
  return payload + crc16(payload);
}



'use strict';

const DB_PATH = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(__dirname, 'data', 'db.json');

const DEFAULT_DB = {
  settings: {
    ownerName: 'Jonathan David',
    whatsapp: '',
    city: '',
    commissionPercent: 20,
    pixKey: '',
    pixName: '',
    pixCity: ''
  },
  workers: [],
  requests: []
};

function load() {
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const data = JSON.parse(raw);
    return {
      settings: { ...DEFAULT_DB.settings, ...(data.settings || {}) },
      workers: Array.isArray(data.workers) ? data.workers : [],
      requests: Array.isArray(data.requests) ? data.requests : []
    };
  } catch {
    return structuredClone(DEFAULT_DB);
  }
}

let db = load();


function save() {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const tmp = DB_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_PATH);
}

function nextId(prefix) {
  return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}


const INDEX_HTML = "<!DOCTYPE html>\n<html lang=\"pt-BR\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<title>Trampaki \u2014 Trampo aqui, perto de voc\u00ea.</title>\n<style>\n  :root{--laranja:#f97316;--amarelo:#facc15;--grafite:#1f2937;--fundo:#111827}\n  *{box-sizing:border-box} body{margin:0;font-family:system-ui,Arial,sans-serif;background:var(--fundo);color:#fff}\n  header{background:var(--grafite);padding:20px 16px 12px;border-bottom:8px repeating-linear-gradient(45deg,var(--amarelo) 0 16px,#111 16px 32px)}\n  h1{margin:0;font-size:34px;letter-spacing:1px} h1 span{color:var(--amarelo)}\n  .slogan{color:#e5e7eb;margin:4px 0 0}\n  nav{display:flex;gap:8px;padding:12px 16px;flex-wrap:wrap}\n  nav button{flex:1;padding:12px;border:0;border-radius:10px;font-weight:700;background:#374151;color:#fff;cursor:pointer}\n  nav button.ativo{background:var(--laranja)}\n  main{padding:0 16px 32px;max-width:640px;margin:auto}\n  .card{background:#1f2937;border-radius:14px;padding:16px;margin:12px 0}\n  label{display:block;margin:10px 0 4px;font-size:14px;color:#d1d5db}\n  input,select,textarea{width:100%;padding:12px;border-radius:10px;border:1px solid #4b5563;background:#111827;color:#fff}\n  .btn{width:100%;padding:14px;margin-top:14px;border:0;border-radius:10px;background:var(--amarelo);color:#111;font-weight:800;cursor:pointer}\n  .btn2{background:var(--laranja);color:#fff}\n  .msg{margin-top:10px;color:#86efac;white-space:pre-wrap;word-break:break-all}\n  .item{border-top:1px solid #374151;padding:10px 0;font-size:14px}\n  .oculto{display:none}\n</style>\n</head>\n<body>\n<header>\n  <h1>TRAM<span>PAKI</span></h1>\n  <p class=\"slogan\">Precisou de um profissional? Trampo aqui, perto de voc\u00ea.</p>\n</header>\n<nav>\n  <button id=\"tab-cliente\" class=\"ativo\" onclick=\"aba('cliente')\">Pedir servi\u00e7o</button>\n  <button id=\"tab-trabalhador\" onclick=\"aba('trabalhador')\">Trabalhar</button>\n  <button id=\"tab-dono\" onclick=\"aba('dono')\">Meu painel</button>\n</nav>\n<main>\n  <section id=\"sec-cliente\">\n    <div class=\"card\">\n      <h2>Pedir um servi\u00e7o</h2>\n      <label>Seu nome</label><input id=\"c-nome\">\n      <label>Seu WhatsApp</label><input id=\"c-fone\" inputmode=\"tel\" placeholder=\"21999999999\">\n      <label>Servi\u00e7o</label>\n      <select id=\"c-servico\"><option>Pedreiro</option><option>Eletricista</option><option>Encanador</option><option>Pintor</option><option>Diarista</option><option>Outro</option></select>\n      <label>Descreva o servi\u00e7o</label><textarea id=\"c-desc\" rows=\"3\"></textarea>\n      <label>Bairro</label><input id=\"c-bairro\">\n      <button class=\"btn\" onclick=\"pedir()\">Enviar pedido</button>\n      <p class=\"msg\" id=\"c-msg\"></p>\n      <p style=\"color:#d1d5db;font-size:14px\">O pagamento \u00e9 via Pix direto para o Trampaki, com tudo organizado. A gente cuida do profissional.</p>\n    </div>\n    <div class=\"card\"><h2>Profissionais aprovados</h2><div id=\"lista-trabalhadores\">Carregando\u2026</div></div>\n  </section>\n\n  <section id=\"sec-trabalhador\" class=\"oculto\">\n    <div class=\"card\">\n      <h2>Trabalhar no Trampaki</h2>\n      <label>Seu nome</label><input id=\"t-nome\">\n      <label>Seu servi\u00e7o</label>\n      <select id=\"t-servico\"><option>Pedreiro</option><option>Eletricista</option><option>Encanador</option><option>Pintor</option><option>Diarista</option><option>Outro</option></select>\n      <label>Seu WhatsApp</label><input id=\"t-fone\" inputmode=\"tel\">\n      <label>Bairro</label><input id=\"t-bairro\">\n      <label>Cidade</label><input id=\"t-cidade\">\n      <label>Sua chave Pix (para receber o repasse)</label><input id=\"t-pix\">\n      <button class=\"btn\" onclick=\"cadastrar()\">Cadastrar</button>\n      <p class=\"msg\" id=\"t-msg\"></p>\n    </div>\n  </section>\n\n  <section id=\"sec-dono\" class=\"oculto\">\n    <div class=\"card\">\n      <h2>Painel do dono</h2>\n      <label>Senha do dono</label><input id=\"d-token\" type=\"password\">\n      <button class=\"btn\" onclick=\"entrarDono()\">Entrar</button>\n      <p class=\"msg\" id=\"d-msg\"></p>\n      <div id=\"d-resumo\"></div>\n    </div>\n    <div class=\"card oculto\" id=\"d-config\">\n      <h2>Seu neg\u00f3cio</h2>\n      <label>Seu WhatsApp</label><input id=\"s-fone\">\n      <label>Cidade atendida</label><input id=\"s-cidade\">\n      <label>Comiss\u00e3o (%)</label><input id=\"s-comissao\" type=\"number\">\n      <label>Sua chave Pix</label><input id=\"s-pix\">\n      <label>Nome do recebedor Pix</label><input id=\"s-pixnome\">\n      <button class=\"btn btn2\" onclick=\"salvarConfig()\">Salvar</button>\n    </div>\n    <div class=\"card oculto\" id=\"d-trabalhadores\"><h2>Trabalhadores</h2><div id=\"d-lista-trabalhadores\"></div></div>\n    <div class=\"card oculto\" id=\"d-pedidos\"><h2>Pedidos</h2><div id=\"d-lista-pedidos\"></div></div>\n  </section>\n</main>\n<script>\nconst $=id=>document.getElementById(id);\nfunction aba(n){['cliente','trabalhador','dono'].forEach(x=>{$('sec-'+x).classList.toggle('oculto',x!==n);$('tab-'+x).classList.toggle('ativo',x===n);});}\nconst params=new URLSearchParams(location.search);\nif(params.get('para')==='trabalhador')aba('trabalhador');\nif(params.get('para')==='cliente')aba('cliente');\nasync function api(path,opts={}){const r=await fetch(path,{headers:{'Content-Type':'application/json',...(opts.headers||{})},...opts});return{status:r.status,data:await r.json().catch(()=>({}))};}\nasync function pedir(){const{data}=await api('/api/requests',{method:'POST',body:JSON.stringify({clientName:$('c-nome').value,phone:$('c-fone').value,service:$('c-servico').value,description:$('c-desc').value,neighborhood:$('c-bairro').value})});$('c-msg').textContent=data.message||data.error||'';}\nasync function cadastrar(){const{data}=await api('/api/workers',{method:'POST',body:JSON.stringify({name:$('t-nome').value,service:$('t-servico').value,phone:$('t-fone').value,neighborhood:$('t-bairro').value,city:$('t-cidade').value,pixKey:$('t-pix').value})});$('t-msg').textContent=data.message||data.error||'';}\nasync function carregarTrabalhadores(){const{data}=await api('/api/workers');$('lista-trabalhadores').innerHTML=data.workers&&data.workers.length?data.workers.map(w=>`<div class=\"item\"><b>${w.name}</b> \u2014 ${w.service}<br>${w.neighborhood||''} ${w.city||''}</div>`).join(''):'Ainda n\u00e3o h\u00e1 profissionais aprovados.';}\ncarregarTrabalhadores();\nlet token='';\nfunction dono(path,opts={}){return api(path,{...opts,headers:{'x-owner-token':token}});}\nasync function entrarDono(){token=$('d-token').value;const{status,data}=await dono('/api/owner/summary');if(status!==200){$('d-msg').textContent=data.error||'Senha inv\u00e1lida.';return;}$('d-msg').textContent='Bem-vindo!';$('d-resumo').innerHTML=`<div class=\"item\">Trabalhadores pendentes: <b>${data.workersPending}</b> \u00b7 aprovados: <b>${data.workersApproved}</b><br>Pedidos novos: <b>${data.requestsNew}</b><br>Recebido no seu Pix: <b>R$ ${data.received.toFixed(2)}</b><br>Comiss\u00f5es ganhas: <b>R$ ${data.commissionsEarned.toFixed(2)}</b><br>A repassar: <b>R$ ${data.toTransfer.toFixed(2)}</b></div>`;['d-config','d-trabalhadores','d-pedidos'].forEach(id=>$(id).classList.remove('oculto'));const cfg=await dono('/api/owner/settings');const s=cfg.data.settings;$('s-fone').value=s.whatsapp;$('s-cidade').value=s.city;$('s-comissao').value=s.commissionPercent;$('s-pix').value=s.pixKey;$('s-pixnome').value=s.pixName;listarDono();}\nasync function salvarConfig(){const{data}=await dono('/api/owner/settings',{method:'PUT',body:JSON.stringify({whatsapp:$('s-fone').value,city:$('s-cidade').value,commissionPercent:Number($('s-comissao').value),pixKey:$('s-pix').value,pixName:$('s-pixnome').value})});$('d-msg').textContent=data.ok?'Configura\u00e7\u00f5es salvas!':(data.error||'Erro ao salvar.');}\nasync function listarDono(){const w=await dono('/api/owner/workers');$('d-lista-trabalhadores').innerHTML=w.data.workers.map(x=>`<div class=\"item\"><b>${x.name}</b> \u2014 ${x.service} (${x.status})<br>WhatsApp: ${x.phone} \u00b7 Pix: ${x.pixKey||'-'}<br><button onclick=\"aprovar('${x.id}','approved')\">Aprovar</button> <button onclick=\"aprovar('${x.id}','rejected')\">Recusar</button></div>`).join('')||'Nenhum cadastro ainda.';const r=await dono('/api/owner/requests');$('d-lista-pedidos').innerHTML=r.data.requests.map(x=>`<div class=\"item\"><b>${x.service}</b> \u2014 ${x.clientName} (${x.phone})<br>${x.description||''}<br>Status: ${x.status} \u00b7 Pagamento: ${x.paymentStatus}<br>Valor: R$ ${(x.totalValue||0).toFixed(2)} \u00b7 Sua comiss\u00e3o: R$ ${x.commissionValue.toFixed(2)} \u00b7 Repasse: R$ ${x.workerValue.toFixed(2)}<br><button onclick=\"valorPedido('${x.id}')\">Definir valor</button> <button onclick=\"cobrarPix('${x.id}')\">Gerar Pix</button> <button onclick=\"pagamento('${x.id}','paid')\">Cliente pagou</button> <button onclick=\"pagamento('${x.id}','transferred')\">J\u00e1 repassei</button></div>`).join('')||'Nenhum pedido ainda.';}\nasync function aprovar(id,status){await dono('/api/owner/workers/'+id,{method:'PATCH',body:JSON.stringify({status})});entrarDono();}\nasync function valorPedido(id){const v=prompt('Valor total do servi\u00e7o (R$):');if(!v)return;await dono('/api/owner/requests/'+id,{method:'PATCH',body:JSON.stringify({totalValue:Number(v.replace(',','.')),status:'assigned'})});entrarDono();}\nasync function cobrarPix(id){const{data}=await dono('/api/owner/requests/'+id+'/pix');$('d-msg').textContent=data.copiaECola?('Pix Copia e Cola (R$ '+data.amount.toFixed(2)+'):\\n'+data.copiaECola):(data.error||'Erro.');}\nasync function pagamento(id,paymentStatus){await dono('/api/owner/requests/'+id,{method:'PATCH',body:JSON.stringify({paymentStatus})});entrarDono();}\n</script>\n</body>\n</html>\n";

const PORT = Number(process.env.PORT || 3000);
const OWNER_TOKEN = process.env.OWNER_TOKEN || '';


if (!OWNER_TOKEN) {
  console.warn('[Trampaki] AVISO: OWNER_TOKEN não definido. Defina no .env antes de publicar.');
}

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json' };

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 1e6) req.destroy(); });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); } catch { resolve({}); }
    });
  });
}

function isOwner(req) {
  return OWNER_TOKEN && req.headers['x-owner-token'] === OWNER_TOKEN;
}

function cleanPhone(v) { return String(v || '').replace(/\D/g, ''); }
function money(v) { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null; }

// Visão pública do trabalhador: sem telefone, sem chave Pix.
function publicWorker(w) {
  return { id: w.id, name: w.name, service: w.service, neighborhood: w.neighborhood, city: w.city, description: w.description || '' };
}

function enrichRequest(r) {
  const total = r.totalValue || 0;
  const pct = r.commissionPercent ?? db.settings.commissionPercent;
  const commission = Math.round(total * pct) / 100;
  return { ...r, commissionValue: commission, workerValue: Math.round((total - commission) * 100) / 100 };
}

async function api(req, res, url) {
  const p = url.pathname;
  const method = req.method;

  if (p === '/api/health' && method === 'GET') {
    return sendJson(res, 200, { ok: true, app: 'Trampaki', time: new Date().toISOString() });
  }

  // Configurações públicas (cidade atendida e dados do Pix do dono p/ o cliente pagar)
  if (p === '/api/settings/public' && method === 'GET') {
    const s = db.settings;
    return sendJson(res, 200, { city: s.city, pixKey: s.pixKey, pixName: s.pixName });
  }

  // Trabalhadores aprovados (vitrine pública)
  if (p === '/api/workers' && method === 'GET') {
    return sendJson(res, 200, { workers: db.workers.filter(w => w.status === 'approved').map(publicWorker) });
  }

  // Cadastro de trabalhador -> pendente de aprovação
  if (p === '/api/workers' && method === 'POST') {
    const b = await readBody(req);
    if (!b.name || !b.service || cleanPhone(b.phone).length < 10) {
      return sendJson(res, 400, { error: 'Informe nome, serviço e WhatsApp válido.' });
    }
    const worker = {
      id: nextId('w'), name: String(b.name).trim(), service: String(b.service).trim(),
      neighborhood: String(b.neighborhood || '').trim(), city: String(b.city || '').trim(),
      phone: cleanPhone(b.phone), pixKey: String(b.pixKey || '').trim(),
      description: String(b.description || '').trim(),
      status: 'pending', createdAt: new Date().toISOString()
    };
    db.workers.push(worker); save();
    return sendJson(res, 201, { ok: true, id: worker.id, status: worker.status, message: 'Cadastro recebido! Aguarde a aprovação do Trampaki.' });
  }

  // Pedido do cliente -> só o dono vê
  if (p === '/api/requests' && method === 'POST') {
    const b = await readBody(req);
    if (!b.clientName || !b.service || cleanPhone(b.phone).length < 10) {
      return sendJson(res, 400, { error: 'Informe seu nome, o serviço e WhatsApp válido.' });
    }
    const request = {
      id: nextId('r'), clientName: String(b.clientName).trim(), phone: cleanPhone(b.phone),
      service: String(b.service).trim(), description: String(b.description || '').trim(),
      neighborhood: String(b.neighborhood || '').trim(), city: String(b.city || '').trim(),
      workerId: null, totalValue: null, commissionPercent: null,
      status: 'new', // new -> assigned -> done | cancelled
      paymentStatus: 'awaiting', // awaiting -> paid -> transferred
      createdAt: new Date().toISOString()
    };
    db.requests.push(request); save();
    return sendJson(res, 201, { ok: true, id: request.id, message: 'Pedido recebido! O Trampaki vai te chamar no WhatsApp.' });
  }

  // ---- Rotas do dono (exigem token) ----
  if (p.startsWith('/api/owner/')) {
    if (!isOwner(req)) return sendJson(res, 401, { error: 'Token do dono inválido.' });

    if (p === '/api/owner/settings' && method === 'GET') return sendJson(res, 200, { settings: db.settings });
    if (p === '/api/owner/settings' && method === 'PUT') {
      const b = await readBody(req);
      const s = db.settings;
      if (b.whatsapp !== undefined) s.whatsapp = cleanPhone(b.whatsapp);
      if (b.city !== undefined) s.city = String(b.city).trim();
      if (b.commissionPercent !== undefined) {
        const pct = Number(b.commissionPercent);
        if (!(pct >= 0 && pct <= 90)) return sendJson(res, 400, { error: 'Comissão deve ficar entre 0 e 90%.' });
        s.commissionPercent = pct;
      }
      if (b.pixKey !== undefined) s.pixKey = String(b.pixKey).trim();
      if (b.pixName !== undefined) s.pixName = String(b.pixName).trim();
      if (b.pixCity !== undefined) s.pixCity = String(b.pixCity).trim();
      save();
      return sendJson(res, 200, { ok: true, settings: s });
    }

    if (p === '/api/owner/workers' && method === 'GET') return sendJson(res, 200, { workers: db.workers });
    const workerMatch = p.match(/^\/api\/owner\/workers\/([\w-]+)$/);
    if (workerMatch && method === 'PATCH') {
      const w = db.workers.find(x => x.id === workerMatch[1]);
      if (!w) return sendJson(res, 404, { error: 'Trabalhador não encontrado.' });
      const b = await readBody(req);
      if (b.status && ['pending', 'approved', 'rejected'].includes(b.status)) w.status = b.status;
      save();
      return sendJson(res, 200, { ok: true, worker: w });
    }

    if (p === '/api/owner/requests' && method === 'GET') {
      return sendJson(res, 200, { requests: db.requests.map(enrichRequest) });
    }
    const reqMatch = p.match(/^\/api\/owner\/requests\/([\w-]+)$/);
    if (reqMatch && method === 'PATCH') {
      const r = db.requests.find(x => x.id === reqMatch[1]);
      if (!r) return sendJson(res, 404, { error: 'Pedido não encontrado.' });
      const b = await readBody(req);
      if (b.workerId !== undefined) r.workerId = b.workerId || null;
      if (b.totalValue !== undefined) { const v = money(b.totalValue); if (v === null) return sendJson(res, 400, { error: 'Valor inválido.' }); r.totalValue = v; }
      if (b.commissionPercent !== undefined) {
        const pct = Number(b.commissionPercent);
        if (!(pct >= 0 && pct <= 90)) return sendJson(res, 400, { error: 'Comissão deve ficar entre 0 e 90%.' });
        r.commissionPercent = pct;
      }
      if (b.status && ['new', 'assigned', 'done', 'cancelled'].includes(b.status)) r.status = b.status;
      if (b.paymentStatus && ['awaiting', 'paid', 'transferred'].includes(b.paymentStatus)) r.paymentStatus = b.paymentStatus;
      save();
      return sendJson(res, 200, { ok: true, request: enrichRequest(r) });
    }

    // Cobrança Pix do pedido (copia e cola com valor) para enviar ao cliente
    const pixMatch = p.match(/^\/api\/owner\/requests\/([\w-]+)\/pix$/);
    if (pixMatch && method === 'GET') {
      const r = db.requests.find(x => x.id === pixMatch[1]);
      if (!r) return sendJson(res, 404, { error: 'Pedido não encontrado.' });
      if (!db.settings.pixKey) return sendJson(res, 400, { error: 'Cadastre sua chave Pix nas configurações primeiro.' });
      if (!r.totalValue) return sendJson(res, 400, { error: 'Defina o valor total do pedido primeiro.' });
      const payload = pixPayload({
        pixKey: db.settings.pixKey, pixName: db.settings.pixName || 'TRAMPAKI',
        pixCity: db.settings.pixCity || db.settings.city || 'BRASIL',
        amount: r.totalValue, txid: r.id.replace(/[^A-Za-z0-9]/g, '').slice(0, 25)
      });
      return sendJson(res, 200, { ok: true, amount: r.totalValue, pixKey: db.settings.pixKey, copiaECola: payload });
    }

    if (p === '/api/owner/summary' && method === 'GET') {
      const reqs = db.requests.map(enrichRequest);
      const paid = reqs.filter(r => r.paymentStatus === 'paid' || r.paymentStatus === 'transferred');
      return sendJson(res, 200, {
        workersPending: db.workers.filter(w => w.status === 'pending').length,
        workersApproved: db.workers.filter(w => w.status === 'approved').length,
        requestsNew: reqs.filter(r => r.status === 'new').length,
        received: paid.reduce((s, r) => s + (r.totalValue || 0), 0),
        commissionsEarned: paid.reduce((s, r) => s + r.commissionValue, 0),
        toTransfer: reqs.filter(r => r.paymentStatus === 'paid').reduce((s, r) => s + r.workerValue, 0)
      });
    }
  }

  return sendJson(res, 404, { error: 'Rota não encontrada.' });
}

function serveStatic(req, res, url) {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(INDEX_HTML);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    api(req, res, url).catch((err) => { console.error(err); sendJson(res, 500, { error: 'Erro interno.' }); });
  } else {
    serveStatic(req, res, url);
  }
});

server.listen(PORT, () => console.log(`[Trampaki] Servidor rodando na porta ${PORT}`));
