# Roadmap

Work still to do on Playfield, mostly for Deadzone, the 3D shooter (`drop.html`, `js/drop/`). Each part is checked with `node test.mjs`.

## Where Deadzone stands
- Done: the island, a soldier who moves well, guns, shooting with recoil, reload and hit effects, bots that loot and fight.
- Done: Solo, Duo and Squad battle royale (100 players), and War (50 blue against 50 red, first side to 100 kills).
- Done: the plane, freefall and parachute (cut it away with Space and open it again; it opens by itself at 30 m), the zone, cash, armor plates, med kits, buy stations with a UAV, the jail duel, downed and revive, and sounds made in code.
- Done: bots miss more, most of all at range, when you move, and when they aim at you.
- Done: explosions: a fireball, smoke, flying dirt, a burnt mark, a shake, ringing ears, a boom and a far rumble. Blasts throw bodies, break plates and hide behind walls.
- Done: frag, smoke and stun grenades (G throws, 3 changes). Found as loot, bought at buy stations, carried 2 of each. Smoke hides you from bots. Bots throw them, and run from frags and fire.
- Done: the airfield (runway, two hangars, a control tower, parked planes, three fuel tanks that blow up one after another) and the Gunship, below.
- Done: a detailed soldier: ragdoll deaths and blast throws, slide (crouch while sprinting), tactical sprint, a low crouch, and hands that do the work (plates into the vest, a needle for the med kit, reloads shell by shell, gun changes, the other gun on the back).
- Done: first or third person, V to switch. The sniper scope shows the view; no streak behind bullets.
- Done: woods twice as thick, shrubs, flowers, fallen logs, and grass that sways near you.
- Done: cars by the roads out of each town, helicopters at the airfield and one far town. F gets in or out, X changes seat. The first seat drives (WASD, Space brakes) or flies (Space up, C down, Shift fast); the others shoot. They take bullets and blasts, run people over, crash, burn and come back after 2.5 minutes.
- Done: bots with far to go take a car (a helicopter for the good ones), drive town to town along the roads, and their friends ride along and shoot. Your bot teammates get in when you drive.
- Done: 19 guns with made-up names, old and new: pistols, a revolver, SMGs, rifles, a marksman rifle, shotguns, machine guns and snipers, each with its own look, feed, numbers and sounds.
- Done: the launcher. One in each hangar, $2500 at buy stations, and some War bots carry one. Hold the sight on an enemy car, helicopter or gunship for 1.2 s to lock on (the box turns red); the rocket follows it. One wrecks a car, two a helicopter, three the gunship. Helicopter and gunship pilots have 3 flares (E): for 2.5 s no lock holds and rockets go for the flares. Riders see MISSILE or LOCKED ON. Bots switch to the launcher when their target is in a vehicle; bot pilots drop flares.
- Done: supply drops every 2.5 to 3.5 minutes: a crate on a parachute with red smoke, shown on the map, with a crate of gear and two top guns. Bots near by go for it.
- Done: an air strike for $3500 at buy stations: B calls it where you aim, red smoke marks the spot, and a cluster bomb lands 5 s later.
- Done: most wanted: every 4 minutes the one with the most kills (3 or more) shows on every map for 20 s, and bots near by hunt them.
- Done: falls of about 6 m and more hurt. Names over your teammates. A mouse speed setting in the menus.
- Done: your own controls. Computers: every key and mouse button can be changed (menu or pause, Controls). Phones: every button and the stick can be moved, resized and faded. Both are kept in the browser (`controls.js`).
- Done: phone buttons for changing gun, grenade type and seat; buttons show only where they work and are named for what they do.
- Done: lie down and crawl (Z or PRONE): slower, lower, harder to hit, steadier aim. Bots lie down in long fights.
- Done: grenades are aimed first: a line in the air shows where it goes, then throw or cancel.
- Done: the bag (Tab or BAG): a backpack screen with what is in reach, what you carry and your two guns (pictures in `icons.js`). Take one thing at a time out of a box, drop guns and supplies for others, turn auto pickup off.
- Done: deep water is swum in, gun away. The zone is blue and closes more slowly.
- Done: better scenery: textured buildings and ground, fuller trees, boulders, clouds, water with foam, warm haze (`look.js`; not yet tried on a real phone).
- Files: `world.js` island and airfield, `rides.js` cars and helicopters, `soldier.js` body and poses, `guns.js` gun numbers and looks, `gunsound.js` gun sounds, `ship.js` the gunship's look, seats and hull, `gunship.js` its match logic, `flight.js` how it flies, `napalm.js` the wall of fire, `fx.js` effects and sounds, `game.js` match, bots, grenades, blasts and the gunship, `main.js` controls, camera, screen and menus.

