const fetch = global.fetch || require('node-fetch');
const BASE = 'http://localhost:5000/api';

async function req(path, opts={}){
  const res = await fetch(BASE+path, opts);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch(e) { /* not json */ }
  return { status: res.status, headers: res.headers, bodyText: text, body: json };
}

async function signup(name, email){
  return await req('/auth/signup', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({name, email, password: 'password'}) });
}

async function login(email){
  const r = await req('/auth/login', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({email, password: 'password'}) });
  const setCookie = r.headers.get('set-cookie') || r.headers.get('Set-Cookie');
  const cookie = setCookie ? setCookie.split(';')[0] : null;
  return { r, cookie };
}

async function me(cookie){
  return await req('/auth/me', { method: 'GET', headers: { Cookie: cookie || '' } });
}

async function sendConnection(cookie, recipientId){
  return await req(`/connections/${recipientId}/request`, { method: 'POST', headers: { 'Content-Type':'application/json', Cookie: cookie || '' }, body: JSON.stringify({ message: 'Hi from script' }) });
}

async function getConnections(cookie){
  return await req('/connections', { method: 'GET', headers: { Cookie: cookie || '' } });
}

async function acceptConnection(cookie, connectionId){
  return await req(`/connections/${connectionId}/accept`, { method: 'POST', headers: { Cookie: cookie || '' } });
}

(async ()=>{
  console.log('Sign up A');
  console.log(await signup('Script A','scriptA@example.com'));
  console.log('Sign up B');
  console.log(await signup('Script B','scriptB@example.com'));

  console.log('Login A');
  const la = await login('scriptA@example.com');
  console.log('cookieA=', la.cookie);
  console.log('Login B');
  const lb = await login('scriptB@example.com');
  console.log('cookieB=', lb.cookie);

  const meB = await me(lb.cookie);
  console.log('meB body:', meB.body);
  const recipientId = meB.body && meB.body.user && meB.body.user.id;
  if(!recipientId){ console.error('Could not get recipientId'); process.exit(1); }

  console.log('Send connection from A to B');
  const sendRes = await sendConnection(la.cookie, recipientId);
  console.log('sendRes:', sendRes.status, sendRes.body);

  console.log('Get connections for B');
  const conB = await getConnections(lb.cookie);
  console.log('conB:', conB.body);
  const incoming = conB.body && conB.body.incomingRequests || [];
  const connId = incoming.length ? incoming[0]._id : (sendRes.body && sendRes.body.connection && sendRes.body.connection._id);
  console.log('connectionId:', connId);

  console.log('Accept connection as B');
  const acc = await acceptConnection(lb.cookie, connId);
  console.log('accept:', acc.status, acc.body);

  console.log('Get connections for both');
  console.log('A:', (await getConnections(la.cookie)).body);
  console.log('B:', (await getConnections(lb.cookie)).body);

  console.log('Send message A -> B');
  const msg = await req('/messages', { method: 'POST', headers: { 'Content-Type':'application/json', Cookie: la.cookie }, body: JSON.stringify({ receiverId: recipientId, text: 'Hello B from A' }) });
  console.log('msg send:', msg.status, msg.body);

  process.exit(0);
})();
