# Roadmap

Work still to do on Playfield, mostly for Dropline, the 3D shooter (`drop.html`, `js/drop/`). Each part is checked with `node test.mjs`.

## Where Dropline stands (v1.21)
- Done: the island, a soldier who moves well, five guns, shooting with recoil, reload and hit effects, bots that loot and fight.
- Done: Solo, Duo and Squad battle royale (100 players), and War (50 blue against 50 red, first side to 100 kills).
- Done: the plane, freefall and parachute, the zone, cash, armor plates, med kits, buy stations with a UAV, the jail duel, downed and revive, and sounds made in code.
- Files: `world.js` island, `soldier.js` body, guns and poses, `fx.js` effects and sounds, `game.js` match and bots, `main.js` controls, camera, screen and menus.

## Next: the airfield and the Gunship
- A new place on the island: a runway, two hangars, a control tower, fuel tanks, fences and parked planes as cover.
- The Gunship is a four-engine grey transport with guns out of its left side. To take it, hold the desk in the tower for 8 s.
- Everyone hears an alarm, and the tower shows on every map.
- Your body stays at the desk while you fly. If it is killed, the flight ends.
- A flight lasts 75 s. Then the plane lands, and no one can take it for 3 minutes.
- Heat camera: the plane circles a point you pick on the map, and you look and zoom from above. People, engines and fire glow, and roofs hide people.
- Weapons:
  - Cannon: fast shots with small blasts.
  - Napalm: a line of fire that burns for 8 s.
  - Cluster bomb: about 20 small blasts over a wide circle.
- Fighting back: the plane takes about 1500 damage. A launcher from the airfield armory, or $2500 at a buy station, locks on. The plane has 3 flares per flight.
- Bots hide indoors and shoot at the plane, and now and then a bot team takes it.
- In War, the airfield sits between the sides, and the side holding the tower gets a flight every 2 minutes.
- Open questions:
  - How you get the plane: by taking the tower, by buying it, or as a reward for kills?
  - Is 75 s of flying and 3 minutes between flights right?

## Explosions (needed by the Gunship, grenades and fuel tanks)
- A fireball, flying dirt, smoke and a burnt mark on the ground.
- The screen shakes near a blast and ears ring when one is close. Blasts throw bodies and break armor.
- Sounds: a deep boom, a far-off rumble, cluster pops, napalm and fire crackle.

## Other ideas for more action
- Grenades: frag, smoke and a stun grenade, with a throw animation.
- Supply drops: a crate parachutes down every few minutes, with coloured smoke and the best guns inside.
- Jobs: hunt a marked enemy, open 3 crates, or hold a spot for 30 s, for cash and a short UAV.
- Most wanted: whoever has the most kills shows on every map for 20 s every few minutes.
- Fuel tanks and gas stations that blow up when shot.
- Movement: slide out of a sprint, climb over low walls and onto boxes, and take fall damage.
- Weather and night: dusk, fog or rain, with night vision.
- An air strike sold at buy stations: mark a spot, and a cluster bomb lands there after 5 s.

## Vehicles
- A car and a helicopter (from the first plan), and fast boats on the lakes and the sea.
- Bots that drive them.

## Playing with real people
- Online and over Wi-Fi for Dropline, using `js/net.js` and `js/wifi.js` like the other games.
- Up to 16 real people, with bots filling the rest. The host runs the match and the bots.
- War with real people on both sides.
- Squad pings: mark a place, an enemy or loot for your squad.

## Known problems and things not yet checked
- Not yet run on a real phone: frame rate unknown. Try Graphics: low first.
- The sounds were checked by their levels only, not by ear.
- Bots have no path finding: they walk around walls by trial, and can get stuck in towns or on steep slopes.
- Landing on a house can leave you standing on its ceiling inside the roof. Walk off the edge to get down.
- Swimming works, but the legs reach for the sea floor.
- Third person: shots go where the crosshair is, from the camera, so close cover beside you can block a shot the body could make.
- The sight on the rifle and SMG blocks much of the view when aiming. Make it smaller.
- Spectating follows a teammate or your killer. You can't switch who you watch yet.
- The jail pairs you with any waiting enemy. A bot's jail duel is settled by chance.
- In War, bots only push toward the middle and the enemy town. No goals beyond kills.
- No mouse sensitivity setting, no key changes, and no name tags over teammates.
- A gamepad is supported in code but untested on a real one.

## How to check a change
- `node test.mjs` runs everything, including a 150 s Squad match with no screen.
- In the browser console, `drop.start('solo')` starts a match, and `drop.run(n, { fire, aim, keys, edge })` steps n frames.
