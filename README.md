# Vijaylakshmi Garden

Run `npm ci` and `npm run dev`. Open the Vite URL in a WebGL 2 browser. Phones and tablets use landscape mode. Click Enter garden to launch a Playroom session.

## Visiting together

Use Copy Invite Link to join the same room. Invitations retain the app's origin. A localhost invitation only works on the machine running the app. For devices on the same trusted network, run `npm run dev -- --host` and visit the network URL before copying. For internet access, serve the output of `npm run build` from a shared HTTPS origin. The optional public Playroom game ID can be configured as `VITE_PLAYROOM_GAME_ID` before building. No credentials are included.

Each room supports six visitors and assigns one bicycle per visitor. A hand-held bouquet travels in the front basket while riding. If Playroom cannot connect, the game switches to a clearly labeled local tab session. This uses BroadcastChannel and works between tabs sharing the same browser storage and origin.

The nickname and flower journal are saved in local storage. The room shares names, outfits, gestures, transforms, flower selections, planted signs, and the current gramophone record. Plants belong to the active room and remain when their planter leaves while others are connected. Postcard notes stay in the browser.

## Exploring

- Walk with WASD or use the joystick. Drag to look around. V switches cameras.
- Use E near your bike. W pedals, A and D steer, Space brakes, and S slows then backs up. B rings the bell.
- Inspect flowers with F. Find the wooden table in front of the greenhouse and choose three to five collected species.
- Plant a seed while standing on grass. Visit the gingham blanket under the pink tree to sit or change the record.
- The buttons work with touch and mouse.

## Checks

`npm test` runs deterministic bike tests, builds the app and checks desktop and emulated touch in Chrome. `npm run test:social` runs a separate live Playroom test with two browser contexts and synthetic visitors. This test requires network access. Set `SNAPSHOTS=1` to retain screenshots and the test postcard.
