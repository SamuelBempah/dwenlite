# Dwenlite shared vision model

One Qwen vision model, served from a computer we control (for now a laptop), used by every Dwenlite user. The cloud functions call it first
(`OWN_VISION_URL`, `OWN_VISION_KEY`, `OWN_VISION_MODEL` in `functions/.env`, `VISION_ORDER=own,groq`); Groq is the backup.

- `dwenlite/public/vision-gateway.mjs` is the gateway: a password, a queue (one picture at a time), one allowed door, and speed-ups for a computer
  without a graphics card (pictures shrunk to 768 px, Windows reads the text on the picture and hands it to the model, short answers, model kept warm).
- It is served by the website at `/vision-gateway.mjs` so it can be downloaded onto the vision computer.
- The same setup works on a rented GPU machine later: run Ollama and the gateway there, and change `OWN_VISION_URL`.
