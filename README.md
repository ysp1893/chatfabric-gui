# ChatFabric GUI

> A modern, production-ready Angular 17+ chat interface for real-time secure messaging. Built with standalone components, reactive programming, and a focus on user experience.

Production-ready Angular chat UI for the ChatFabric Spring Boot backend.

## ✨ Features

### Core Messaging
- ✅ Real-time messaging with STOMP WebSocket
- ✅ One-to-one private chats
- ✅ Message encryption with E2EE (End-to-End Encryption)
- ✅ Message reactions with emoji support
- ✅ Typing indicators and presence detection
- ✅ Online/offline status with real-time updates
- ✅ Message read receipts (DELIVERED, READ status)

### UI & UX
- ✅ Light and dark theme toggle
- ✅ Glassmorphism design with gradient accents
- ✅ Responsive mobile-first layout
- ✅ Smooth animations and transitions
- ✅ OnPush change detection for optimal performance
- ✅ Skeleton loaders for better perceived performance

### Chat Management
- ✅ People list with online status indicators
- ✅ Recent chats with message previews
- ✅ Unread message count badges
- ✅ Unread message highlighting (yellow/amber accent)
- ✅ Toggle between People and Chat views
- ✅ Auto-create private chats when messaging a user
- ✅ Last activity timestamps

### Notifications
- ✅ Browser notification API support
- ✅ Incoming message sound alerts
- ✅ Unread message indicators on chats and people
- ✅ Desktop notifications with user and message preview

### Authentication
- ✅ User registration with email/password validation
- ✅ Secure login with JWT tokens
- ✅ Session storage for auth tokens
- ✅ Automatic token refresh handling
- ✅ Route guards for protected pages

### Additional Features
- ✅ GIF picker integration (Giphy support)
- ✅ Emoji support in messages
- ✅ User presence in real-time
- ✅ Duplicate user detection
- ✅ HTTP error handling and user feedback
- ✅ WebSocket reconnection with exponential backoff

## 🏗️ Architecture

### Technology Stack
- **Framework**: Angular 17+ (Standalone Components)
- **State Management**: RxJS (BehaviorSubject, combineLatest)
- **HTTP**: HttpClient with JWT interceptor
- **WebSocket**: STOMP protocol
- **Styling**: SCSS with CSS variables
- **UI Components**: Angular Material Design
- **Encryption**: Web Crypto API (RSA-OAEP, ECDSA)
- **Forms**: Reactive Forms with custom validators

### Project Structure

```text
src/app
├─ components/
│  ├─ dashboard/           # Main layout with sidebar & workspace
│  ├─ chat-window/         # Message display & interactions
│  ├─ chat-list/           # Recent conversations with unread badges
│  ├─ user-list/           # Available contacts with presence
│  ├─ message-input/       # Rich message composer
│  └─ login/               # Auth forms (login & register)
├─ guards/
│  └─ auth.guard.ts        # Route protection
├─ interceptors/
│  └─ auth.interceptor.ts  # JWT token attachment
├─ models/
│  ├─ auth.models.ts       # Login, register, session types
│  ├─ chat.models.ts       # Chat, participant types
│  ├─ message.models.ts    # Message, reaction types
│  └─ user.models.ts       # User, presence types
└─ services/
   ├─ auth.service.ts      # Login, register, logout
   ├─ chat.service.ts      # Core business logic
   ├─ e2ee.service.ts      # Encryption/decryption
   ├─ giphy.service.ts     # GIF search
   ├─ notification.service.ts
   ├─ theme.service.ts     # Dark/light mode
   └─ websocket.service.ts # STOMP connection
```

### Data Flow

```mermaid
User Input → Component → Service → API/WebSocket → BehaviorSubject → Component View
                                        ↓
                                    E2EE Layer
                                        ↓
                                  Notification Service
```

### State Management

The app uses RxJS Observables with BehaviorSubjects for state:

- `users$`: Available contacts
- `chats$`: Active conversations with unread counts
- `messages$`: Messages by chat ID
- `presence$`: User online/offline status
- `unread$`: Unread count per chat
- `activeChatId$`: Currently selected chat
- `isComposing$`: Typing indicators per chat

## 🚀 Getting Started

