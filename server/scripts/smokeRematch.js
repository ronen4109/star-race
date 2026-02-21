import { io } from 'socket.io-client';
import { SOCKET_EVENTS } from '@star-race/shared';

const SERVER_URL = process.env.SERVER_URL || 'http://localhost:3001';

function waitEvent(socket, eventName, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error(`Timeout waiting for ${eventName}`));
    }, timeoutMs);

    socket.once(eventName, (payload) => {
      clearTimeout(timeout);
      resolve(payload);
    });
  });
}

function createClient() {
  return io(SERVER_URL, { transports: ['websocket'] });
}

function average(values) {
  if (!values.length) {
    return 0;
  }
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

async function runRace(host, guest, roomCode, hostId, guestId) {
  const tickTimes = [];
  const onTick = (payload) => {
    tickTimes.push(payload.t);
  };

  host.on(SOCKET_EVENTS.SERVER.RACE_TICK, onTick);
  guest.on(SOCKET_EVENTS.SERVER.RACE_TICK, onTick);

  const startPromise = waitEvent(host, SOCKET_EVENTS.SERVER.RACE_START, 10000);
  const finishPromise = waitEvent(host, SOCKET_EVENTS.SERVER.RACE_FINISH, 20000);

  const interval = setInterval(() => {
    host.emit(SOCKET_EVENTS.CLIENT.PLAYER_INPUT, {
      roomCode,
      playerId: hostId,
      input: { type: 'tap', ts: Date.now() },
    });
    guest.emit(SOCKET_EVENTS.CLIENT.PLAYER_INPUT, {
      roomCode,
      playerId: guestId,
      input: { type: 'tap', ts: Date.now() },
    });
  }, 120);

  const start = await startPromise;
  const finish = await finishPromise;

  clearInterval(interval);
  host.off(SOCKET_EVENTS.SERVER.RACE_TICK, onTick);
  guest.off(SOCKET_EVENTS.SERVER.RACE_TICK, onTick);

  const deltas = [];
  for (let i = 1; i < tickTimes.length; i += 1) {
    deltas.push(tickTimes[i] - tickTimes[i - 1]);
  }

  return {
    start,
    finish,
    tickCount: tickTimes.length,
    avgDelta: average(deltas),
  };
}

async function main() {
  const hostId = 'smoke-rematch-host';
  const guestId = 'smoke-rematch-guest';

  const host = createClient();
  const guest = createClient();

  await Promise.all([waitEvent(host, 'connect'), waitEvent(guest, 'connect')]);

  host.emit(SOCKET_EVENTS.CLIENT.ROOM_CREATE, { name: 'מארח', characterId: 'noga', playerId: hostId });
  const created = await waitEvent(host, SOCKET_EVENTS.SERVER.ROOM_CREATED);
  const roomCode = created.roomCode;

  guest.emit(SOCKET_EVENTS.CLIENT.ROOM_JOIN, { roomCode, name: 'אורח', characterId: 'ziv', playerId: guestId });
  await waitEvent(guest, SOCKET_EVENTS.SERVER.ROOM_JOINED);

  host.emit(SOCKET_EVENTS.CLIENT.START_RACE, { roomCode, playerId: hostId });
  const race1 = await runRace(host, guest, roomCode, hostId, guestId);

  if (!Array.isArray(race1.finish?.results) || race1.finish.results.length !== 2) {
    throw new Error('Race #1 results invalid');
  }

  host.emit(SOCKET_EVENTS.CLIENT.REMATCH, { roomCode, playerId: hostId });
  const race2 = await runRace(host, guest, roomCode, hostId, guestId);

  if (!Array.isArray(race2.finish?.results) || race2.finish.results.length !== 2) {
    throw new Error('Race #2 results invalid');
  }

  const allIds = new Set(race2.finish.results.map((item) => item.id));
  if (allIds.size !== 2) {
    throw new Error('Race #2 results contain duplicate ids');
  }

  if (race2.tickCount < 4) {
    throw new Error('Race #2 did not emit enough ticks');
  }

  if (race2.avgDelta > 0 && race2.avgDelta < 25) {
    throw new Error('Potential duplicate tick loops detected (avg delta too low)');
  }

  console.log('SMOKE_REMATCH_OK', {
    roomCode,
    race1Ticks: race1.tickCount,
    race2Ticks: race2.tickCount,
    race2AvgDelta: Math.round(race2.avgDelta),
  });

  host.disconnect();
  guest.disconnect();
}

main().catch((error) => {
  console.error('SMOKE_REMATCH_FAILED', error.message);
  process.exit(1);
});
