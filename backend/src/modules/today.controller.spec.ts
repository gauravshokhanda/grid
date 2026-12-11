import { TodayController } from './today.controller';

describe('TodayController', () => {
  it.each(['ADMIN', 'MANAGER', 'MEMBER'])('passes the authenticated %s identity to the personal Today service', async role => {
    const today = { getForUser: jest.fn().mockResolvedValue({ summary: {}, tasks: [] }) };
    const controller = new TodayController(today as never);
    await expect(controller.getToday({ authUser: { id: 'user-7', role: { key: role } } } as never)).resolves.toEqual({ summary: {}, tasks: [] });
    expect(today.getForUser).toHaveBeenCalledWith('user-7');
  });
});
