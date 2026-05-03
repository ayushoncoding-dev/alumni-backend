// test-socket.js - simulate two socket.io clients exchanging private messages
const { io } = require('socket.io-client');
const jwt = require('jsonwebtoken');
const dotenv = require('dotenv');
dotenv.config({ path: './.env' });

const API = `http://localhost:${process.env.PORT || 5000}`;
const SECRET = process.env.JWT_SECRET || 'testsecret';

function makeToken(id, email) {
  return jwt.sign({ id, email }, SECRET, { expiresIn: '7d' });
}

async function run() {
  const idA = 'testA';
  const idB = 'testB';
  const tokenA = makeToken(idA, 'a@example.com');
  const tokenB = makeToken(idB, 'b@example.com');

  console.log('Server URL:', API);
  console.log('Connecting client A as', idA);
  const a = io(API, { auth: { token: tokenA }, reconnectionAttempts: 3, transports: ['websocket'] });
  console.log('Connecting client B as', idB);
  const b = io(API, { auth: { token: tokenB }, reconnectionAttempts: 3, transports: ['websocket'] });

  a.on('connect_error', (err) => console.error('A connect_error', err && err.message));
  b.on('connect_error', (err) => console.error('B connect_error', err && err.message));

  a.on('connect', () => console.log('A connected, id=', a.id));
  b.on('connect', () => console.log('B connected, id=', b.id));

  b.on('privateMessage', (payload) => {
    console.log('B received privateMessage:', payload);
  });
  a.on('privateMessageSent', (payload) => {
    console.log('A got privateMessageSent:', payload);
  });

  // wait for connections
  await new Promise((res) => setTimeout(res, 1200));

  console.log('A emits privateMessage -> B');
  a.emit('privateMessage', { receiverId: idB, text: 'Hello from A to B' });

  // wait for message delivery
  await new Promise((res) => setTimeout(res, 1500));

  console.log('B emits privateMessage -> A');
  b.emit('privateMessage', { receiverId: idA, text: 'Reply from B to A' });

  await new Promise((res) => setTimeout(res, 1500));

  a.disconnect();
  b.disconnect();
  console.log('Test finished');
}

run().catch((e) => { console.error(e); process.exit(1) });
