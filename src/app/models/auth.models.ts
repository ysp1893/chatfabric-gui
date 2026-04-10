export interface LoginRequest {
  username: string;
  password: string;
}

export interface RegisterRequest {
  username: string;
  password: string;
  confirmPassword?: string;
}

export interface AuthResponse {
  tokenType: string;
  accessToken: string;
  expiresInSeconds: number;
  userId: number;
  username: string;
}

export interface AuthSession {
  token: string;
  userId: number;
  username: string;
  expiresAt: number;
}
