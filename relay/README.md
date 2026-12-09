# Dwenlite relay

Carries the live screen/browser picture from your computer to your phone (and your taps back) over one steady WebSocket each way.
It stores nothing. Keep it to **one machine** (a room's computer and phone must meet on the same machine).

## Deploy (Fly.io, once)

```bash
cd relay
fly launch --no-deploy --copy-config --name dwenlite-relay   # accept the fly.toml that is here
fly secrets set RELAY_SECRET="$(openssl rand -hex 32)"        # note this value: the functions need the same one
fly deploy --ha=false
fly scale count 1
```

## Tell the functions about it

Add to `functions/.env`:

```
RELAY_URL=https://dwenlite-relay.fly.dev
RELAY_SECRET=<the same value you gave Fly>
```

then `firebase deploy --only functions`. Without these two values the live view keeps using the built-in (slower) route.

`node test.mjs` runs the relay tests.
