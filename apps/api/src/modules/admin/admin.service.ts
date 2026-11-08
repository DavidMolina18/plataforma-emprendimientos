export interface StubResponse {
  ok: boolean;
  module: string;
  data: string;
}

export const adminService = {
  ping(): StubResponse {
    return { ok: true, module: 'admin', data: 'stub' };
  },
};
