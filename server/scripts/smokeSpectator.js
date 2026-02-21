import { io } from 'socket.io-client';
import { SOCKET_EVENTS } from '@star-race/shared';

const SERVER_URL = process.env.SERVER_URL || 'http://localhost:3001';

const waitEvent = (socket, event, timeout = 7000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout:${event}`)), timeout);
    socket.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });

const createClient = () => io(SERVER_URL, { transports: ['websocket'] });

async function main() {
  const hostId = 'smoke-spec-host';
  const p2Id = 'smoke-spec-p2';
  const specId = 'smoke-spec-spec';

  const host = createClient();
  const p2 = createClient();
  await Promise.all([waitEvent(host, 'connect'), waitEvent(p2, 'connect')]);

  host.emit(SOCKET_EVENTS.CLIENT.ROOM_CREATE, {
    playerId: hostId,
    name: 'מארח',
    characterId: 'noga',
  });
  const created = await waitEvent(host, SOCKET_EVENTS.SERVER.ROOM_CREATED);

  p2.emit(SOCKET_EVENTS.CLIENT.ROOM_JOIN, {
    roomCode: created.roomCode,
    playerId: p2Id,
    name: 'שחקן',
    characterId: 'ziv',
  });
  await waitEvent(p2, SOCKET_EVENTS.SERVER.ROOM_JOINED);

  host.emit(SOCKET_EVENTS.CLIENT.START_RACE, { roomCode: created.roomCode, playerId: hostId });
  await waitEvent(host, SOCKET_EVENTS.SERVER.RACE_START);

  const spec = createClient();
  await waitEvent(spec, 'connect');

  spec.emit(SOCKET_EVENTS.CLIENT.ROOM_JOIN, {
    roomCode: created.roomCode,
    playerId: specId,
    name: 'צופה',
    characterId: 'yali',
  });

  const joined = await waitEvent(spec, SOCKET_EVENTS.SERVER.ROOM_JOINED);
  if (joined.role !== 'SPECTATOR') {
    throw new Error('Expected spectator role');
  }

  const ticks = [];
  spec.on(SOCKET_EVENTS.SERVER.RACE_TICK, (payload) => ticks.push(payload));

  spec.emit(SOCKET_EVENTS.CLIENT.PLAYER_INPUT, {
    roomCode: created.roomCode,
    playerId: specId,
    input: { type: 'tap', ts: Date.now() },
  });
  const err = await waitEvent(spec, SOCKET_EVENTS.SERVER.ERROR);
  if (err.code !== 'SPECTATOR_FORBIDDEN') {
    throw new Error(`Expected SPECTATOR_FORBIDDEN, got ${err.code}`);
  }

  const tapInterval = setInterval(() => {
    host.emit(SOCKET_EVENTS.CLIENT.PLAYER_INPUT, {
      roomCode: created.roomCode,
      playerId: hostId,
      input: { type: 'tap', ts: Date.now() },
    });
    p2.emit(SOCKET_EVENTS.CLIENT.PLAYER_INPUT, {
      roomCode: created.roomCode,
      playerId: p2Id,
      input: { type: 'tap', ts: Date.now() },
    });
  }, 120);

  const finish = await waitEvent(host, SOCKET_EVENTS.SERVER.RACE_FINISH, 20000);
  clearInterval(tapInterval);

  if (!Array.isArray(finish.results) || finish.results.length !== 2) {
    throw new Error('Unexpected results length with spectator');
  }

  if (ticks.length < 3) {
    throw new Error('Spectator did not receive enough ticks');
  }

  console.log('SMOKE_SPECTATOR_OK', {
    roomCode: created.roomCode,
    spectatorTicks: ticks.length,
    results: finish.results.length,
  });

  host.disconnect();
  p2.disconnect();
  spec.disconnect();
}

main().catch((error) => {
  console.error('SMOKE_SPECTATOR_FAILED', error.message);
  process.exit(1);
});
