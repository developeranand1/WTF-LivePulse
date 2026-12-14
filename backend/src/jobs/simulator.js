const pool = require('../db/pool');
const { simulatorService } = require('../services/simulatorService');
const { broadcast } = require('../websocket/wsServer');

function initSimulator() {
  simulatorService.configure({
    db: pool,
    broadcastFn: broadcast,
  });

  if (process.env.SIMULATOR_AUTO_START === 'true') {
    simulatorService.start(1);
  }
}

module.exports = {
  initSimulator,
  simulatorService,
};