### Prerequisites
- Node.js 18+ and npm
- Angular CLI 17+
- ChatFabric Spring Boot backend running

### Installation

```bash
# Clone the repository
git clone https://github.com/ysp1893/chatfabric-gui.git
cd chatfabric-gui

# Install dependencies
npm install
```

### Configuration

Update backend URLs in environment files:

**`src/environments/environment.development.ts`**:
```typescript
export const environment = {
  production: false,
  apiBaseUrl: 'http://192.168.24.30:8080'
};
```

**`src/environments/environment.ts`** (production):
```typescript
export const environment = {
  production: true,
  apiBaseUrl: 'https://api.chatfabric.com'
};
```

### Running Locally

```bash
# Development mode with proxy
npm run start

# Open browser at http://localhost:4200
```

The development proxy (`proxy.conf.json`) routes:
- `/api/*` → backend API
- `/ws` → WebSocket connection

**For LAN access from other devices:**
```bash
npm run start:host
# Access via http://<your-machine-ip>:4200
```

### Production Build

```bash
npm run build
# Output: dist/chatfabric-gui/
```

## 🔐 Authentication

### User Registration
1. Click "Don't have an account? Sign up"
2. Enter username (3+ chars) and password (6-100 chars)
3. Confirm password must match
4. Account created immediately - auto-login prompt
5. Sign in with your new credentials

### Login Flow
1. Enter credentials on login page
2. JWT token received from `/api/auth/login`
3. Token stored in `sessionStorage` (browser session only)
4. Token added to all API requests via HTTP interceptor
5. WebSocket connects with JWT in STOMP connect headers

### Session Management
```typescript
// Session structure
interface AuthSession {
  token: string;           // JWT bearer token
  userId: number;          // User ID from backend
  username: string;        // Login username
  expiresAt: number;       // Expiration timestamp
}
```

## 📱 UI Components

### Dashboard
Main layout component with:
- **Sidebar**: Profile, settings, People/Chat toggle, lists
- **Workspace**: Active chat header and message window
- Mobile-responsive with collapsible sidebar

### Chat Window
- Message bubble display (sent/received styling)
- Read receipt indicators
- Message reactions with emoji picker
- Typing indicators from other users
- Connection status badge

### Message Input
- Rich text composer
- GIF search integration
- Emoji picker
- Send button with loading state
- Sends on Enter key (Shift+Enter for new line)

### User List
- Online/offline status indicator (green/gray dots)
- Unread message count badge (red)
- Visual highlighting for unread messages
- Quick "Open" or "New" chat status
- Auto-creates private chat on selection

### Chat List
- Message preview text (first 50 chars)
- Last activity timestamp
- Unread badge with message count
- Warm yellow highlighting for unread chats
- Active chat highlighting (blue)
- Connection loading state

## 🔌 API Endpoints

### Authentication
- `POST /api/auth/login` - Login with username/password
- `POST /api/users/register` - Register new user

### Users & Presence
- `GET /api/users` - List all users (excluding current user)
- `GET /api/users/:userId` - Get user details
- WebSocket `/user/{userId}/status` - Presence updates (ONLINE/OFFLINE)

### Chats
- `GET /api/chats/{userId}` - List user's chats
- `POST /api/chats` - Create new chat
- WebSocket `/user/{userId}/chat/{chatId}` - Chat updates

### Messages
- `GET /api/chats/{chatId}/messages` - Load chat history
- `POST /api/chats/{chatId}/messages` - Send message
- `PUT /api/chats/{chatId}/messages/{messageId}/reactions` - Add reaction

### Encryption
- `POST /api/keys/register` - Register public keys for E2EE

## 🔐 End-to-End Encryption (E2EE)

The client supports optional message encryption using Web Crypto API:

### Key Generation
- Generates RSA-OAEP key pair on first login
- Stores ECDSA key for signing
- Public keys registered with backend

### Encryption Flow
1. When sending: plaintext message → encrypted with recipient's public key
2. Transmitted: encrypted blob to backend
3. Stored: backend stores encrypted blob
4. On receipt: encrypted blob → decrypted with your private key

### Local Storage
- Private keys kept in browser localStorage
- **Important**: Clear browser data = lost ability to decrypt old messages
- For security-critical apps, consider additional measures

### Disable E2EE
Messages send unencrypted if user skips key registration step.

