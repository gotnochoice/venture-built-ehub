// Times in the database are stored as UTC wall-clock values (TIMESTAMP without time zone). By default the pg driver
// reads those using the time zone of the machine running the server, which silently shifts every time by the
// machine's offset (for Lagos, exactly one hour) if that machine is not on UTC. These two settings make reading and
// writing independent of the machine: always UTC. The browser then shows the time in Lagos (see the pages).
function setup(pg) {
  pg.defaults.parseInputDatesAsUTC = true;                                                    // a JS Date goes in as UTC
  pg.types.setTypeParser(1114, (s) => (s === null ? null : new Date(String(s).replace(' ', 'T') + 'Z')));   // TIMESTAMP comes out as UTC
}
module.exports = { setup };
