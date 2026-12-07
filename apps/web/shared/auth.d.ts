declare module '#auth-utils' {
  interface User {
    id: string;
    displayName: string;
    avatarUrl: string | null;
    provider: 'discord' | 'google';
  }
}

export {};
