const assert = require('node:assert/strict');
const { planetarySpeeds } = require('../src/components/systems/models.ts');

// Independent kinematic constraints across every selectable lock and direction.
for (const lock of ['ring', 'carrier', 'sun']) {
  for (const input of [-30, -12, 0, 12, 30]) {
    const v = planetarySpeeds(lock, input);
    assert.ok(Math.abs(v[lock]) < 1e-10);
    assert.ok(Math.abs(18*(v.sun-v.carrier)+54*(v.ring-v.carrier)) < 1e-10);
    assert.ok(Math.abs(18*(v.sun-v.carrier)+18*v.planetRelative) < 1e-10);
    assert.ok(Math.abs(v.planet-v.carrier-v.planetRelative) < 1e-10);
  }
}
assert.equal(planetarySpeeds('ring', 12).carrier, 3);
assert.equal(planetarySpeeds('carrier', 12).ring, -4);
assert.equal(planetarySpeeds('sun', 12).carrier, 9);
console.log('PASS: all three gearbox configurations satisfy Willis and planet mesh constraints.');
