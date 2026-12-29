PMAR — OPEN WORLD ACTION GAME  (v1.0)
=====================================

PMAR is an original open-world action game set in Solana Bay, a 2.2 km coastal city (downtown, beach, rich and poor
districts, industrial harbor, airfield, mountains, forests). Everything — city, characters, vehicles, missions, music,
sounds, textures — is procedurally generated and original. No third-party assets are used.

HOW TO RUN
----------
A) In a browser (nothing to install)
   Open  dist/index.html  in Chrome, Edge or Firefox (hardware acceleration ON). It is one self-contained file.
   Click "New Game". Click inside the game once to capture the mouse (Esc releases it / opens the pause menu).

B) Windows executable
   Unzip  release/PMAR-Windows-x64.zip  and double-click  PMAR.exe  (Electron build of the same game, no install needed).
   F11 toggles full-screen.  (Windows SmartScreen may warn because the exe is unsigned: "More info" -> "Run anyway".)

C) Build everything from source (Node.js 18+)
   npm install
   npm run build            -> dist/index.html
   scripts\build-windows.bat  (or scripts/build-windows.sh)  -> release/PMAR-win32-x64/PMAR.exe
   For development:  npm run dev

CONTROLS
--------
 W A S D move / drive / fly      Mouse look & aim (click game to capture)   Arrow keys also look
 Left click fire / attack        Right click (hold) aim                       R reload / next radio (in vehicle)
 Shift sprint / nitro / climb    Space jump / handbrake                      Q or Tab (hold) weapon wheel
 E interact, enter shops, start missions, hold to hack        F enter / exit vehicles
 P smartphone    M full map    V camera view    L lights    H horn    T crouch    G next weapon    1-8 weapon classes
 Aircraft: Shift/Ctrl throttle or climb, W/S pitch, A/D roll, Q/E rudder      Esc pause / settings / save / stats

THE SMARTPHONE
--------------
 Contacts & calls (Delia, Tank, Mina, Isla, Hollis, Cab Co.), messages, camera (photo missions), browser,
 GPS & map, missions, music player, bank, gallery, settings.
 SECRET CODE: open Phone -> Keypad, dial 1 2 1 2, press CALL.
   -> unlimited money, ALL weapons unlocked, unlimited ammunition, confirmation notification, saved to your game.

WHAT IS IN THE GAME
-------------------
 * Open world: 400 city blocks, 7 districts, beach & pier with ferris wheel & lighthouse, port with cranes and
   marina, airfield, mountain road to a lodge and radio tower, stadium, golf links, construction site, junkyard, park.
 * 21 kinds of enterable, furnished interiors (45+ locations): gun stores, clothing & shoe stores, mall with 3 shops,
   supermarkets, gas stations, gyms, car dealerships, garages & repair shops, police stations, hospitals, banks, restaurants,
   hotels, nightclubs, train stations, houses/apartments, offices, businesses, airport & harbor terminals.
 * 18 weapons in 8 classes (melee, pistol, revolver, SMG, assault, shotgun, sniper, heavy) with reloading, attachments,
   finishes, ammo purchasing, weapon wheel, weapon locker. Rockets & grenades explode and damage cars, people and you.
 * 25 vehicle models: cars, supercars, SUVs, pickup, truck, bus, motorcycles, boats, jet-ski, helicopter, planes, plus
   police, SWAT, ambulance, fire engine, taxi, armored truck. Damage, fire, explosions, fuel, nitro, paint & finish,
   upgrades, garage ownership, saving, phone delivery, insurance.
 * Living city: pedestrians with routines (shops, restaurants, clubs), chatting pairs, umbrellas and shelter in rain,
   panic and witnesses who call the police; traffic with traffic lights, parked cars, ambulances & fire engines.
 * Wanted system 1-5 stars: patrol cars, foot officers, SWAT, helicopter with searchlight, search & evade, busted / wasted.
 * 64 original missions: 24 main story, 8 side, 6 racing, 6 delivery, 5 exploration, 5 police, 5 business, 5 character
   (+ random world events). Cutscenes with dialogue, rewards, GPS, retry from the phone.
 * Progression: money, bank, properties (save/sleep/wardrobe/locker/garage), businesses with income, outfits (5 slots),
   vehicle collection, weapon collection, 24 achievements, full statistics, autosave + manual save/export.
 * Audio (all synthesized live): gunshots per weapon class, engines for every vehicle type, footsteps by surface,
   rain, wind, thunder, sea, crickets, birds, sirens, 5 radio stations with original procedural music, dynamic
   mission/wanted score, phone music player.
 * Graphics: PBR materials, dynamic sun/moon, sky, clouds, volumetric-style fog, shore-aware ocean with foam, storms with
   lightning, wet roads, night lighting & lit windows, street lamps, shadows, bloom, film grain, chromatic aberration,
   motion streak at speed, MSAA. Four quality presets (Low/Medium/High/Ultra) + automatic downgrade if FPS is low.

HONEST NOTES
------------
 * The engine is three.js (WebGL) rather than Unreal Engine 5: UE5 cannot run in a browser or be produced inside this
   environment. Hardware ray tracing is not available to WebGL; reflections use image-based lighting from the live sky.
 * Textures are procedural (canvas) rather than photographic 4K scans; models are procedural low/mid-poly.
   The scale and fidelity of a Rockstar-level production are not claimed.
 * Testing: automated headless-Chromium runs verified boot, menu, new game, interiors, shops, the 1212 code (and its
   persistence), save/load, driving, flying, sailing, combat, police chases, weather, all 64 missions' objectives, and
   the High-quality post-processing path. The Windows .exe was packaged from the same build with Electron but could not be
   executed on real Windows hardware in the build environment.
