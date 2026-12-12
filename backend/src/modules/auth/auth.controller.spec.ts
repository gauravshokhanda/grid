import { AuthController } from './auth.controller';

describe('AuthController Web logout', () => {
  const auth = { logout: jest.fn() } as any;
  const config = { get: jest.fn(() => 'development') } as any;
  const response = { clearCookie: jest.fn(), cookie: jest.fn() } as any;
  let controller: AuthController;

  beforeEach(() => {
    jest.clearAllMocks();
    auth.logout.mockResolvedValue({ success: true });
    controller = new AuthController(auth, config);
  });

  it('revokes the refresh-cookie session without requiring an access token', async () => {
    const request = { headers: { cookie: 'grid_v2_refresh=refresh%2Btoken' } } as any;
    await expect(controller.webLogout(request, response)).resolves.toEqual({ success: true });
    expect(auth.logout).toHaveBeenCalledWith('refresh+token');
    expect(response.clearCookie).toHaveBeenCalledWith('grid_v2_refresh', expect.objectContaining({ path: '/api/v1/auth/web' }));
  });

  it('clears the browser cookie even when session revocation fails', async () => {
    auth.logout.mockRejectedValueOnce(new Error('temporary failure'));
    await expect(controller.webLogout({ headers: { cookie: '' } } as any, response)).rejects.toThrow('temporary failure');
    expect(response.clearCookie).toHaveBeenCalled();
  });
});
