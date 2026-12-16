const endpoint = 'http://127.0.0.1:9017/mcp';
const protocolVersion = '2025-06-18';

async function readPage({ page, offset }) {
  const tab = browser.page(page);
  const result = await tab.evaluateInPage(async start => {
    const match = location.pathname.match(/^\/users\/(\d+)\/bookmarks\/artworks\/?$/);
    if (location.origin !== 'https://www.pixiv.net' || !match) {
      throw new Error('请在 BrowserOS Neo 中登录 Pixiv 后再同步。');
    }
    const url = new URL('/ajax/user/' + match[1] + '/illusts/bookmarks', location.origin);
    url.search = new URLSearchParams({
      tag:'', offset:String(start), limit:'48', rest:'show', order:'desc', mode:'all', lang:'zh',
    });
    const response = await fetch(url, { cache:'no-store' });
    if (!response.ok) throw new Error('Pixiv HTTP ' + response.status);
    const { body, error, message } = await response.json();
    if (error) throw new Error(message);
    const works = body.works.map(({id,title,userName,userId,tags,aiType,pageCount,xRestrict,isMasked,url}) =>
      ({id,title,userName,userId,tags,aiType,pageCount,xRestrict,isMasked,url}));
    return JSON.stringify({ owner:match[1], total:body.total, works });
  }, offset);
  return result.value;
}

export async function readBookmarks(userId) {
  if (!['string','number'].includes(typeof userId) || !/^\d+$/.test(userId)) {
    throw new TypeError('Pixiv 用户 ID 必须是数字。');
  }
  const headers = { 'Content-Type':'application/json', Accept:'application/json, text/event-stream' };
  let sequence = 0;
  async function request(method, params, notify = false) {
    const id = notify ? undefined : ++sequence;
    const response = await fetch(endpoint, {
      method:'POST', headers, signal:AbortSignal.timeout(70000),
      body:JSON.stringify({ jsonrpc:'2.0', id, method, params }),
    });
    if (!response.ok) throw new Error('BrowserOS Neo HTTP ' + response.status);
    if (method === 'initialize') {
      const session = response.headers.get('Mcp-Session-Id');
      if (!session) throw new Error('BrowserOS Neo 未创建 MCP 会话。');
      headers['Mcp-Session-Id'] = session;
      headers['MCP-Protocol-Version'] = protocolVersion;
    }
    if (notify) return;
    const raw = await response.text();
    const packet = response.headers.get('content-type')?.includes('text/event-stream')
      ? raw.split(/\r?\n/).filter(line => /^data:\s*\{/.test(line))
          .map(line => JSON.parse(line.slice(5))).find(entry => entry.id === id)
      : JSON.parse(raw);
    if (!packet || packet.error) throw new Error(packet?.error?.message ?? 'BrowserOS Neo 未返回请求结果。');
    return packet.result;
  }
  async function call(name, args) {
    const result = await request('tools/call', { name, arguments:args });
    if (result.isError || result.structuredContent?.ok === false) {
      throw new Error(result.content[0].text);
    }
    return result.structuredContent;
  }

  try {
    await request('initialize', {protocolVersion, capabilities:{}, clientInfo:{name:'hdc',version:'1.0.0'}});
    await request('notifications/initialized', {}, true);
    await call('name_session', {
      name:'Pixiv Catalog', category:'data-extraction', summary:'读取公开收藏中的画作与标签。',
    });
    await call('tabs', {action:'list'});
    const url = new URL('/users/' + userId + '/bookmarks/artworks', 'https://www.pixiv.net');
    const { page } = await call('tabs', {action:'new', url:url.href});
    try {
      const works = [];
      let total;
      do {
        const args = JSON.stringify({page,offset:works.length});
        const code = 'return (' + readPage.toString() + ')(' + args + ')';
        const { value } = await call('run', {code,maxChars:150000});
        if (!value) throw new Error('未能读取 Pixiv 公开收藏，请检查 Neo 登录状态。');
        const batch = JSON.parse(value);
        if (batch.owner !== String(userId)) throw new Error('Pixiv 收藏地址已改变。');
        total ??= batch.total;
        if (batch.total !== total || (!batch.works.length && works.length < total)) {
          throw new Error('Pixiv 收藏分页有变化或缺失，请重新同步。');
        }
        works.push(...batch.works);
      } while (works.length < total);
      return works;
    } finally {
      await call('tabs', {action:'close', page});
    }
  } finally {
    if (headers['Mcp-Session-Id']) await fetch(endpoint, {method:'DELETE',headers,signal:AbortSignal.timeout(10000)});
  }
}
