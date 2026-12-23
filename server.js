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
  : process.env.DATA_DIR
    ? path.join(path.resolve(process.env.DATA_DIR), 'db.json')
    : path.join(__dirname, 'data', 'db.json');

try {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
} catch {
  // Se a pasta ainda nao puder ser criada, save() tenta de novo ao gravar.
}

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



// ---- PWA: instalavel na tela inicial do Android como aplicativo ----
const ICON_512_B64 =
  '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' +
  '+djY2Pz8fFmW4+MTeZ7Nzc31er1Op1OpQq/XK4picnLSe9/tduf6/Uajked5ZTcX579TU9Peu/Hx8cFgMBgMOp1OvdHo93pTU1P1' +
  'er1er99XM0h2u93hcDg+Pl49YXp62sw6nY6IRFU+iAEsiuFgMAQwNjaWZXmMcXp6SkTa7faC/2zxyaIap6am8jzvjI0BmJ6aql44' +
  'HA6r37darUpFyrKcmpoC2Wm3nfe495Kr1+sNBgPvfeX2WTiSEpAY9CH5oBJJABKPdQ1YyPgkYBaVI3MzSv+p/DqVZT/77Gc///nP' +
  '+cqX/+MTn/jkwYcc8iu/8vpTTj6p1WpecMFFv/O7v1+v10IoDzrogKc/7aknnXTSnnuuzfJ8Zmb61lt+/LnPff78889vNNumEGGv' +
  '3zvttMe/9rWvOe+88z/wtx847dQnvPrVrzrm6KPyWr5p48bvXfD9j370Y91uryjKE0884ZWvfPnhhx+e57WtWzb/8IeXf+TDH71n' +
  '46ZavVbZysFgcPjhh73tbW+54fob/viP/+Tww4947Wt/6cQTT2h32lNTU1dffc0nPvGJK6+8qtMZj2oADRBCTfvd+cefcvLznv+8' +
  'ww49dNmyyWFR3L5+/X99/Rtf/cp/FGVZq9XCgsZUo3HfvREhhLVr15z55Cedfvrpe+29d6vV6s7P33HHnV/96le+9p9fz7LcQKsW' +
  'T8Ji2K/Var/yK6972tOetnbNGhLr19/+yU99+otf+OLpp5/6xl9/40UXXfrP//wvrVar1+sefdRRb37Lm2KI733vX9522/q8llf6' +
  '6pzMzc6dc84Ln332s267bf173/uXIk5Eut255/zC2c9//vNuv/2OP/+Lv6o0IK0DEkkAEvfHDjbClrRxO7odiqI47NBDznrWM2+9' +
  '5da9997rS1/6/Lo910Q1J7zjzruHw6FqeM5znvP3f/9+txBPLkOZ+QNOPOGEc855we+88/f+9WMfb3fGCJRlsffe68561jPF8aab' +
  'b/z8Zz8LIKo6kYMPOvD0008788lPfuE5L/qlX3rN//2z/w9ANHMkDj7w1FMf/4ynP/0Vr3j13ffcneU5yRjDypUrznrWMw88YP9v' +
  'nfs/H/v4xycnJxYt9kmPO/HF57zg937/jz75qc90OuNlVBGBagjlH/7hH77hV19XOXBijM65I484/KyznvWiF77wrb/xmxs3ba7V' +
  '62q6K+Hs9/vHHnvsJz/58YnxsQU9iN67Y445+uyzz/r7v//HP33XnzWarWggORwOVixf9nd/94HTTzutenKMesghBz/96U/dd5+9' +
  'QyjOetYzY7R/+Id/FJGyLFevXnnWs54J4IP/9C+3hltYry0GP4pieOSRR5z1rGfefPMt73nPnwOeZFkWhx12yLOe9Yzb1t/+F3/5' +
  'vpSwm0gCkNj9y4XhcBBj3HfffT75qX/vtFu/+fZ3XnLJpWNjnRC02WzEGG+99da7Ntz9ve99/+v/9fU7N9xZhnKvdXv99m+/46ij' +
  'jvyd3/3t//nWtzdt3lyv1wmGEGOMhx122L/927+d+63vfOADfzc1NeWce/GLz3nda19z0kkn/vM/f/BpT3vqd75z/gf+9u+3bN3i' +
  'aM95znPe8IZfPejgA3/919/4tre/fbJeryydqsYYly1b9slPfXLDhrvf9ta3r19/u5keePABv/WOdxx00IF/+Vd/cdtt6y++5NJm' +
  'qw3a3Nzs7/7ub//6G38FwMc/9u+f/eznZmfnsjw79fGPf8tb3vTEJz3hH//pH1760pdH3XEFwB3HAUCWZRs2bLj77nsuvujiL3zh' +
  'S7fcemvlqnrzm3/9KWc++Y1vfMPXv/HNSy+9rNHqqAaYvu99f3X6aaf1eoO//7t/+MY3vhFCHBvr/OIrf/GP/ugP7rjjjhhjv9db' +
  'DESXZRljLMsyhIB7m/JKe2KMMzMz9/7lYKdfJhJJABK79b7JvHPu2c8+a+vW6V94zvOvvPLKZrNVpZDW63Xn3E033Xz22c+9+667' +
  'qzCmy/wVl/9oetvUZz//6YnJ8cc97sTPf+ELjUbTABFxzu2z194XX3LpK17xKtWY53kI4bd/+3f32WefZzz9qc98xtMu+P6FL3/F' +
  'K4thyGsehst+8Cfr9lz3wnOef9LJJ65YsWI4HHrvq5mxc27FihXrb7v9+S940d13391sNEhcdvnl1157w2c/++m1a1b/+pt+7eJX' +
  'XeyE893uMccc/cZf+1WY/e3f/9Pv/M7vt1pNJ2KwCy+6+Iabbv7whz/4uJNOePWrX/X+D/ztxOTkfWPClY12zk1PT7/kJS/fvHlz' +
  'WYQsy10m3auuvu22H3/ta19dt+fa008//YILLhwbk20zc2ef/eynnPlkM3vf+/7fe9773vGxMQM0xvPO/96wKH/xFS8BIN4tqsti' +
  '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' +
  'cdPdL33Zi550xhNIfvYznx/0B/ctkV1Z3n5vMOgPVfXoY46KMWzdtnlufmbb1CYw/tZvvWOP1asWT7Zy2nz9698gud+++/zqG16/' +
  'dWrzzOzUfHd229TWXm/21//PGzqd9o5j672/4447ZmfnCDznOWcXxWB6Zlu3NzszOzU1veWXf/l169bttSs1ZVV8gtWuveJP//T/' +
  '+9p/fPmf/ukfms1WCCFpQCK5gBIPYOJDjFWBTNy7CDMAVavKf+5orM0sy/yGDRuuuurqp5z5pFe8/OXz873vfvc8n7kD9t/vjb/2' +
  'xjV77HH11dceeujBqqM3IqGqIYQQw05+HoLVp4Qy2A7W3Sp7Wr0qhHs5PQwApqdnmo3GF77wmb/5m/ffcMN1RVkceeQRb3nzW8bH' +
  'OtPTMx/427/L8jyq5bXa+vW3/+m7/uxv/vovXnzOC5ZNTnzm05/ZvGVzvVZ/0pOe9OrXvCrPsnPP/fanPv3psbHOkrvAnHPbZrdd' +
  'fPElxxx71JOe+MT3v/+vv/zlL6li7do9fumXfunEE46//EeXH3XEUSEEM8QY2+3O/5x77tf+8+vPPuuZb/2NN69ctfwbX//GoD8Y' +
  'n5h48Ytf9KxnPmPDhjv33HNdNZiqqNXqd9555/nnX/Dc5zz7nHNeGEL51f/4WlmUY2OdZ5991ovPedFdd929atVKjfcauGo8YwxV' +
  'cqxq7HTaZ5755P3321cv+cH0zHS9tlglNMWFkwAkEks5c8y0Kr3ZarZ2rClW+b5bzYb3fmJicofnG2CkiLh3vevdBx6w/z777PW2' +
  't775bW99c/Wcubnuc5/7wic+6QlHHvlbeVarzL2p1es17/3yZct3KJpZLRAsz3Pv/YoVK0Yx2GrZAJjBZ957PzExLuJ2Wir0et13' +
  'vvOdv/8Hv/+uP/2THX9/x513vvU33nHjDTd2Op1S1YBOp/PJT36ylufvfOdvPvUpZz71KWfu+PyvfPmrv/M7v69RfZbbUnWkVbXd' +
  'an/gb//u2GOPPenkE171yle86pWvWPzrr7zh1wb9/sc++q+tdquytQp459/xjndmmX/60576mle96jWvetXi89/xjneeeOJxL3nJ' +
  'S7fXKzV6n7373X+23377Hn3UEa/8xV985S/+4uLzP/5vn/j++d//h3/624mJycX1kJo2m03v/fj4JEmAZVnutfeek5MTZvYf//G1' +
  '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' +
  'PeWpT91v373zPL/zzju/f8GF537r21WDmrg4HAvOoup8X/7yl+29157r77jjK1/+SrViGL0tAZgI3/SmXx8ba1955dXf+ta38rzm' +
  'nHS73Waz+bznPe+E449du+da59ydd9z5/Qsv/Pa3v1sURb3e+P/be+9oW6oq33+GVVU7733SzdxAaEVUuCAg2iai4Guf3XS3gpkc' +
  'VYJkpVUyiCiIhEuOZqVRAUWiouRkaFDCzemEnXdVrTXn74/a59y0z+Xc1++N8XuP+gzsdsg5p8J31ZxrzTXnXN19acTE03Q6bWN4' +
  'v/322WOPd8/dai4bHhkefvlvrzz22GMvvfRSEtthJs8zs2bN2mefvXd85zuHpk2r1cZeevmle35139/+9ndEQhRVSYNAKd0xnPYC' +
  'ehPC5I2ODR911BHnnvO1n/385xdddPGPf/TDmTNnrv8zjz/x9Be/eMLrr7+WzeRUAVBUNYqik0468ZhjjswEwYY//NSXvnTSa6+9' +
  'lslmELDdbm2//fb3/+aeeqO17bb/cMwxR5/91TMnfviAj/zTDTdcP33aEGySln75FVedddZXZsyYUavVtt126/PPP+8f37vHRjf/' +
  'zDPPnnb66c8992I+XxA3aYsbROx0Wttuu+3ll397x3e+Y/1/9dLLfzvhSyd+5zvf2mabbY49/kvfv+OHlUq/iHMSI8KZZ55+6KGf' +
  'pw2DWvf/9sETTzx5eHgk8DOiG2xZM/Po6OjXvnb2ccce1Qmj973vAytWrPJ9XwUAkBgazcYe7373z376QwA48aRTb7rp5oGBgVqt' +
  'uuOOO15w/rkLF+640Z3//rE/nnzyKa+++lo+n3dWknVMq9XabrttL7zwvD3evftGP//Qw7876KBPZrNZAGg0Gu9733vPP+/c7bbb' +
  'Zv2fWbN27Te+cd6dd/6gWCw6cZh6gJR0BfAm9vuSnLhrrX3LW99y110/a7U6Z33l7CVLXmf29njPHp/59Kd223XnRYuuPvDAf2u3' +
  'QmJi4lqtetppp554whcU4Nbb7njooYc7nc522213+OGH7bbrLtdee9WBB/5bu9UxnkFE52wU25GRkS984fgzzzj1d7977PY7vt9s' +
  'Nvr7B1avXrto0fXFYvHQQz6Xz+d+9OOfvPjCn/wgQIA//PGPhUK+3W7Nnj3zlptvmj9/7uo1wzfeeONf/vJXANx66/mf+9xnFi7c' +
  '6bbbbj3wwH//299eyQTZjczxhPWP43hgYPC6667dbtttGs3WDTfc9NTTzyDIdtttd+wxx1x//aLu/H18UxRJO+3ORRee/9nPfCqK' +
  '7U033vzYH/7gnNthhx0OP/zQvfb84JVXXvHJT35GJDlSeIPzKYMguP322w8++ON9lcqee+65aNH12WwmOeYMAZ21++23rzj3t1de' +
  'veuuu8rlcrPZfOtb33LbbbcMDvQtXrL0pptueuWVV5DwrW/Z/pBDPveePXa/7babDzzw31evXhP4GVUMw/bs2bNuueWmeXPnjI7V' +
  'brrppheef9GJ22qrOQfsf8Bdd90VRVGhkG80Gjvt9M4bb7yukM8/9fSzt912+9q1a0ul0r/967984APv//Zll46Ojt17732lUik9' +
  'FywldQBvcpSZjDHbv+Wtf/v7qx/72L8sXbrU8zwA+MEPfvjXv/zXBRecu8Pb3vqZz3z6m9/81uDgYK1W3WWXhccdd7Rz8h9f+8bl' +
  'l1/heT4z/fSnP3v88SduueXGHd721k9/+lOXfvOy/oGBiXjRjBnTzzzj1BtuvPn008+K4zipQioUChdeeNGMGTM/efDB+Xzu5z+9' +
  '647v/6C/vz+J9efzuWq1dvLJJ82fP3fpsmWf/eznn3jiqSDIqYq18d13/+K2227edpttvvrVr376059N9mZ1kyhQkg9z0kknbLft' +
  'Np0oOumkk2+77c5cNq8gYfTTX/3i3rvu+klffyUJhykoEVRr9b322vMzn/lUGEUnnXTqzTffkslkEPFHP/rxCy88d/XVV733Pe/+' +
  '2Mf+56233lqp9K1vQJMzh//+978/9oc/HvDh/fbf/4BbbrnNue4us7V2YGBgn332JuZ7771vbGysr9KvAmeddebgQN/Lf/v7wQd/' +
  '+qWX/isIAlX4cfTT++779U03Xr9g/rxTTz3lC1/4QiYToEIc25NPPmne3DkrV6489LAjH33kd76fUVARd+ONtxhjisWitZaZzj77' +
  'K4V8/qGHf3fIIYeOjo56nhfH9mc/+9ktt9z0oQ9+4OSTT3z00Uedc+vvtKe8mUmzgFLgu1d+b9nS5TOmzyqXK+VyZcaMmbfccutj' +
  'f3hcVff78L7lctlaG0XRxz/+cd/znnr62euuu76/f6Bc7svni7Nnz3n00Ufvvfc3qrrffvvmC/nxfWOw1ga+9/wLL/7Hf3wtCDL9' +
  '/YPlUqVS7mMyfZWBvr6BZA5eKBQGBgYqlUpfX18+n2+12ttss/VHPvIRALjhxhufeOLJmTNnl4uVSnlg+vQZL7308mWXXQ4AH3j/' +
  'P+6yy86NRr1n22fnbLlc2n///VT1gd8+8KMf/WTmzFnlcn+53Ddz+uznX/jTNddcP75WAERFAhE5+OBPIMCDDz54xx23T58+vVTs' +
  'KxbKs2fP/tWv7v3d7x9T1Y985ABjvI1Mp46fLH/3f96NiLvttstb3/qWTqdNBMjQbDX32GOPbbaeH0Xxr371S9/3Wq3Wjju98wPv' +
  'fx8AXHHFlS+//PLMmbNKpXK53DdjxqzHH3/y2kXXA8D/+B/7b7fdP3Q6nTAKFyyYf8AB+wPAzbfc8vDDD8+YObNc6quU+/v7Bozx' +
  'VZGJG43mrrvu+u7dd4utvfjii+r12tDQtGKxNDQ0FIbx1VcvEpF3vOPtO+64Y7vdSmvBUlIH8OYOAo13io8i+/STT+fzhSiKnHPO' +
  'OQAU0V/fdx8ibrvNgoGhgTAMBwYGd9l5Z1V95OEHoigkImdjcVas9Yz3wvPPI+JWc+bMnDkzimPEJK9GAeDHP/5pvd7yvcDa2Ilz' +
  'zgKoE+dsnITvRcRaJyJJX7Yoihbu9I5iIdfudB55+HeFfNnGzmnsXBjHcTFf/MPv/7B27bAxvOuuOztxm5oyIgo74dYLFsyZPRsR' +
  'f/Ob+wFIVa0LnYuc2GwmePyJPyazeFVAoCiKZs6c+Y53vAMAHnjwweRsd3GRc6E6h6AvvvACIs6bu9XAQF8cxxsZUFXNZfOPPPTo' +
  '4sVLc9nMvvvu3el0EAkUQWX//fdDgCeefPq5517M5/NhHO6yy0LPMyMjo3/8w+OFQjEKrbMqYq21xWLxwQceajXb+Vxul513stbG' +
  'cbTjO99eKuajKHrggUeKhbKNxWnsXOTEgSbtjUCc2323XYno5Zf+9tJLf8vl8nEcO+fiOAqC4LXXXx0ZGyHQt7xlO2tt6gBS0hDQ' +
  'mzn8M1ECBiPDI9VqlZjWhVKUEPD11xYDQD6XGxwcePWV12bNnD1r1mxEPOigg/c/4CNMPO5IwDlXLpcBoFgsZLOBOIdIAEDEAPDq' +
  'q68zGlXpXg+TQ2s32LxdV9eE6JydM2crAF27Zu2qVauN8VUhydtXUWYzNja2ePHiwcGB+fPnrStQWN+3IcbWDg0O5vM5BXj11dc8' +
  '46smCfUoIp5nVq5YUW80KuVykl5prR0cHJw+fboCHHPM0Z/9zGcREbA7PxInff39AFCplLOZoFatb/w6Vf3AX7ly1b2/uvfwIw/9' +
  '8If3u+qqa0TExm7u3K0+9IH3A+Jdd/1npxMWiyVxbu7crQBg+bLlI8MjxnhJLlOCMd7w8PCKlSu33nr+ggULEi+11VZzAGB4eHjV' +
  'qtXMvqokL2T83SkAI+K2224LALNmz7rrrp9BV2BMnJkxXMgXALG/vz8N/qSkDiCl6wGiKBSR9SuhAAUJoygEAGbO5XLOOj/wC4UC' +
  'AMyaNXPWrJm9VxWE4wW9Sb0YAEBsLW5J+wFVzecKANjpdDqdNlLXcIMqIgBgHMftdhsA8vnCZKZMVYNMBgBsHDebLSScKPNKcv07' +
  'nU4cRRM/LiKZTCYT+AI6d85Wk90bE4PyZFf0PO/uX/7ikMM+9/a377Bw4U5//OMT1tr3ve+fpk2fNrx29P7778/lksxOzOcLANDp' +
  'dKI4QuLxp8BkLh8mD46Yy+UAQQUymSwAdDphp9PczEFnpWIJAEqlYqVc6hEWk6T4ILkcgUp6RlhK6gDe3HEggCAI2CQ1XGbCBySl' +
  'Scl/CcOQCMVJp9MJgsI3vnHOj3/682KhKGI3CryI6OrVa4IgCDvROtOsW9hkTTG2FgA8z/i+12nHXcONqACIyszJvbVbHQTq6QMQ' +
  'MI7i5K6Moe6zKiSVWePGdgO3JM5ZJ4bphJNPeujBR/K5wrr2cApJ5a1zMlodY2M2nUSLSDafe+bZ5558+pndd33Xvvvu/eijv/N9' +
  '/yMf+Yiq3nffr19/fXG5XBYRBYhjCwCe7xk2VhxRdyMhWYJ5vuf7PgC0263krsUJABjDxhiFTm9PDtDpdADgsT88dsIJJwR+Vro+' +
  'XcYFYkSsVmvFQmm8yiwldQApb24qfeVCIb969ZqN5rOzZ89JZp3DwyOe5zcajZHhteVyIQiCv//tb5VKfxKyXz+ajIieZyaiQ+Pr' +
  'AOzpeNYP2Uz8X1Vlw8uXLQOAgYHBgYHBkZG/G2NUMSmItbHrq5RnzpwFAMtXrOh53mHyR2q1WhxbzzPTZ0x37pnkGsm/ikMpFYu5' +
  'bHb858EYU63VRkdHhwYHDJuX/uul/v4Ba133xtZN0dH3fSSCXm4HEZvN5t3/+Yvdd33Xfvvtd/HFl8ycOWuPPd6NiHf/4hc48YBE' +
  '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' +
  'D/ITN8hWyvf1AAAAAElFTkSuQmCC';
