import type { Request, Response } from 'express';
import { adminService } from './admin.service';

export const adminController = {
  ping(_req: Request, res: Response): void {
    res.status(200).json(adminService.ping());
  },
};