## 🎨 Theme & Styling

### Light/Dark Mode
- Toggle in dashboard header (moon/sun icon)
- Preference stored in localStorage
- Applies to all components automatically

### CSS Variables
Edit `src/styles.scss` to customize colors:

```scss
:root {
  --primary: #6366f1;           // Primary accent (indigo)
  --surface: #ffffff;           // Main backgrounds
  --surface-secondary: #f1f5f9; // Secondary backgrounds
  --text-primary: #0f172a;      // Main text
  --text-secondary: #475569;    // Secondary text
}

html[data-theme='dark'] {
  --surface: #1a1f36;
  --text-primary: #f1f5f9;
  --text-secondary: #cbd5e1;
  // ... more dark theme variables
}
```

### Responsive Design
- Desktop: Sidebar 420px + workspace
- Tablet (max-width: 980px): Collapsible sidebar
- Mobile: Full-width sidebar overlay with toggle

## 📊 Performance Optimizations

- **OnPush Change Detection**: Components only update on input/event changes
- **TrackBy Functions**: Efficient ngFor rendering with unique identifiers
- **Lazy Loading**: Chat messages loaded on-demand
- **Unsubscribe Management**: takeUntilDestroyed for RxJS cleanup
- **Skeleton Loaders**: Better perceived performance during loads
- **Compression**: Production bundle with gzip enabled

## 🎁 GIF Support

The app supports GIF search via GIPHY:

**Without API Key**: Uses curated fallback GIFs

**With API Key**: Enable live search by setting in environment files:
```typescript
export const environment = {
  // ...
  giphyApiKey: 'YOUR_GIPHY_API_KEY'
};
```

Get your free API key at: https://developers.giphy.com/

## 🔧 Troubleshooting

### "No other users returned" / Empty People List
- Verify backend is returning users from `GET /api/users`
- Check Network tab in browser DevTools for API responses
- Ensure current user is excluded from the list (should not see self)

### Messages Not Receiving
- Check WebSocket connection status ("Realtime connected")
- Verify JWT token is valid and not expired
- Check backend logs for message processing errors
- Ensure both users are authentent chats exist with correct participant IDs

### Theme Not Persisting
- Check localStorage in DevTools (F12 → Application → Local Storage)
- Verify `theme.service.ts` is being called on app init
- Browser privacy mode disabled theme persistence

### E2EE Decryption Issues
- Check browser console for crypto errors
- Verify private keys exist in localStorage
- Message may have been encrypted with different key - try refreshing
- Clear browser data will remove decryption ability for old messages

### CORS Errors
- Ensure dev proxy config (`proxy.conf.json`) is active
- For direct backend calls, set `ALLOWED_ORIGIN` env vars on backend
- Production: Configure CORS headers on backend

## 🚀 Deployment

### Docker (Production)

```dockerfile
FROM node:18-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist/chatfabric-gui /usr/share/nginx/html
COPY nginx.conf /etc/nginx/nginx.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

### Environment Variables

Set these in your deployment environment:

```bash
CHATFABRIC_API_BASE=https://api.chatfabric.com
CHATFABRIC_GIPHY_KEY=your_giphy_api_key  # Optional
```

### Nginx Configuration

```nginx
server {
  listen 80;
  location / {
    root /usr/share/nginx/html;
    try_files $uri $uri/ /index.html;
  }
  location /api/ {
    proxy_pass http://backend:8080/api/;
  }
  location /ws {
    proxy_pass ws://backend:8080/ws;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
  }
}
```

## 📝 Recent Updates

### v1.0.0 - Initial Release
- ✨ User registration with validation
- ✨ People/Chat toggle view
- ✨ Unread message indicators (badges + highlighting)
- 🐛 Fixed user list rendering with OnPush detection
- 🎨 Moved toggle buttons for better UX
- 📦 Responsive layout improvements

## 📄 License

This project is part of the ChatFabric ecosystem.

## 🤝 Contributing

Contributions are welcome! Please follow the Angular style guide and include tests for new features.

## 📧 Support

For issues or questions:
- 📝 Open an issue on GitHub
- 💬 Contact the development team
- 🔗 See the backend repository: [chatfabric-server](https://github.com/ysp1893/chatfabric-server)