const ICON_192_B64 =
  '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' +
  'zHNtbW2u6x5x+CH5fKHRaIRhqJTSxjz/3Au24zfqjZdeerlUKjmOM3v2bNd1bdt+5513pk+f1tXV9cTjT6y33rqrjB//0ksvVyqV' +
  'fL7w2GOPbbrpxolV1Gg0xo4dc8ghB/b39i01cqmZM2eOHj36008/nfL+lK4hwx597LGtttyCiOI4AgDLsowxcawRUbMxxgAgf7O5' +
  'VVsaaIHQGTRLmSWVSvX19e+xx25jxow54IB9r7vuRstSwsAslqUEGImUZStSgqCUEhGt9bChQ4nU7Fkzlho5MoyiTz/9dNSopRv1' +
  'cNbMWUuPGtXT25soj0YQnHHGac8//8KRR/3oqaeezWZzfX197W3tRGrWzOlDhw51XdcYdj2v1mgU+2d1dHakfE84ORIIwmJZCpFa' +
  'GmhhibCIiOu6lm0lHZxOp0TEstT06TN22mmHHx151Prrb2DbNqB4rus4jrAQUcr3RVhYfC9l23YUxR0dHaeccsKUKe/9YOcdTzr5' +
  '1Geeef7IIw+/4Ddnf/LxJ9/bdOOjjz4um80yMwJM+2T6xt/9rgjv/IMdP/zgg/emTHn3vfcuueSCfzzyjx/+cKf33/+gVg8mT37v' +
  '9NNP/ttfV953n70ajRAQPN8XkSWWHHHF5ZccfOgRcWSIFu2NH4u2FzaoeyxL9fX1vfPO5HK5ggjvT5n60ccfO479zjuTZ82cNWb0' +
  'mD/84f6//OVv1Vp95sxP33333VqtoU08efLkmTNnKaU++eSTt99+Z8iQrnHjxv7unt+PG/edK6+65sWXXnFc9+9/+/vwYcMzmexF' +
  'F1065f2piYtu2/bTTz+TzWVTqfTVV1/7+utvVOuNfzzyz3wuR6Qmvz25s7PzoYcfeeGFFz3Pyxfabrzh5ueff6FcrfT09L744ksb' +
  'b/zdEUsMv/P2uzKZDC/iZzi+JRvKEDEIAgDwPI+ZG41GEtpBxEqlGkVhKpVCRNd1wzBERM9z41iHYfN6o9GIY73mmquf9eszN/3e' +
  'ViLi+34qlRIRZi6VSsySyaSTxgd0HpdKZRFOpzMinHxVq9V6unsOP/zQrbbeYt99D2xva+/r7xfhpKlUyg+CqNGob7fdNrNmzX71' +
  '1dfS6fSibgx9S4xoEfF9LzFOETGTySQdIyK5XBYxNxgk9H1fRJjFsizbtplZRDKZdK3eqNcbb701OZ/P2baThByTGEFHR0cSNpyr' +
  's4WIOjrak+tJy0TY1tZmWVa5Un5/ylSlLCSc7x7Pc33fe+ihfyhFqVTqW2BKLxZbWr84CtkYZX3VQcXMwKKaBVfmyx6EIqJICci3' +
  'wxGzWriZu3ct2553hUH+i7PnRAQKF4ieOIoFJOTIsiylvg1eGC3qXZ6svSulaCBNV/IvpVQSrCMiIhq8Ibk5uT7fD2FgqUsppZRl' +
  'NJ/16zPHjhkTBIFlWcnNcwcA5/5n0iYiqoFG5+JQKSKllNa6UCj89qbrLjj/bKXo23F41Vqk0ROGcRRFIoaZHcdNpX0QKBZLAGCM' +
  'yWYzlmXVajURYOZ6rbb99t/3PPfWW28ftcyoWq0eNBpIRKRyuczghIKIxWIJERv1xqhRoxKbqVKpxHEswul01rabC+mlUsn3/WRd' +
  'vVgsZrOZKIprtZpSCgBzuSyADFwhZdkW0UYbbXDNNdd3dnWsu+46j/7z8VTKZ2kZ0d+I5iSs14N11l6ra0jHuHFjRwwfcedd97z0' +
  '0ssAsMsuO2288cazZs26+urr+vr6dtjh+319/dtss/XTTz+z91572LY1cuRSN95089ixo/fee0/PdR9+5B9/+9tDid1NRPV6bffd' +
  'd9lg/fVeevnlMIwAsFZr/OAHO2y11RblUvnKK6/p7ul1HJuZjzji0Acf/NuMGbNSvnf00T+644672ts7DjnkwGwm/a+nnrn//j8p' +
  'UsOGDTnwwP3b2gpPPvnUHXfc/f7UqTvuuL0I3333vfCtWMygRVb9UKNRX231VX7xi5899ugTTzzx5CUX/yabzW622aY777zzr375' +
  'q0a98dMzftzb27v77rseddSP7r//Ty+//GqpXH377XefePLJjo72Sy7+zaRJr99++10nnHDs5pttVilXbdsulcoTJ259xBGHXn/D' +
  'TWxkwoTVu3u6N9xgvYMO3P/ccy6Y+sGHZ/7y51prpVSxWFxllfE77LD9rJmfrrPu2lttuUW1UrvqqsumTZt2w4037r//vjvvtEOt' +
  'Vr/i8kt7e3pvv+3uDz74cNSokT//+Rl//OOfnnjiX2ef9ct8PqeNXtQXxRbhKUwEFKkH//K3hx7+h1Jq++2/v+5662y4/vrMZsst' +
  't8pmsxtttEGh0BYEwX33/elvf3sYRD7++OPp06Y9+s+Hjz7muBkzPr3uupvYmDtvv3v77bf58wMPELVFUThx661uu/XORx994rVX' +
  'J+25524AsOVWmwPh9zbbtKuzY+211hwxYlhvb5/jurfcfPtJJx1HCrfdZutbbr19hRWX13F8ySVXxlF43bU3TJy45etvvqkUnX/B' +
  'Rel0uthfPOKIQ/K53Kqrruo49thxY1ZYfrlnnn0uk8lorVsA+ob0J1IcR57nImIYBo5ju6738ccf9/T2RFF4zDGPCYvRHDQabW35' +
  'IAxc10EkAMuxnUbQcGyLPLderytlNbN9IVqWqtdr6UwKEcqVSrLvbPq06bNnz9ZxfNTRx1UrNUTMpNMvvPRiFMfbbDNx2LBhDz30' +
  'yJprTqjX6kqRk043ggAAU57faDSIKJ1OVSpl3/dnd3d/8sknQ7q6jj32hPemvB+GkUglCTO2prBvxIgOvve9TZZacslVVxm/2mqr' +
  'vfjCS6+99toSI5Z44IG//vnPD3740cexjlPplG3bWhs2bLRedtlRnV1Dnn/+xRWWX37tddZqa8vvtvsuzz77rCKVrLS/9OLLO+60' +
  'Qz6bW3vttdeYMEFYnn7qmREjhv/jH/+87w9/nDp1ahRHiW9Vrzf++te/X3Th+W+++Wb37O633nx7xBIjNvveJq7n7b3XHm+++dZr' +
  'r70+YsSILbbYXCk1evSyzz//Qltb26TX3rj99rsnT57S29u73357bbHF5rVajWhR7YhFdS2MiBqNYM01J7S1ta244vI//OEPf3vT' +
  'zU899dzkdyePGbPs0Ucdue22Ey2lnn32uVVWWfmNN96cPn2G7/vTpk/fcYft119/3bvvuXfa9OmHHXbIDtt//9nnXrj+hpvSmTQz' +
  'e5732qTXl19uuYMOPjCby7zxxpuT3333iSeeHD582DHHHLX997fNZ/PPPvt84nlZSn06c+ZGG25ww4039/T21qq1996bctCB+//g' +
  'Bzu9++67V155TRCGU95//8AD9/v+dttYtvX7++7XWh9/7NE777TDuO+MfeihR/bdZy+l1L/+9XQqlZZF0x1bVCPRSqnu7p5TTj7B' +
  '892f/eyXw4cN7+8v5XJZw7pSKbe1tSNitVr1PS+KY6WISCFiGERAkPJ9o6Vaq3ie67puX19/LpedY1oxVGuVjo72SrmmTZxKpYio' +
  'VCrn8znLsirliud7cwedg0bgeq5SipCqtbptqXQ61dPbl81mlLKq1aplqWw2W61WXdctl8u+76dTqWKp5DpeHEeA4LruojuFLdI2' +
  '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';

