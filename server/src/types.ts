import type { AtaraxiaRole } from "./auth/roles.js";

export type Actor = {
  email: string;
  roles: AtaraxiaRole[];
};

export type AppEnv = {
  Variables: {
    actor: Actor;
    requestId: string;
  };
};
