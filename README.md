# ChatFabric GUI

Production-ready Angular 21 chat UI for the ChatFabric Spring Boot backend.

## Highlights

- Angular standalone architecture with strict TypeScript
- JWT login flow with HTTP interceptor and route guards
- STOMP over WebSocket with reconnect support and JWT connect headers
- RxJS `BehaviorSubject` state for chats, messages, users, unread counts, and presence
- Modern glassmorphism dashboard with dark/light theme toggle
- Emoji, GIF picker, reactions, unread badges, typing animation, skeleton loaders
- Browser notification API + notification sound for incoming messages
- Browser-side E2EE flow using Web Crypto API aligned to the backend C1-C3 contracts

## Project structure

```text
src/app
├─ components
│  ├─ chat-list
│  ├─ chat-window
│  ├─ dashboard
│  ├─ login
│  ├─ message-input
│  └─ user-list
├─ guards
├─ interceptors
├─ models
└─ services
```

## Backend targets

- API base URL: `http://192.168.24.30:8080`
- WebSocket URL: `ws://192.168.24.30:8080/ws`

These are configured in:

- `src/environments/environment.ts`
- `src/environments/environment.development.ts`

## Install

```bash
npm install
```

## Run locally

```bash
npm run start
```

Development mode uses `proxy.conf.json`, so browser requests go through Angular dev server first:

- `/api/*` -> `http://192.168.24.30:8080/api/*`
- `/ws` -> `http://192.168.24.30:8080/ws`

This avoids CORS issues during local development.

If you want LAN testing from another device:

```bash
npm run start:host
```

Open:

```text
http://localhost:4200
```

## Production build

```bash
npm run build
```

The production bundle is emitted to:

```text
dist/chatfabric-gui
```

## Authentication notes

- Login uses `POST /api/auth/login`
- JWT is stored in `sessionStorage`
- REST calls attach `Authorization: Bearer <token>` through the Angular interceptor
- STOMP connects with the same JWT in the connect headers

If you bypass the Angular proxy and call the backend directly from `http://localhost:4200`, the backend must explicitly allow that origin, for example by setting:

```powershell
$env:ALLOWED_ORIGIN_1="http://localhost:4200"
```

## E2EE notes

- The client generates RSA-OAEP and ECDSA keys in the browser
- Public keys are registered with `/api/keys/register`
- New outbound messages are encrypted before send
- Incoming encrypted messages are decrypted locally when the matching private key exists in this browser

If browser storage is cleared, older encrypted messages tied to removed private keys may no longer decrypt in that browser.

## GIF support

The UI works without a GIPHY key using curated fallback GIFs. To enable live GIPHY search, set:

```ts
giphyApiKey: 'YOUR_GIPHY_KEY'
```

in the environment files.
