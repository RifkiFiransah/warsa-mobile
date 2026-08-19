export type UserRole = "Checker" | "Administrator";

export type AuthUser = {
  id: number;
  username: string;
  fullName: string;
  roleId: number;
  roleName: UserRole;
};

export type LoginResponse = {
  status: string;
  message?: string;
  data?: {
    id?: number;
    username?: string;
    full_name?: string;
    role_id?: number;
    role_name?: string;
  };
  token?: string;
};

export type LoginPayload = {
  username: string;
  password: string;
};

export type AuthSession = {
  token: string;
  user: AuthUser;
};
