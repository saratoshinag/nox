import { Server } from 'colyseus';
import { MatchRoom } from './rooms/MatchRoom';

const port = Number(process.env.PORT || 2567);
const server = new Server();
server.define('match', MatchRoom);

server.listen(port).then(() => {
  console.log(`[gameserver] listening on ws://localhost:${port}`);
  console.log(
    `[gameserver] config: BUY_IN=${process.env.BUY_IN ?? '5'} REVEAL_SECS=${process.env.REVEAL_SECS ?? '12'} SCOUR_SECS=${process.env.SCOUR_SECS ?? '900'} FINAL_SECS=${process.env.FINAL_SECS ?? '300'} BOTS=${process.env.BOTS ?? '1'} MIN_HUMANS=${process.env.MIN_HUMANS ?? '1'}`,
  );
});