const ICON_512 = Buffer.from(ICON_512_B64, 'base64');
const ICON_192 = Buffer.from(ICON_192_B64, 'base64');

const MANIFEST = JSON.stringify({
  name: 'Trampaki',
  short_name: 'Trampaki',
  description: 'Trampo aqui, perto de você. Serviços com profissionais informais aprovados.',
  lang: 'pt-BR',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  orientation: 'portrait',
  background_color: '#111827',
  theme_color: '#1f2937',
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
  ]
});

const SERVICE_WORKER = `
const CACHE = 'trampaki-v1';
const ASSETS = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.startsWith('/api/')) return;
  e.respondWith(
    fetch(e.request).then((r) => {
      const copy = r.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
      return r;
    }).catch(() => caches.match(e.request).then((r) => r || caches.match('/')))
  );
});
`;

const INDEX_HTML = "<!DOCTYPE html>\n<html lang=\"pt-BR\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<link rel=\"manifest\" href=\"/manifest.webmanifest\">\n<meta name=\"theme-color\" content=\"#1f2937\">\n<meta name=\"mobile-web-app-capable\" content=\"yes\">\n<meta name=\"apple-mobile-web-app-capable\" content=\"yes\">\n<meta name=\"apple-mobile-web-app-status-bar-style\" content=\"black-translucent\">\n<meta name=\"apple-mobile-web-app-title\" content=\"Trampaki\">\n<link rel=\"apple-touch-icon\" href=\"/icon-192.png\">\n<link rel=\"icon\" type=\"image/png\" sizes=\"192x192\" href=\"/icon-192.png\">\n<title>Trampaki \u2014 Trampo aqui, perto de voc\u00ea.</title>\n<style>\n  :root{--laranja:#f97316;--amarelo:#facc15;--grafite:#1f2937;--fundo:#111827}\n  *{box-sizing:border-box} body{margin:0;font-family:system-ui,Arial,sans-serif;background:var(--fundo);color:#fff}\n  header{background:var(--grafite);padding:20px 16px 12px;border-bottom:8px repeating-linear-gradient(45deg,var(--amarelo) 0 16px,#111 16px 32px)}\n  h1{margin:0;font-size:34px;letter-spacing:1px} h1 span{color:var(--amarelo)}\n  .slogan{color:#e5e7eb;margin:4px 0 0}\n  nav{display:flex;gap:8px;padding:12px 16px;flex-wrap:wrap}\n  nav button{flex:1;padding:12px;border:0;border-radius:10px;font-weight:700;background:#374151;color:#fff;cursor:pointer}\n  nav button.ativo{background:var(--laranja)}\n  main{padding:0 16px 32px;max-width:640px;margin:auto}\n  .card{background:#1f2937;border-radius:14px;padding:16px;margin:12px 0}\n  label{display:block;margin:10px 0 4px;font-size:14px;color:#d1d5db}\n  input,select,textarea{width:100%;padding:12px;border-radius:10px;border:1px solid #4b5563;background:#111827;color:#fff}\n  .btn{width:100%;padding:14px;margin-top:14px;border:0;border-radius:10px;background:var(--amarelo);color:#111;font-weight:800;cursor:pointer}\n  .btn2{background:var(--laranja);color:#fff}\n  .msg{margin-top:10px;color:#86efac;white-space:pre-wrap;word-break:break-all}\n  .item{border-top:1px solid #374151;padding:10px 0;font-size:14px}\n  .oculto{display:none}\n</style>\n</head>\n<body>\n<header>\n  <h1>TRAM<span>PAKI</span></h1>\n  <p class=\"slogan\">Precisou de um profissional? Trampo aqui, perto de voc\u00ea.</p>\n<button id=\"btn-instalar\" class=\"oculto\" style=\"margin-top:12px;padding:12px 18px;border:0;border-radius:10px;background:#facc15;color:#111;font-weight:800;cursor:pointer\">Baixar / instalar o app</button>\n</header>\n<nav>\n  <button id=\"tab-cliente\" class=\"ativo\" onclick=\"aba('cliente')\">Pedir servi\u00e7o</button>\n  <button id=\"tab-trabalhador\" onclick=\"aba('trabalhador')\">Trabalhar</button>\n  <button id=\"tab-dono\" onclick=\"aba('dono')\">Meu painel</button>\n</nav>\n<main>\n  <section id=\"sec-cliente\">\n    <div class=\"card\">\n      <h2>Pedir um servi\u00e7o</h2>\n      <label>Seu nome</label><input id=\"c-nome\">\n      <label>Seu WhatsApp</label><input id=\"c-fone\" inputmode=\"tel\" placeholder=\"21999999999\">\n      <label>Servi\u00e7o</label>\n      <select id=\"c-servico\"><option>Pedreiro</option><option>Eletricista</option><option>Encanador</option><option>Pintor</option><option>Diarista</option><option>Outro</option></select>\n      <label>Descreva o servi\u00e7o</label><textarea id=\"c-desc\" rows=\"3\"></textarea>\n      <label>Bairro</label><input id=\"c-bairro\">\n      <button class=\"btn\" onclick=\"pedir()\">Enviar pedido</button>\n      <p class=\"msg\" id=\"c-msg\"></p>\n      <p style=\"color:#d1d5db;font-size:14px\">O pagamento \u00e9 via Pix direto para o Trampaki, com tudo organizado. A gente cuida do profissional.</p>\n    </div>\n    <div class=\"card\"><h2>Profissionais aprovados</h2><div id=\"lista-trabalhadores\">Carregando\u2026</div></div>\n  </section>\n\n  <section id=\"sec-trabalhador\" class=\"oculto\">\n    <div class=\"card\">\n      <h2>Trabalhar no Trampaki</h2>\n      <label>Seu nome</label><input id=\"t-nome\">\n      <label>Seu servi\u00e7o</label>\n      <select id=\"t-servico\"><option>Pedreiro</option><option>Eletricista</option><option>Encanador</option><option>Pintor</option><option>Diarista</option><option>Outro</option></select>\n      <label>Seu WhatsApp</label><input id=\"t-fone\" inputmode=\"tel\">\n      <label>Bairro</label><input id=\"t-bairro\">\n      <label>Cidade</label><input id=\"t-cidade\">\n      <label>Sua chave Pix (para receber o repasse)</label><input id=\"t-pix\">\n      <button class=\"btn\" onclick=\"cadastrar()\">Cadastrar</button>\n      <p class=\"msg\" id=\"t-msg\"></p>\n    </div>\n  </section>\n\n  <section id=\"sec-dono\" class=\"oculto\">\n    <div class=\"card\">\n      <h2>Painel do dono</h2>\n      <label>Senha do dono</label><input id=\"d-token\" type=\"password\">\n      <button class=\"btn\" onclick=\"entrarDono()\">Entrar</button>\n      <p class=\"msg\" id=\"d-msg\"></p>\n      <div id=\"d-resumo\"></div>\n    </div>\n    <div class=\"card oculto\" id=\"d-config\">\n      <h2>Seu neg\u00f3cio</h2>\n      <label>Seu WhatsApp</label><input id=\"s-fone\">\n      <label>Cidade atendida</label><input id=\"s-cidade\">\n      <label>Comiss\u00e3o (%)</label><input id=\"s-comissao\" type=\"number\">\n      <label>Sua chave Pix</label><input id=\"s-pix\">\n      <label>Nome do recebedor Pix</label><input id=\"s-pixnome\">\n      <button class=\"btn btn2\" onclick=\"salvarConfig()\">Salvar</button>\n    </div>\n    <div class=\"card oculto\" id=\"d-trabalhadores\"><h2>Trabalhadores</h2><div id=\"d-lista-trabalhadores\"></div></div>\n    <div class=\"card oculto\" id=\"d-pedidos\"><h2>Pedidos</h2><div id=\"d-lista-pedidos\"></div></div>\n  </section>\n</main>\n<script>\nconst $=id=>document.getElementById(id);\nfunction aba(n){['cliente','trabalhador','dono'].forEach(x=>{$('sec-'+x).classList.toggle('oculto',x!==n);$('tab-'+x).classList.toggle('ativo',x===n);});}\nconst params=new URLSearchParams(location.search);\nif(params.get('para')==='trabalhador')aba('trabalhador');\nif(params.get('para')==='cliente')aba('cliente');\nasync function api(path,opts={}){const r=await fetch(path,{headers:{'Content-Type':'application/json',...(opts.headers||{})},...opts});return{status:r.status,data:await r.json().catch(()=>({}))};}\nasync function pedir(){const{data}=await api('/api/requests',{method:'POST',body:JSON.stringify({clientName:$('c-nome').value,phone:$('c-fone').value,service:$('c-servico').value,description:$('c-desc').value,neighborhood:$('c-bairro').value})});$('c-msg').textContent=data.message||data.error||'';}\nasync function cadastrar(){const{data}=await api('/api/workers',{method:'POST',body:JSON.stringify({name:$('t-nome').value,service:$('t-servico').value,phone:$('t-fone').value,neighborhood:$('t-bairro').value,city:$('t-cidade').value,pixKey:$('t-pix').value})});$('t-msg').textContent=data.message||data.error||'';}\nasync function carregarTrabalhadores(){const{data}=await api('/api/workers');$('lista-trabalhadores').innerHTML=data.workers&&data.workers.length?data.workers.map(w=>`<div class=\"item\"><b>${w.name}</b> \u2014 ${w.service}<br>${w.neighborhood||''} ${w.city||''}</div>`).join(''):'Ainda n\u00e3o h\u00e1 profissionais aprovados.';}\ncarregarTrabalhadores();\nif('serviceWorker' in navigator){navigator.serviceWorker.register('/sw.js').catch(()=>{});}\nlet promptInstalar=null;window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptInstalar=e;$('btn-instalar').classList.remove('oculto');});\n$('btn-instalar').addEventListener('click',async()=>{if(!promptInstalar)return;promptInstalar.prompt();await promptInstalar.userChoice;promptInstalar=null;$('btn-instalar').classList.add('oculto');});\nlet token='';\nfunction dono(path,opts={}){return api(path,{...opts,headers:{'x-owner-token':token}});}\nasync function entrarDono(){token=$('d-token').value;const{status,data}=await dono('/api/owner/summary');if(status!==200){$('d-msg').textContent=data.error||'Senha inv\u00e1lida.';return;}$('d-msg').textContent='Bem-vindo!';$('d-resumo').innerHTML=`<div class=\"item\">Trabalhadores pendentes: <b>${data.workersPending}</b> \u00b7 aprovados: <b>${data.workersApproved}</b><br>Pedidos novos: <b>${data.requestsNew}</b><br>Recebido no seu Pix: <b>R$ ${data.received.toFixed(2)}</b><br>Comiss\u00f5es ganhas: <b>R$ ${data.commissionsEarned.toFixed(2)}</b><br>A repassar: <b>R$ ${data.toTransfer.toFixed(2)}</b></div>`;['d-config','d-trabalhadores','d-pedidos'].forEach(id=>$(id).classList.remove('oculto'));const cfg=await dono('/api/owner/settings');const s=cfg.data.settings;$('s-fone').value=s.whatsapp;$('s-cidade').value=s.city;$('s-comissao').value=s.commissionPercent;$('s-pix').value=s.pixKey;$('s-pixnome').value=s.pixName;listarDono();}\nasync function salvarConfig(){const{data}=await dono('/api/owner/settings',{method:'PUT',body:JSON.stringify({whatsapp:$('s-fone').value,city:$('s-cidade').value,commissionPercent:Number($('s-comissao').value),pixKey:$('s-pix').value,pixName:$('s-pixnome').value})});$('d-msg').textContent=data.ok?'Configura\u00e7\u00f5es salvas!':(data.error||'Erro ao salvar.');}\nasync function listarDono(){const w=await dono('/api/owner/workers');$('d-lista-trabalhadores').innerHTML=w.data.workers.map(x=>`<div class=\"item\"><b>${x.name}</b> \u2014 ${x.service} (${x.status})<br>WhatsApp: ${x.phone} \u00b7 Pix: ${x.pixKey||'-'}<br><button onclick=\"aprovar('${x.id}','approved')\">Aprovar</button> <button onclick=\"aprovar('${x.id}','rejected')\">Recusar</button></div>`).join('')||'Nenhum cadastro ainda.';const r=await dono('/api/owner/requests');$('d-lista-pedidos').innerHTML=r.data.requests.map(x=>`<div class=\"item\"><b>${x.service}</b> \u2014 ${x.clientName} (${x.phone})<br>${x.description||''}<br>Status: ${x.status} \u00b7 Pagamento: ${x.paymentStatus}<br>Valor: R$ ${(x.totalValue||0).toFixed(2)} \u00b7 Sua comiss\u00e3o: R$ ${x.commissionValue.toFixed(2)} \u00b7 Repasse: R$ ${x.workerValue.toFixed(2)}<br><button onclick=\"valorPedido('${x.id}')\">Definir valor</button> <button onclick=\"cobrarPix('${x.id}')\">Gerar Pix</button> <button onclick=\"pagamento('${x.id}','paid')\">Cliente pagou</button> <button onclick=\"pagamento('${x.id}','transferred')\">J\u00e1 repassei</button></div>`).join('')||'Nenhum pedido ainda.';}\nasync function aprovar(id,status){await dono('/api/owner/workers/'+id,{method:'PATCH',body:JSON.stringify({status})});entrarDono();}\nasync function valorPedido(id){const v=prompt('Valor total do servi\u00e7o (R$):');if(!v)return;await dono('/api/owner/requests/'+id,{method:'PATCH',body:JSON.stringify({totalValue:Number(v.replace(',','.')),status:'assigned'})});entrarDono();}\nasync function cobrarPix(id){const{data}=await dono('/api/owner/requests/'+id+'/pix');$('d-msg').textContent=data.copiaECola?('Pix Copia e Cola (R$ '+data.amount.toFixed(2)+'):\\n'+data.copiaECola):(data.error||'Erro.');}\nasync function pagamento(id,paymentStatus){await dono('/api/owner/requests/'+id,{method:'PATCH',body:JSON.stringify({paymentStatus})});entrarDono();}\n</script>\n</body>\n</html>\n";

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
  if (url.pathname === '/manifest.webmanifest') {
    res.writeHead(200, { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'public, max-age=86400' });
    return res.end(MANIFEST);
  }
  if (url.pathname === '/sw.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache', 'Service-Worker-Allowed': '/' });
    return res.end(SERVICE_WORKER);
  }
  if (url.pathname === '/icon-512.png' || url.pathname === '/icon-192.png' || url.pathname === '/apple-touch-icon.png' || url.pathname === '/favicon.ico') {
    const icon = url.pathname === '/icon-512.png' ? ICON_512 : ICON_192;
    res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': icon.length, 'Cache-Control': 'public, max-age=604800' });
    return res.end(icon);
  }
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