## The Gunship, as built
- Hold F at the desk in the control tower for 8 s. Everyone hears an alarm, and the tower shows on every map while the gunship can be taken.
- Then your side can get in on the apron (F by the plane), with no time limit. Five seats: Pilot, Left cannon, Right cannon, Bombs, Engineer. 1 to 5 (or X, or the SEAT button) moves you; you can change places with a bot.
- It flies like a plane (`flight.js`). Pilot: W and S move the throttle, A and D steer on the ground and bank in the air, Space pulls up, C puts the nose down (brakes on the ground). The mouse only looks; the view swings back.
- Lift off at 122 km/h after about 170 m, stall below 101 km/h (more in a bank), full throttle about 260 km/h. Land by closing the throttle and holding Space near the ground: up to 4 m/s of sink is clean, up to 9 hurts it, more wrecks it. Water, rough ground at speed or a steep bank wreck it too.
- Fuel is the only limit: 5 min at 60% throttle, 3 min 20 s flat out, 20 min idling. Empty, it glides.
- With nobody in the pilot seat in the air, the autopilot holds a wide circle above the hills.
- Bot teammates within 60 m take the gun, bomb and engineer seats when you get in on the ground.
- Engineer: fire marks an enemy, R repairs (300 damage over 5 s, every 25 s), flares. 20 flares for the gunship (pilot or engineer).
- The bomb seat sees where the bomb will fall. It drops napalm (4: a wall of fire 108 m long, 30 m wide and 20 m high for 13 s, `napalm.js`) or cluster bombs (2); R changes the bomb.
- F jumps out with a parachute, or steps out when it is landed.
- 1500 damage; bullets do a third against its armor. Damaged, engines smoke and burn, it loses power and pulls to one side. At nothing a wing comes off and it spins down, burning; there is time to jump. Whoever is aboard when it hits dies. A new one waits on the apron 3 minutes later.

## Next for the Gunship
- Open question for the owner: are the fuel numbers and 3 minutes between gunships right?
- Bots: a bot team now and then takes the tower and flies; bot teammates get in the gunner seats when you fly; bots hide indoors from it.
- In War, the side holding the tower gets a gunship every 2 minutes.
- A heat view for the gunners (people and engines glow) and a zoom.

## Other ideas for more action
- Jobs: hunt a marked enemy, open 3 crates, or hold a spot for 30 s, for cash and a short UAV.
- Gas stations in the towns that blow up when shot, like the airfield's fuel tanks.
- Movement: climb over low walls and onto boxes.
- Weather and night: dusk, fog or rain, with night vision.

## Vehicles
- Fast boats on the lakes and the sea.
- Bot pilots fly straight at 50 m and land near where they go; they don't dodge fire or use flares.
- Off the roads, bot drivers can get stuck on trees; after a few tries they get out and walk.

## Playing with real people
- Online and over Wi-Fi for Deadzone, using `js/net.js` and `js/wifi.js` like the other games.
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
- No key changes.
- A gamepad is supported in code but untested on a real one.

- The gunship passes through trees and walls in the air, and you can walk through it when it is parked.

## How to check a change
- `node test.mjs` runs everything, including a 150 s Squad match with no screen.
- In the browser console, `drop.start('solo')` starts a match, and `drop.run(n, { fire, aim, keys, edge })` steps n frames.
- `drop.run` presses the `edge` keys again on every frame it steps: press once with `drop.run(1, { edge })`, then step on.
